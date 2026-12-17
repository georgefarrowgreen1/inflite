import { attachmentIntent, attachSearchHits, senderCondition, visibleFile } from "./attachment-search.js";
import { dueFollowups } from "./followups.js";
import { proposedTime } from "./time-change.js";
import { rowToSummary, rowToBrief, bumpVersion } from "./db.js";

// One stream of conversations rather than folders. Later hides a conversation until a time; when it comes it's back at the
// top of the stream, unread (wakeSnoozed, every few minutes by the scheduler, with a notice; until then a conversation
// whose time has passed already shows, as reads treat it as awake). A conversation is in the stream while any of its messages is in the
// inbox; Done moves those to the archive; a new message brings it back. Views narrow the stream (Unread, Flagged,
// Attachments) or show what's been dealt with (Done); People and Updates split it by what sort of mail it is; an
// address lens shows only mail to one @domain address.

const outgoing = view => view === "sent" || view === "drafts";
export const VIEWS = ["all", "inbox", "unread", "flagged", "attachments", "later", "done", "trash", "sent", "drafts"];

export const cleanSubject = (s) => (s || "").replace(/^((re|fwd?|aw|sv)\s*:\s*)+/i, "").trim();

// Search with operators: from:, to:, file: (a file's name), has:attachment (or has:image, has:pdf), is:unread,
// is:flagged, is:done, before:/after: (YYYY-MM-DD), in:trash (what's in the Trash, which a search otherwise leaves
// out: listThreads), anything else matched against the subject, preview, people and the names of the files.
// (one of a message's own files, not a picture set in its text)
const fileOf = (cond) =>
  `EXISTS (SELECT 1 FROM attachments a WHERE a.message_id = messages.id AND ${visibleFile} AND ${cond})`;
const fileLike = (p) => fileOf(`lower(a.filename) LIKE ${p}`);

export function searchCondition(q, bind, outgoingOnly = false) {
  const conds = [];
  const tokens = (q.match(/[\w]+:("[^"]*"|\S+)|"[^"]*"|\S+/g) || []).slice(0, 10);
  const like = (v) => bind(`%${v.replace(/^"|"$/g, "").replace(/[%_]/g, "").toLowerCase()}%`);
  for (const t of tokens) {
    const m = t.match(/^(from|to|file|has|is|before|after):(.+)$/i);
    if (!m) {
      const p = like(t);
      conds.push(
        `(lower(subject) LIKE ${p} OR lower(snippet) LIKE ${p} OR lower(from_name) LIKE ${p} OR lower(from_email) LIKE ${p} OR lower(to_json) LIKE ${p} ${outgoingOnly ? `OR lower(cc_json) LIKE ${p}` : ""} OR (has_attachments = 1 AND ${fileLike(p)}))`
      );
      continue;
    }
    const [, op, raw] = m;
    const v = raw.replace(/^"|"$/g, "");
    switch (op.toLowerCase()) {
      case "from": {
        const p = like(v);
        conds.push(`(lower(from_email) LIKE ${p} OR lower(from_name) LIKE ${p})`);
        break;
      }
      case "to": {
        const p = like(v);
        // For outgoing messages mailbox is the sender's identity.
        const recipients = `lower(to_json) LIKE ${p} OR lower(cc_json) LIKE ${p}`;
        conds.push(outgoingOnly ? `(${recipients})` : `(${recipients} OR lower(mailbox) LIKE ${p} OR also_to LIKE ${p})`);
        break;
      }
      case "file":
        conds.push(fileLike(like(v)));
        break;
      case "has":
        if (/^(attach|file)/i.test(v)) conds.push(`has_attachments = 1`);
        else if (/^(image|photo|picture)s?$/i.test(v)) conds.push(fileOf(`lower(a.type) LIKE 'image/%'`));
        else if (/^pdfs?$/i.test(v)) conds.push(fileOf(`(lower(a.type) = 'application/pdf' OR lower(a.filename) LIKE '%.pdf')`));
        else if (/^videos?$/i.test(v)) conds.push(fileOf(`lower(a.type) LIKE 'video/%'`));
        break;
      case "is":
        if (/^unread$/i.test(v)) conds.push(`unread = 1`);
        else if (/^(flagged|starred)$/i.test(v)) conds.push(`starred = 1`);
        else if (/^done$/i.test(v)) conds.push(`folder = 'archive'`);
        break;
      case "before":
      case "after": {
        const t = Date.parse(v);
        if (Number.isFinite(t)) conds.push(`date ${op.toLowerCase() === "before" ? "<" : ">="} ${bind(t)}`);
        break;
      }
    }
  }
  return conds.length ? conds.join(" AND ") : "1";
}

const AGG = `thread_id, MAX(MAX(date), MAX(COALESCE(bumped_at, 0))) AS last, MAX(date) AS latest, COUNT(*) AS n,
  SUM(folder = 'inbox' AND unread = 1) AS unread, MAX(starred) AS starred, MAX(has_attachments) AS atts,
  SUM(folder = 'inbox') AS inbox, MIN(COALESCE(category, 'people')) AS category, MAX(COALESCE(snooze_until, 0)) AS snooze`;

const THREAD_STATS = `${AGG}, MAX(folder != 'sent' AND COALESCE(unsub, '') != '') AS can_unsub`;

// Which conversations a list holds (its view, People or Updates, an address, a search: sp, the list's own asking), as
// what's read of each message (where) and what each conversation as a whole must have (having), its values bound by bind
function listFilter(sp, bind, now) {
  const view = VIEWS.includes(sp.get("view")) ? sp.get("view") : "all";
  const category = ["people", "updates"].includes(sp.get("category")) ? sp.get("category") : null;
  const address = (sp.get("address") || "").trim().toLowerCase() || null;
  // (in:trash: the search made in the Trash, in place of everywhere else)
  const raw = (sp.get("q") || "").trim();
  const trashSearch = /(^|\s)in:trash(?=\s|$)/i.test(raw);
  const q = raw.replace(/(^|\s)in:\S+/gi, " ").replace(/\s+/g, " ").trim();
  const inTrash = trashSearch || (view === "trash" && !q);
  const where = inTrash ? `folder = 'trash'` : `folder NOT IN ('trash', 'drafts')`;
  // (a list of the stream's, or the flagged, reads only the conversations that can be in it, found by an index of their
  // own: not every one there's ever been, which Done keeps for good. Whole conversations, so what's added up of each is
  // as it was: scope, for the grouping; where, for each one's messages)
  const among =
    view === "inbox" ? `folder = 'inbox'`
    : q || inTrash ? null
    : view === "unread" ? `folder = 'inbox' AND unread = 1`
    : view === "all" || view === "later" ? `folder = 'inbox'`
    : view === "flagged" ? `starred = 1`
    : null;
  const scope = among ? `${where} AND thread_id IN (SELECT thread_id FROM messages WHERE ${among})` : where;
  const having = [];
  const intent = attachmentIntent(q);
  if (trashSearch && !q) having.push("1");
  else if (intent) {
    const sender = bind("%" + intent.sender + "%");
    having.push(`SUM(CASE WHEN folder != 'sent' AND ${senderCondition(sender)} AND ${fileOf(intent.condition)} THEN 1 ELSE 0 END) > 0`);
  } else if (q) having.push(`SUM(CASE WHEN ${searchCondition(q, bind)} THEN 1 ELSE 0 END) > 0`);
  else if (view === "all") having.push(`SUM(folder = 'inbox') > 0`, `MAX(COALESCE(snooze_until, 0)) <= ${bind(now)}`);
  else if (view === "unread") having.push(`SUM(folder = 'inbox' AND unread = 1) > 0`, `MAX(COALESCE(snooze_until, 0)) <= ${bind(now)}`);
  else if (view === "flagged") having.push(`MAX(starred) = 1`);
  else if (view === "attachments") having.push(`MAX(has_attachments) = 1`);
  else if (view === "later") having.push(`SUM(folder = 'inbox') > 0`, `MAX(COALESCE(snooze_until, 0)) > ${bind(now)}`);
  else if (view === "done") having.push(`SUM(folder = 'inbox') = 0`);
  // The combined Inbox always stays within active inbox conversations,
  // including when searching, counting or marking a filtered list as read.
  // People and Updates retain their existing mailbox-wide search.
  if (view === "inbox") {
    having.push(`SUM(folder = 'inbox') > 0`, `MAX(COALESCE(snooze_until, 0)) <= ${bind(now)}`);
    const filter = sp.get("filter");
    if (filter === "unread") having.push(`SUM(folder = 'inbox' AND unread = 1) > 0`);
    if (filter === "flagged") having.push(`MAX(starred) = 1`);
    if (filter === "attachments") having.push(`MAX(has_attachments) = 1`);
  }
  if (category && !q && !inTrash && !trashSearch) having.push(`MIN(COALESCE(category, 'people')) = ${bind(category)}`);
  // (one that came to two of your addresses, kept once, is the other's too: also_to)
  if (address) {
    const a = bind(address);
    const delivered = `lower(mailbox) = ${a} OR instr(COALESCE(also_to, ''), ',' || ${a} || ',') > 0`;
    having.push(view === "inbox" ? `SUM(folder = 'inbox' AND (${delivered})) > 0` : `SUM(${delivered}) > 0`);
  }
  return { view, category, address, q, intent, trashSearch, where, scope, having };
}

const binder = (params) => (v) => {
  params.push(v);
  return `?${params.length}`;
};

// Scope a search and its address to the same outgoing message. Pick the
// newest matching sent copy before applying the page cursor, so older sends
// from that conversation cannot reappear on a later page. Drafts stand alone.
async function listOutgoing(env, sp, limit, before, counting) {
  const sent = sp.get("view") === "sent";
  const params = [], bind = binder(params);
  const where = [sent ? "folder = 'sent' AND thread_id IS NOT NULL" : "folder = 'drafts'"];
  const address = (sp.get("address") || "").trim().toLowerCase();
  const identity = address && bind(address);
  if (identity) where.push(`lower(mailbox) = ${identity}`);
  const q = (sp.get("q") || "").trim();
  if (q) where.push(/(^|\s)in:trash(?=\s|$)/i.test(q) ? "0" : searchCondition(q, bind, true));
  const match = where.join(" AND ");
  if (counting) {
    const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM (
      SELECT ${sent ? "DISTINCT thread_id" : "id"} FROM messages WHERE ${match} LIMIT 999
    )`).bind(...params).first();
    return { count: row.n };
  }

  const cursor = /^(-?\d{1,16}):([\w-]{1,128})$/.exec(before || "");
  const key = sent ? "thread_id" : "id";
  let after = "";
  if (cursor) {
    const at = bind(Number(cursor[1]));
    after = `AND date <= ${at} AND (date < ${at} OR ${key} > ${bind(cursor[2])})`;
  } else if (Number.isFinite(Number(before)) && Number(before) > 0) {
    after = `AND date < ${bind(Number(before))}`;
  }
  const take = bind(limit + 1);
  // The normal Sent view can stop on the folder/date index as soon as it
  // fills the page. For text searches rank the matching rows once instead
  // of rechecking the entire search for every message in a long thread.
  const newest = sent ? `AND NOT EXISTS (
      SELECT 1 FROM messages newer WHERE newer.thread_id = messages.thread_id AND newer.folder = 'sent'
      ${identity ? `AND lower(newer.mailbox) = ${identity}` : ""}
      AND (newer.date, newer.id) > (messages.date, messages.id)
    )` : "";
  const sql = sent && q ? `WITH ranked AS (
      SELECT id, thread_id, date, ROW_NUMBER() OVER (PARTITION BY thread_id ORDER BY date DESC, id DESC) AS pos
      FROM messages WHERE ${match}
    ), page AS (
      SELECT id FROM ranked WHERE pos = 1 ${after} ORDER BY date DESC, thread_id LIMIT ${take}
    ) SELECT m.* FROM page JOIN messages m ON m.id = page.id ORDER BY m.date DESC, m.thread_id`
    : `SELECT * FROM messages WHERE ${match} ${after} ${newest} ORDER BY date DESC, ${key} LIMIT ${take}`;
  const { results } = await env.DB.prepare(sql).bind(...params).all();
  const rows = results.slice(0, limit), last = rows.at(-1), hasMore = results.length > limit;
  const page = { hasMore, ...(hasMore && { nextBefore: `${last.date}:${last[key]}` }) };
  if (!sent) return { ...page, threads: [], drafts: rows.map(rowToBrief) };
  if (!rows.length) return { ...page, threads: [], drafts: [] };

  // Keep read, flag, participant and count state consistent with opening the
  // conversation, without letting a newer reply replace the outgoing preview.
  const ids = rows.map(m => m.thread_id);
  const visible = `thread_id IN (${ids.map(() => "?").join(",")}) AND ${activeThread}`;
  const [groups, participants] = await env.DB.batch([
    env.DB.prepare(`SELECT ${THREAD_STATS} FROM messages WHERE ${visible} GROUP BY thread_id`).bind(...ids),
    env.DB.prepare(participantQuery(visible)).bind(...ids),
  ]);
  const stats = new Map(groups.results.map(g => [g.thread_id, g]));
  const people = participantsByThread(participants.results);
  const now = Date.now();
  const threads = rows.flatMap(m => {
    const g = stats.get(m.thread_id);
    if (!g) return [];
    const summary = summarizeThread(g, m, people.get(m.thread_id) || [], now);
    return [{ ...summary, mailbox: m.mailbox, threadDate: g.latest, date: m.date, sort: m.date }];
  });
  return { ...page, threads, drafts: [] };
}

export async function listThreads(env, url) {
  // (count=1: how many conversations it finds, for the searches offered beside one that finds none; up to 999)
  const counting = url.searchParams.get("count") === "1";
  const before = url.searchParams.get("before");
  const limit = Math.max(1, Math.min(Math.floor(Number(url.searchParams.get("limit"))) || 40, 100));
  // A dedicated read-only inbox projection. Apply search after choosing the
  // latest message so an old question cannot outrank a newer sent reply.
  if (url.searchParams.get("projection") === "inbox-check") {
    const q=(url.searchParams.get("q")||"").trim().slice(0,80);
    const view=url.searchParams.get("view");
    const thread=url.searchParams.get("thread")||"";
    const sender = view === "sender" ? q : "";
    const topic = view === "topic" ? q : "";
    // Walk the inbox date index and probe the thread index for each candidate.
    // Avoid sorting every folder just to read the newest few conversations.
    const { results } = await env.DB.prepare(`
      SELECT m.thread_id AS id, m.id AS messageId, m.date, m.subject,
        m.from_name AS sender, m.from_email AS address, substr(m.snippet,1,300) AS excerpt, m.unread,
        EXISTS (SELECT 1 FROM messages s WHERE s.thread_id=m.thread_id AND s.starred=1
          AND s.folder IN ('inbox','sent','archive')) AS important
      FROM messages m
      WHERE m.folder='inbox' AND m.thread_id IS NOT NULL AND (?='' OR m.thread_id=?)
        AND (?=0 OR m.unread=1)
        AND (?='' OR instr(lower(coalesce(m.from_name,'')||' '||coalesce(m.from_email,'')),lower(?))>0)
        AND (?='' OR instr(lower(coalesce(m.subject,'')||' '||coalesce(m.snippet,'')),lower(?))>0)
        AND NOT EXISTS (SELECT 1 FROM messages r WHERE r.thread_id=m.thread_id
          AND r.folder IN ('inbox','sent','archive')
          AND (r.date>m.date OR (r.date=m.date AND r.id>m.id) OR r.snooze_until>?))
      ORDER BY m.date DESC, m.id DESC LIMIT ?`)
      .bind(thread, thread, view === "unread" ? 1 : 0, sender, sender, topic, topic, Date.now(), Math.min(30, limit)).all();
    return { projection:"inbox-check", threads:results.map(row=>({...row, subject:cleanSubject(row.subject)||"(No Subject)"})) };
  }
  // A starred thread may need a reply if the newest visible message is
  // incoming. A draft does not mean the conversation has been answered.
  if (url.searchParams.get("projection") === "follow-up") {
    const cutoff=url.searchParams.get("waiting")==="48" ? Date.now()-48*3600000 : Number.MAX_SAFE_INTEGER;
    const { results } = await env.DB.prepare(`WITH visible AS (
      SELECT thread_id,id,subject,date,folder,
        MAX(starred) OVER (PARTITION BY thread_id) AS important,
        ROW_NUMBER() OVER (PARTITION BY thread_id ORDER BY date DESC,id DESC) AS position
      FROM messages WHERE folder IN ('inbox','sent','archive') AND thread_id IS NOT NULL
    ) SELECT thread_id AS id,id AS messageId,subject,date FROM visible
      WHERE position=1 AND important=1 AND folder='inbox' AND date<=?2 ORDER BY date DESC,id LIMIT ?1`)
      .bind(Math.min(limit, 8),cutoff).all();
    return { projection: "follow-up", threads: results.map(row => ({ ...row, subject: cleanSubject(row.subject) || "(No Subject)" })) };
  }
  // The source picker deliberately reads only thread titles, IDs and dates.
  // In particular this path never looks up a draft, snippet, sender or body.
  if (url.searchParams.get("projection") === "reference") {
    const q = (url.searchParams.get("q") || "").trim().slice(0, 160);
    const { results } = await env.DB.prepare(`WITH visible AS (
      SELECT thread_id,subject,date,ROW_NUMBER() OVER (PARTITION BY thread_id ORDER BY date DESC,id DESC) AS position
      FROM messages WHERE folder IN ('inbox','sent','archive') AND thread_id IS NOT NULL
        AND (?1 = '' OR instr(lower(subject),lower(?1)) > 0)
    ) SELECT thread_id AS id,subject,date FROM visible WHERE position=1 ORDER BY date DESC,thread_id LIMIT ?2`)
      .bind(q, Math.min(limit, 30)).all();
    return { projection: "reference", threads: results.map(row => ({ id: row.id, subject: cleanSubject(row.subject) || "(No Subject)", date: row.date })) };
  }
  if (outgoing(url.searchParams.get("view"))) return listOutgoing(env, url.searchParams, limit, before, counting);
  const now = Date.now();

  const params = [];
  const bind = binder(params);
  const { view, category, address, q, intent, trashSearch, where, scope, having } = listFilter(url.searchParams, bind, now);
  // Later is ordered by wake time; inbox and search by activity. The thread ID
  // breaks ties so a full page ending at a shared timestamp cannot skip rows.
  const later = view === "later" && !q;
  const activity = "MAX(MAX(date), MAX(COALESCE(bumped_at, 0)))";
  const cursor = /^(-?\d{1,16}):([\w-]{1,128})$/.exec(before || "");
  if (cursor) {
    const order = later ? "MAX(COALESCE(snooze_until, 0))" : activity;
    const at = bind(Number(cursor[1])), id = bind(cursor[2]);
    having.push(`(${order} ${later ? ">" : "<"} ${at} OR (${order} = ${at} AND thread_id > ${id}))`);
  } else if (Number.isFinite(Number(before)) && Number(before) > 0) {
    // Clients from before compound cursors sent the last activity time.
    having.push(`${activity} < ${bind(Number(before))}`);
  }

  if (counting) {
    const row = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM (SELECT thread_id FROM messages WHERE ${scope} AND thread_id IS NOT NULL GROUP BY thread_id
       ${having.length ? `HAVING ${having.join(" AND ")}` : ""} LIMIT 999)`
    )
      .bind(...params)
      .first();
    return { count: row?.n || 0 };
  }
  const { results: groups } = await env.DB.prepare(
    `SELECT ${THREAD_STATS} FROM messages WHERE ${scope} AND thread_id IS NOT NULL GROUP BY thread_id
     ${having.length ? `HAVING ${having.join(" AND ")}` : ""} ORDER BY ${later ? "snooze ASC" : "last DESC"}, thread_id ASC LIMIT ${bind(limit + 1)}`
  )
    .bind(...params)
    .all();
  const hasMore = groups.length > limit;
  const page = groups.slice(0, limit);
  const threads = await threadsFrom(env, page, where, now);

  if (intent) await attachSearchHits(env.DB, threads, intent, trashSearch);

  // Drafts sit at the top of the stream.
  let drafts = [];
  // (drafts sit at the top of People)
  if (view === "all" && category !== "updates" && !q && !trashSearch && !address && !before) {
    const { results } = await env.DB.prepare(`SELECT * FROM messages WHERE folder = 'drafts' ORDER BY date DESC LIMIT 20`).all();
    drafts = results.map(rowToSummary);
  }
  const followups = view === "all" && !before && !q && !address && category === "people" ? await dueFollowups(env) : [];
  const last = page.at(-1);
  return { threads, drafts, hasMore, ...(hasMore && { nextBefore: `${later ? last.snooze : last.last}:${last.thread_id}` }), ...(followups.length && {followups}) };
}

// Mark All as Read: every conversation in a list (list: its view, category, address and search, as listThreads is asked),
// not only the pages of it loaded so far
export async function readAll(env, list) {
  // Outgoing views never consume unread replies in the inbox.
  if (outgoing(list?.view)) return;
  const params = [];
  const sp = new URLSearchParams(Object.entries(list || {}).filter(([k, v]) => ["view", "filter", "category", "address", "q"].includes(k) && typeof v === "string" && v));
  const { scope, having } = listFilter(sp, binder(params), Date.now());
  await env.DB.prepare(
    `UPDATE messages SET unread = 0 WHERE unread = 1 ${list?.view === "inbox" ? "AND folder = 'inbox'" : ""} AND thread_id IN (SELECT thread_id FROM messages WHERE ${scope} AND thread_id IS NOT NULL
     GROUP BY thread_id ${having.length ? `HAVING ${having.join(" AND ")}` : ""})`
  )
    .bind(...params)
    .run();
}

// Send one narrow row per participant to the Worker, in the same newest-first
// order that Mail displays. Long threads can contain thousands of messages
// from the same two people.
function participantQuery(where) {
  return `SELECT thread_id, folder, from_name, from_email, mailbox FROM (
    SELECT thread_id, folder, from_name, from_email, mailbox, date, id,
      ROW_NUMBER() OVER (PARTITION BY thread_id, (folder = 'sent'), from_email ORDER BY date DESC, id DESC) AS position
    FROM messages WHERE ${where}
  ) WHERE position = 1 ORDER BY date DESC, id DESC`;
}

async function threadsFrom(env, groups, where, now) {
  if (!groups.length) return [];
  const ids = groups.map(g => g.thread_id);
  const params = ids.map((_, i) => `?${i + 1}`);
  const [latest, participants] = await env.DB.batch([
    env.DB.prepare(`WITH requested(thread_id) AS (VALUES ${params.map(p => `(${p})`).join(",")})
      SELECT m.* FROM requested JOIN messages m ON m.id = (
        SELECT id FROM messages WHERE thread_id = requested.thread_id AND ${where} ORDER BY date DESC, id DESC LIMIT 1
      )`).bind(...ids),
    env.DB.prepare(participantQuery(`thread_id IN (${params.join(",")}) AND ${where}`)).bind(...ids),
  ]);
  const latestByThread = new Map(latest.results.map(m => [m.thread_id, m]));
  const byThread = participantsByThread(participants.results);
  return groups.map(g => summarizeThread(g, latestByThread.get(g.thread_id), byThread.get(g.thread_id) || [], now));
}

function participantsByThread(rows) {
  const byThread = new Map();
  for (const row of rows) {
    if (!byThread.has(row.thread_id)) byThread.set(row.thread_id, []);
    byThread.get(row.thread_id).push(row);
  }
  return byThread;
}

function summarizeThread(g, latest, participants, now) {
  const incoming = participants.find(m => m.folder !== "sent") || latest;
  return {
    id: g.thread_id,
    subject: cleanSubject(latest?.subject) || "(No Subject)",
    latest: latest ? rowToBrief(latest) : null,
    latestId: latest?.id || null,
    from: incoming ? { name: incoming.from_name || "", email: incoming.from_email || "" } : null,
    people: participants.map(m => m.folder === "sent"
      ? { name: "You", email: m.from_email, me: true }
      : { name: m.from_name, email: m.from_email }),
    count: g.n,
    unread: g.unread || 0,
    starred: !!g.starred,
    hasAttachments: !!g.atts,
    category: g.category || "people",
    done: !g.inbox,
    trashed: latest?.folder === "trash",
    snoozeUntil: g.snooze > now ? g.snooze : null,
    mailbox: incoming?.mailbox || null,
    canUnsub: !!g.can_unsub,
    date: g.latest,
    sort: g.last,
  };
}

const THREAD_PAGE = 24;
const activeThread = "folder NOT IN ('trash', 'drafts')";
const trashedThread = "folder = 'trash'";
const threadOrder = "ORDER BY date DESC, id DESC";

function pageMessages(rows, trashed) {
  const page = rows.slice(0, THREAD_PAGE);
  const last = page.at(-1);
  return {
    messages: page.map(rowToSummary),
    nextAfter: rows.length > THREAD_PAGE && last ? `${+trashed}:${last.date}:${last.id}` : null,
  };
}

export async function getThreadPage(env, id, cursor) {
  const match = /^([01]):(\d{1,16}):([\w-]{1,128})$/.exec(cursor);
  if (!match || !Number.isSafeInteger(Number(match[2]))) return null;
  const trashed = match[1] === "1";
  const { results } = await env.DB.prepare(
    `SELECT * FROM messages WHERE thread_id = ?1 AND ${trashed ? trashedThread : activeThread}
     AND (date < ?2 OR (date = ?2 AND id < ?3)) ${threadOrder} LIMIT ?4`
  ).bind(id, Number(match[2]), match[3], THREAD_PAGE + 1).all();
  return pageMessages(results, trashed);
}

export async function getThread(env, id, { paged = false } = {}) {
  // A conversation containing only trashed messages opens in Trash. Use
  // the same visible set for all four reads in one D1 snapshot.
  const visible = `thread_id = ?1 AND folder != 'drafts' AND (folder != 'trash' OR NOT EXISTS (
    SELECT 1 FROM messages WHERE thread_id = ?1 AND ${activeThread}
  ))`;
  const [groups, participants, page, reminders] = await env.DB.batch([
    env.DB.prepare(`SELECT ${THREAD_STATS} FROM messages WHERE ${visible} GROUP BY thread_id`).bind(id),
    env.DB.prepare(participantQuery(visible)).bind(id),
    env.DB.prepare(`SELECT * FROM messages WHERE ${visible} ${threadOrder}${paged ? ` LIMIT ${THREAD_PAGE + 1}` : ""}`).bind(id),
    env.DB.prepare("SELECT due,message_id FROM mail_followups WHERE thread_id=?").bind(id),
  ]);
  const latest = page.results[0];
  if (!latest) return null;
  const t = summarizeThread(groups.results[0], latest, participants.results, Date.now());
  const messages = paged ? pageMessages(page.results, t.trashed) : { messages: page.results.map(rowToSummary) };
  return { ...t, reminder: reminders.results[0] || null, timeChange: latest.dismissed_time ? null : proposedTime(latest), ...messages };
}

// What can be done to a whole conversation.
export async function threadAction(env, id, body, deleteMessages) {
  const D = env.DB;
  const latestIncoming = () =>
    D.prepare(
      `SELECT * FROM messages WHERE thread_id = ?1 AND folder IN ('inbox', 'archive') ORDER BY date DESC LIMIT 1`
    )
      .bind(id)
      .first();
  switch (body.action) {
    case "dismiss-time":
      await D.prepare("UPDATE messages SET dismissed_time=1 WHERE thread_id=? AND id=?").bind(id, String(body.messageId || "")).run();
      return;
    case "cancel-followup":
      await D.prepare("DELETE FROM mail_followups WHERE thread_id=? AND message_id=?").bind(id,String(body.messageId || "")).run();
      return;
    case "done":
      await D.prepare(`UPDATE messages SET folder = 'archive', snooze_until = NULL WHERE thread_id = ?1 AND folder = 'inbox'`).bind(id).run();
      break;
    case "inbox":
      await D.prepare(`UPDATE messages SET folder = 'inbox' WHERE thread_id = ?1 AND folder = 'archive'`).bind(id).run();
      break;
    case "read":
      await D.prepare(`UPDATE messages SET unread = 0 WHERE thread_id = ?1`).bind(id).run();
      break;
    case "unread": {
      const m = await latestIncoming();
      if (m) await D.prepare(`UPDATE messages SET unread = 1 WHERE id = ?1`).bind(m.id).run();
      break;
    }
    case "flag": {
      const m = await D.prepare(`SELECT id FROM messages WHERE thread_id = ?1 AND folder != 'drafts' ORDER BY date DESC LIMIT 1`).bind(id).first();
      if (m) await D.prepare(`UPDATE messages SET starred = 1 WHERE id = ?1`).bind(m.id).run();
      break;
    }
    // Later: out of the stream until a time (from Done too: it comes back then)
    case "snooze": {
      const until = Number(body.until);
      if (!Number.isFinite(until) || until <= Date.now()) {
        const err = new Error("Choose a time in the future.");
        err.status = 400;
        throw err;
      }
      const inbox = await D.prepare(`SELECT COUNT(*) AS n FROM messages WHERE thread_id = ?1 AND folder = 'inbox'`).bind(id).first();
      if (!inbox?.n) await D.prepare(`UPDATE messages SET folder = 'inbox' WHERE thread_id = ?1 AND folder = 'archive'`).bind(id).run();
      await D.prepare(`UPDATE messages SET snooze_until = ?2 WHERE thread_id = ?1 AND folder = 'inbox'`).bind(id, until).run();
      break;
    }
    case "unsnooze":
      await D.prepare(`UPDATE messages SET snooze_until = NULL WHERE thread_id = ?1`).bind(id).run();
      break;
    case "unflag":
      await D.prepare(`UPDATE messages SET starred = 0 WHERE thread_id = ?1`).bind(id).run();
      break;
    case "trash":
      await D.prepare(
        `UPDATE messages SET prev_folder = folder, folder = 'trash', snooze_until = NULL, trashed_at = ?2
         WHERE thread_id = ?1 AND folder NOT IN ('trash', 'drafts')`
      )
        .bind(id, Date.now())
        .run();
      break;
    case "restore":
      await D.prepare(
        `UPDATE messages SET folder = COALESCE(prev_folder, 'inbox'), prev_folder = NULL, trashed_at = NULL WHERE thread_id = ?1 AND folder = 'trash'`
      )
        .bind(id)
        .run();
      break;
    case "delete": {
      const { results } = await D.prepare(`SELECT id FROM messages WHERE thread_id = ?1 AND folder != 'drafts'`).bind(id).all();
      if (results.length) await deleteMessages(env, results.map((r) => r.id));
      break;
    }
    case "category": {
      const category = body.category === "updates" ? "updates" : "people";
      await D.prepare(`UPDATE messages SET category = ?2 WHERE thread_id = ?1`).bind(id, category).run();
      // ("Always": every message from this sender, now and to come)
      if (body.sender) {
        const m = await latestIncoming();
        const sender = (m?.from_email || "").toLowerCase();
        if (sender) {
          await D.batch([
            D.prepare(`INSERT INTO sender_rules (email, category) VALUES (?1, ?2) ON CONFLICT(email) DO UPDATE SET category = ?2`).bind(sender, category),
            D.prepare(`UPDATE messages SET category = ?2 WHERE lower(from_email) = ?1`).bind(sender, category),
          ]);
        }
      }
      break;
    }
    default: {
      const err = new Error("Unknown action");
      err.status = 400;
      throw err;
    }
  }
}

// Figures for the chips: conversations in the stream and unread, for People and Updates; flagged; each address that
// has had mail, with its unread. Added up here, of the conversations in the stream alone (found by their index), rather
// than every conversation there's ever been sent back to be counted: Done keeps them all, and this is asked after
// every change.
export async function counts(env) {
  const now = Date.now();
  const D = env.DB;
  const stream = `SELECT ${AGG} FROM messages WHERE folder NOT IN ('trash', 'drafts') AND thread_id IN (SELECT thread_id FROM messages WHERE folder = 'inbox')
    GROUP BY thread_id`;
  const [sums, later, ups, flagged, trash, drafts, addresses] = await D.batch([
    D.prepare(
      `SELECT SUM(snooze > ?1) AS snoozed,
         SUM(snooze <= ?1 AND category != 'updates') AS people, SUM(snooze <= ?1 AND category != 'updates' AND unread > 0) AS peopleUnread,
         SUM(snooze <= ?1 AND category = 'updates') AS updates, SUM(snooze <= ?1 AND category = 'updates' AND unread > 0) AS updatesUnread
       FROM (${stream})`
    ).bind(now),
    // (for the caught-up screen: the next conversation back from Later, and the newest Updates, whose senders it names)
    D.prepare(`SELECT thread_id, snooze FROM (${stream}) WHERE snooze > ?1 ORDER BY snooze LIMIT 1`).bind(now),
    D.prepare(`SELECT thread_id FROM (${stream}) WHERE snooze <= ?1 AND category = 'updates' ORDER BY last DESC LIMIT 4`).bind(now),
    D.prepare(`SELECT COUNT(DISTINCT thread_id) AS n FROM messages WHERE starred = 1 AND folder NOT IN ('trash', 'drafts')`),
    D.prepare(`SELECT COUNT(DISTINCT thread_id) AS n FROM messages WHERE folder = 'trash'`),
    D.prepare(`SELECT COUNT(*) AS n FROM messages WHERE folder = 'drafts'`),
    // (each address's mail, with what came to it too, kept once on another of yours (also_to), as its list has it:
    // added up below from each address and the others it came to, of which there are few)
    D.prepare(
      `SELECT lower(mailbox) AS address, also_to, COUNT(*) AS n, SUM(folder = 'inbox' AND unread = 1) AS unread FROM messages
       WHERE folder IN ('inbox', 'archive') AND (mailbox LIKE ?1 OR also_to IS NOT NULL) GROUP BY lower(mailbox), also_to`
    ).bind(`%@${env.DOMAIN}`),
  ]);
  const ours = `@${env.DOMAIN}`.toLowerCase(), byAddress = new Map();
  for (const r of addresses.results)
    for (const a of [r.address, ...String(r.also_to || "").split(",")]) {
      if (!a?.endsWith(ours)) continue;
      if (!byAddress.has(a)) byAddress.set(a, { address: a, n: 0, unread: 0 });
      const x = byAddress.get(a);
      x.n += r.n;
      x.unread += r.unread || 0;
    }
  const n = sums.results[0] || {};
  const out = {
    people: { threads: n.people || 0, unread: n.peopleUnread || 0 },
    updates: { threads: n.updates || 0, unread: n.updatesUnread || 0 },
    flagged: flagged.results[0]?.n || 0,
    snoozed: n.snoozed || 0,
    trash: trash.results[0]?.n || 0,
    drafts: drafts.results[0]?.n || 0,
    addresses: [...byAddress.values()].sort((a, b) => b.n - a.n).slice(0, 12).map(({ address, unread }) => ({ address, unread })),
  };

  const next = later.results[0];
  const ids = [...(next ? [next.thread_id] : []), ...ups.results.map((r) => r.thread_id)];
  if (ids.length) {
    const { results: latest } = await D.prepare(
      `SELECT thread_id, from_name, from_email, subject, date FROM messages WHERE thread_id IN (${ids.map((_, i) => `?${i + 1}`).join(",")})
       AND folder = 'inbox' ORDER BY date DESC`
    )
      .bind(...ids)
      .all();
    const first = (id) => latest.find((m) => m.thread_id === id);
    const who = (m) => (m ? { name: m.from_name || "", email: m.from_email } : null);
    if (next) {
      const m = first(next.thread_id);
      out.nextLater = { id: next.thread_id, at: next.snooze, from: who(m), subject: cleanSubject(m?.subject) || "(No Subject)" };
    }
    out.updatesFrom = ups.results.map((r) => who(first(r.thread_id))).filter(Boolean);
  }
  // (the Home Screen badge and the title: unread conversations in People)
  out.inbox = { unread: out.people.unread };
  return out;
}

// Conversations whose Later time has come: back at the top, unread. → their ids and subjects (for a notice)
export async function wakeSnoozed(env) {
  const now = Date.now();
  const { results } = await env.DB.prepare(
    `SELECT thread_id, MAX(snooze_until) AS at FROM messages WHERE snooze_until IS NOT NULL AND snooze_until <= ?1 GROUP BY thread_id`
  )
    .bind(now)
    .all();
  if (!results.length) return [];
  const woken = [];
  for (const r of results) {
    const latest = await env.DB.prepare(
      `SELECT id, subject, from_name, from_email FROM messages WHERE thread_id = ?1 AND folder = 'inbox' ORDER BY date DESC LIMIT 1`
    )
      .bind(r.thread_id)
      .first();
    await env.DB.batch([
      env.DB.prepare(`UPDATE messages SET snooze_until = NULL, bumped_at = ?2 WHERE thread_id = ?1 AND snooze_until IS NOT NULL`).bind(r.thread_id, r.at),
      ...(latest ? [env.DB.prepare(`UPDATE messages SET unread = 1 WHERE id = ?1`).bind(latest.id)] : []),
    ]);
    if (latest) woken.push({ threadId: r.thread_id, subject: cleanSubject(latest.subject) || "(No Subject)", from: latest.from_name || latest.from_email });
  }
  await bumpVersion(env);
  return woken;
}

// Unsubscribe: how often you open a sender's mail, and how they say to stop
export async function unsubInfo(env, threadId) {
  const m = await env.DB.prepare(
    `SELECT from_email, from_name, unsub, unsub_post, mailbox FROM messages WHERE thread_id = ?1 AND unsub IS NOT NULL ORDER BY date DESC LIMIT 1`
  )
    .bind(threadId)
    .first();
  if (!m) return null;
  const { results } = await env.DB.prepare(`SELECT unread FROM messages WHERE from_email = ?1 AND folder != 'drafts' ORDER BY date DESC LIMIT 12`)
    .bind(m.from_email)
    .all();
  const links = [...m.unsub.matchAll(/<([^>]+)>/g)].map((x) => x[1].trim());
  return {
    sender: { name: m.from_name || "", email: m.from_email },
    opened: results.filter((r) => !r.unread).length,
    of: results.length,
    https: links.find((l) => /^https:\/\//i.test(l)) || null,
    mailto: links.find((l) => /^mailto:/i.test(l)) || null,
    oneClick: !!m.unsub_post,
    mailbox: m.mailbox,
  };
}
