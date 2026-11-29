import { HiveStoreError, messageRow, recoverStaleRequests } from './hive-store.js';
import { codingRunFromRow } from './hive-coding-store.js';
import { publicAnswerRun } from './hive-run-timeline.js';
import { publicRideReceipt } from './hive-ride-receipts.js';

export const THREAD_SCHEMA_VERSION = 15;
const THREAD_VERSION = 1;
const ID = /^[A-Za-z0-9._:-]{1,600}$/;
const activeAnswer = new Set(['queued', 'running', 'stopping']);
const activeCoding = new Set(['preparing', 'running', 'waiting', 'uncertain', 'publishing']);
const activeScheduled = new Set(['queued', 'running']);

function problem(code, message, status) {
  throw new HiveStoreError(code, message, status);
}

export async function threadStorageReady(env, version) {
  if (!env.HIVE_DB || version < THREAD_SCHEMA_VERSION) return false;
  try {
    const table = await env.HIVE_DB.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name='hive_conversation_events'").first();
    return !!table;
  } catch {
    return false;
  }
}

const entryTypes = {
  answer: {
    source: 'atlas_turns r',
    where: 'r.owner=? AND r.conversation_id=?',
    join: 'r.owner=e.owner AND r.conversation_id=e.conversation_id AND r.id=e.entry_id',
    created: 'r.created_at',
    value(row) {
      const { owner, ...message } = messageRow(row);
      return { message };
    },
  },
  background: {
    source: 'atlas_answer_runs r',
    where: 'r.owner=? AND r.conversation_id=?',
    join: 'r.owner=e.owner AND r.conversation_id=e.conversation_id AND r.id=e.entry_id',
    created: 'r.created_at',
    value: row => ({ run: { ...publicAnswerRun(row), active: activeAnswer.has(row.status) } }),
  },
  coding: {
    source: 'atlas_coding_runs r',
    where: 'r.owner=? AND r.conversation_id=?',
    join: 'r.owner=e.owner AND r.conversation_id=e.conversation_id AND r.id=e.entry_id',
    created: 'r.created_at',
    value: row => ({ run: { ...codingRunFromRow(row), kind: 'coding', active: activeCoding.has(row.status) } }),
  },
  scheduled: {
    source: 'atlas_schedule_runs r JOIN atlas_schedules s ON s.owner=r.owner AND s.id=r.task_id',
    where: 'r.owner=? AND s.conversation_id=?',
    deltaSource: `atlas_schedule_runs r ON r.owner=e.owner AND r.id=e.entry_id
      AND EXISTS (SELECT 1 FROM atlas_schedules WHERE owner=e.owner AND id=r.task_id AND conversation_id=e.conversation_id)
      LEFT JOIN atlas_schedules s ON s.owner=r.owner AND s.id=r.task_id`,
    created: 'r.started_at',
    extra: ',s.conversation_id AS thread_conversation_id,s.title AS thread_schedule_title',
    value: row => ({ run: {
      id: row.id, kind: 'scheduled', conversationId: row.thread_conversation_id, scheduleId: row.task_id,
      title: row.thread_schedule_title, status: row.status, checkpoint: row.status,
      updatedAt: row.finished_at ?? row.started_at, active: activeScheduled.has(row.status),
    } }),
  },
  ride_receipt: {
    source: 'hive_ride_receipts r',
    where: 'r.owner=? AND r.conversation_id=?',
    join: 'r.owner=e.owner AND r.conversation_id=e.conversation_id AND r.id=e.entry_id',
    created: 'r.created_at',
    value: row => ({ receipt: publicRideReceipt(row) }),
  },
};

function entry(kind, row) {
  const { thread_created_at: createdAt, ...data } = row;
  return { kind, id: row.id, createdAt, ...entryTypes[kind].value(data) };
}

function packCursor(id, seq) {
  return btoa(id + '|' + seq);
}

function unpackCursor(id, cursor) {
  if (typeof cursor === 'string' && cursor.length <= 824) {
    try {
      const [thread, value, extra] = atob(cursor).split('|');
      const seq = Number(value);
      if (thread === id && extra === undefined && /^\d+$/.test(value) && Number.isSafeInteger(seq)) return seq;
    } catch {
      // Invalid and out-of-scope cursors have the same response.
    }
  }
  return problem('invalid_cursor', 'Reopen this conversation to resume its updates.', 400);
}

const conversationSql = 'SELECT id,title,mode,repository,archived,summary,summary_through_id,created_at,updated_at FROM atlas_conversations WHERE owner=? AND id=?';
const cursorSql = 'SELECT COALESCE(MAX(seq),0) AS seq FROM hive_conversation_events WHERE owner=? AND conversation_id=?';
const pageSql = `SELECT owner,conversation_id,seq,kind,entry_id FROM hive_conversation_events
 WHERE owner=? AND conversation_id=? AND seq>? ORDER BY seq LIMIT ?`;

async function reads(env, commands) {
  const results = await env.HIVE_DB.batch(commands.map(([sql, ...values]) => env.HIVE_DB.prepare(sql).bind(...values)));
  if (results.some(result => !result.success)) problem('thread_unavailable', 'This conversation could not refresh. Try again.', 503);
  return results.map(result => result.results ?? []);
}

function needConversation(rows) {
  if (!rows[0]) problem('not_found', 'This conversation is unavailable.', 404);
  return { ...rows[0], archived: rows[0].archived === 1 };
}

async function snapshot(env, owner, id, limit, types) {
  // Recover interrupted foreground answers the same way the existing history
  // reader does. This only reconciles local records.
  await recoverStaleRequests(env, owner);
  const [conversations, high, ...groups] = await reads(env, [
    [conversationSql, owner, id],
    [cursorSql, owner, id],
    ...types.map(([kind, type]) => [
      `SELECT r.*,${type.created} AS thread_created_at${type.extra || ''} FROM ${type.source}
       WHERE ${type.where} ORDER BY ${type.created} DESC,r.id DESC LIMIT ?`,
      owner, id, kind === 'answer' ? limit + 1 : 24,
    ]),
  ]);
  const conversation = needConversation(conversations);
  const messages = groups[0];
  const hasEarlier = messages.length > limit;
  const entries = groups.flatMap((rows, index) => (index === 0 ? rows.slice(0, limit) : rows).map(row => entry(types[index][0], row)))
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id) || a.kind.localeCompare(b.kind));
  return {
    version: THREAD_VERSION, conversation, entries, cursor: packCursor(id, high[0].seq),
    hasEarlier, nextBeforeId: hasEarlier ? messages[limit - 1].id : null,
  };
}

async function changes(env, owner, id, after, limit, types) {
  const endPage = [owner, id, after, limit];
  const [conversations, high, page, ...groups] = await reads(env, [
    [conversationSql, owner, id],
    [cursorSql, owner, id],
    [`SELECT MAX(CASE WHEN position<=? THEN seq END) AS seq, COUNT(*) AS size FROM (
       SELECT seq,ROW_NUMBER() OVER (ORDER BY seq) AS position FROM (${pageSql})
     )`, limit, owner, id, after, limit + 1],
    ...types.map(([kind, type]) => [
      `WITH page AS (${pageSql}), latest AS (
         SELECT owner,conversation_id,entry_id,MAX(seq) AS seq FROM page WHERE kind=? GROUP BY owner,conversation_id,entry_id
       )
       SELECT e.seq AS thread_seq,e.entry_id AS thread_entry_id,r.*,${type.created} AS thread_created_at${type.extra || ''}
       FROM latest e LEFT JOIN ${type.deltaSource || type.source + ' ON ' + type.join}`,
      ...endPage, kind,
    ]),
  ]);
  needConversation(conversations);
  if (after > high[0].seq) problem('invalid_cursor', 'Reopen this conversation to resume its updates.', 400);
  const events = groups.flatMap((rows, index) => rows.map(row => {
    const { thread_seq: seq, thread_entry_id: entryId, ...record } = row;
    const kind = types[index][0];
    return record.id
      ? { seq, kind, id: entryId, operation: 'upsert', entry: entry(kind, record) }
      : { seq, kind, id: entryId, operation: 'remove' };
  })).sort((a, b) => a.seq - b.seq);
  return { version: THREAD_VERSION, changes: events, cursor: packCursor(id, page[0].seq ?? after), hasMore: page[0].size > limit };
}

export async function readHiveThread(env, owner, id, { cursor = null, limit = 24, withRideReceipts = false } = {}) {
  if (typeof id !== 'string' || !ID.test(id)) problem('invalid_id', 'Invalid conversation identifier.', 400);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) problem('invalid_request', 'Choose a thread page size from 1 to 100.', 400);
  const types = Object.entries(entryTypes).filter(([kind]) => withRideReceipts || kind !== 'ride_receipt');
  if (cursor === null) return snapshot(env, owner, id, limit, types);
  return changes(env, owner, id, unpackCursor(id, cursor), limit, types);
}
