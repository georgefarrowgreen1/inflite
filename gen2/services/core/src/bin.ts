// The Bin: what's been removed in the last thirty days and can be put back. It has no table of its own. A folder and what
// went with it share one time, which is what ties them together: they're one row here, and come back or go for good as one.
// What a source removed isn't here, as that's its doing; nor is what's only kept to say that something has gone.
import { BinKind, Refused, type AnswerOf, type ItemData } from '@inflite/contract';
import { cursorOf, iso, ms, readCursor, together, type Handlers } from '@inflite/server';
import type { Ctx, Env } from './env.ts';
import { notATwin } from './fitness/home.ts';
import { ALONG, DEEP, andInside, fitsAgain, isFolder, within } from './folders.ts';
import { KEPT } from './journal.ts';
import { keepAlerts } from './own-alerts.ts';
import { roleIn } from './spaces.ts';
import { Stale, brief, canEdit, commit, dataOf, emptied, explain, find, findAll, mayWrite, rode, toItem, typesFor, visible, type Done, type Row, type Write } from './store.ts';
import { blanks, emptying, known, letGo } from './stored.ts';
import { quoted, wordsOf } from './words.ts';
type Binned = AnswerOf<'bin.list'>['items'][number];

/* ---- putting back ---- */
/** Sources that are InFlite's own, as in store.ts: what came from one keeps its place there, as there's nobody who has let go of it. */
const HERE = new Set(['inflite', 'mail', 'statement', 'file']);
/** Puts back what was removed, and for a folder what went with it. `now` is the row as it's to be, `was` as it is; `undoes` is the entry this undoes, or null from the Bin.
 *  `folder` is false if the folder it was in has gone, or for a to-do its list: then it isn't in one. */
export async function putBack(c: Ctx, now: Row, was: Row, undoes: string | null): Promise<Done & { count: number; folder: boolean }> {
  await notATwin(c, was);
  const db = c.env.DB, key = now.type === 'document' ? 'folder' : now.type === 'task' ? 'list' : null;
  for (let turn = 0; ; turn++) {
    const kids = isFolder(was) ? await within(db, was) : [], all = [was, ...kids], d = dataOf(now) as Record<string, unknown>, into = key && d[key] as string | undefined, also: D1PreparedStatement[] = []; let folder = true;
    if (into) {
      const to = (await findAll(db, [into])).get(into); folder = to?.deleted === null && to.type === 'document' && to.space === now.space && (key === 'list' || isFolder(to));
      if (folder && isFolder(now)) { const holds = await fitsAgain(db, now, kids, into); if (holds) also.push(holds); else folder = false; }
      if (!folder) { delete d[key!]; now = { ...now, data: JSON.stringify(d) }; }
    }
    // (what's still to be removed at its source never was, so it's known there as before; nor was anything from somewhere that only reads. Anything else is made there again)
    const waiting = new Set((await db.prepare('SELECT o.item, o.connector FROM outbox o WHERE o.item IN (SELECT value FROM json_each(?1)) AND o.held IS NULL AND o.tries = 0').bind(JSON.stringify(all.map((r) => r.id))).all<{ item: string; connector: string }>()).results.map((o) => `${o.item} ${o.connector}`));
    const back = (r: Row, to: Row): Row => { const there = !!r.readonly || waiting.has(`${r.id} ${r.source}`); return { ...to, version: r.version + 1, updated: +c.now, deleted: null, gone: null, because: null, source: r.source, readonly: r.readonly, ref: there || HERE.has(r.source) ? r.ref : null, mark: there ? r.mark : null, chip: r.chip }; };
    const row = back(was, now); await keepAlerts(db, c.actor.account, was, row);
    const entry = explain(c, 'changed', was, row, `Put back ${quoted(toItem(row, c.actor))}${andInside(kids.length)}`, {}, undoes), writes: Write[] = [{ was, now: row, entry, push: true }, ...kids.map((k) => ({ was: k, now: back(k, k), push: true }))];
    try { c.touch(row.space, 'items', (await commit(db, writes, also)).get(row.space)); await rode(c, row); return { item: toItem(row, c.actor), row, journal: entry.id, count: all.length, folder }; }
    catch (e) {
      if (!(e instanceof Stale)) throw e; const at = (await findAll(db, [was.id])).get(was.id); if (at?.deleted === null) throw new Refused('already_done', BACK);
      if (at?.version !== was.version) throw new Refused('changed_elsewhere', undefined, { current: at?.version }); if (turn >= 3) throw new Refused('busy');
    }
  }
}
const BACK = 'It’s been put back already.', GONE = 'That isn’t in the Bin any more.';
/** Something that's in the Bin, whoever put it there. */
async function binned(c: Ctx, id: string): Promise<Row> {
  const r = await find(c.env.DB, c.actor, id, { gone: true }), e = emptied(r.type); if (r.deleted === null) throw new Refused('already_done', BACK);
  if (r.deleted <= +c.now - KEPT || r.gone !== null || r.type === 'message' || (r.title === e.title && r.links === e.links && r.data === e.data)) throw new Refused('not_found', GONE); return r;
}

/* ---- looking ---- */
/** SQL for what's in the Bin. ?1: the spaces, ?2: the types, ?3: since when, ?4: what an emptied one of each type holds. */
const IN_BIN = "i.space IN (SELECT value FROM json_each(?1)) AND i.type IN (SELECT value FROM json_each(?2)) AND i.deleted > ?3 AND i.gone IS NULL AND (i.title <> '' OR i.links <> '[]' OR i.data <> json_extract(?4, '$.' || i.type))";
/** (and isn't part of a folder that's there: that has the row) */
const BY_ITSELF = `NOT EXISTS (SELECT 1 FROM items f WHERE i.type = 'document' AND f.id = json_extract(i.data, '$.folder') AND f.id <> i.id AND json_extract(f.data, '$.kind') = 'folder' AND ${ALONG})`;
const SORT = "CASE WHEN i.type <> 'document' THEN i.type WHEN json_extract(i.data, '$.kind') = 'folder' THEN 'file' ELSE json_extract(i.data, '$.kind') END";
const binOf = async (c: Ctx) => [JSON.stringify(await visible(c.env.DB, c.actor)), JSON.stringify(typesFor(c.actor).filter((t) => t !== 'message')), +c.now - KEPT, blanks()];
/** The shared spaces someone runs, and all they can change things in, their own with them. */
async function theirs(c: Ctx) { const { results } = await c.env.DB.prepare("SELECT space, role FROM members WHERE account = ?1 AND role IN ('owner', 'edit')").bind(c.actor.account).all<{ space: string; role: string }>(); return { runs: new Set(results.filter((r) => r.role === 'owner').map((r) => r.space)), edits: new Set([c.actor.account, ...results.map((r) => r.space)]) }; }

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase(), LOT = 4_000_000;
/** Those that have every word, or the start of one, in what they're called or say. Search has none of what's been removed, so each is read, a few megabytes at a time. */
async function* saying(db: D1Database, words: string[], all: { n: number; size: number }[]): AsyncGenerator<Row & { n: number }> {
  const tests = words.map((w) => new RegExp(`(?<![\\p{L}\\p{N}])${w}`, 'u'));
  for (let from = 0, to = 0; from < all.length; from = to) {
    for (let size = 0; to < all.length && to - from < 200 && (to === from || size + all[to]!.size <= LOT); to++) size += all[to]!.size;
    const { results } = await db.prepare('SELECT i.*, x.words FROM json_each(?1) w JOIN items i ON i.n = w.value LEFT JOIN inside x ON x.item = i.id ORDER BY w.key').bind(JSON.stringify(all.slice(from, to).map((r) => r.n))).all<Row & { n: number; words: string | null }>();
    for (const { words: inside, ...r } of results) { const s = plain([r.title, r.sealed ? '' : wordsOf(r.type, JSON.parse(r.data)), inside ?? ''].join('\n')); if (tests.every((t) => t.test(s))) yield r; }
  }
}
/** Each as its row says it: what it is, where it was, who removed it, and until when. */
async function drawn(c: Ctx, rows: Row[], may: Awaited<ReturnType<typeof theirs>>): Promise<Binned[]> {
  if (!rows.length) return []; const db = c.env.DB, me = c.actor.account, ids = JSON.stringify(rows.map((r) => r.id)), wasIn = (r: Row) => r.type === 'document' ? dataOf<'document'>(r).folder : r.type === 'task' ? (dataOf(r) as ItemData['task']).list : undefined;
  const [names, kids, by] = await db.batch([
    db.prepare("SELECT id, space, title, json_extract(data, '$.kind') AS kind FROM items WHERE id IN (SELECT value FROM json_each(?1)) AND type = 'document'").bind(JSON.stringify(rows.flatMap((r) => wasIn(r) ?? []))),
    db.prepare(`WITH RECURSIVE w(top, id) AS (SELECT value, value FROM json_each(?1) UNION SELECT w.top, i.id FROM w JOIN items f ON f.id = w.id JOIN items i ON i.type = 'document' AND json_extract(i.data, '$.folder') = +w.id WHERE ${ALONG}) SELECT top, count(*) - 1 AS n FROM w GROUP BY top`).bind(JSON.stringify(rows.filter(isFolder).map((r) => r.id))),
    // (what went with a folder has nothing about it in the history: whoever removed the folder removed it)
    db.prepare(`WITH RECURSIVE up(top, id, deep) AS (SELECT value, value, 1 FROM json_each(?1) UNION SELECT up.top, f.id, deep + 1 FROM up JOIN items i ON i.id = up.id JOIN items f ON f.id = json_extract(i.data, '$.folder') WHERE deep <= ${DEEP} AND i.type = 'document' AND ${ALONG})
      SELECT up.top, j.account, j.by, coalesce(m.name, j.who) AS who FROM up JOIN items i ON i.id = up.id JOIN journal j ON j.item = i.id AND j.version = i.version AND j.did = 'removed' LEFT JOIN members m ON m.space = i.space AND m.account = j.account`).bind(ids),
  ]) as unknown as [D1Result<{ id: string; space: string; title: string; kind: string }>, D1Result<{ top: string; n: number }>, D1Result<{ top: string; account: string; by: string; who: string }>];
  const place = new Map(names.results.map((r) => [r.id, r])), count = new Map(kids.results.map((r) => [r.top, r.n])), who = new Map(by.results.map((r) => [r.top, r.account !== me ? r.who : r.by === 'token' ? 'one of your apps' : '']));
  return rows.map((r) => {
    const i = toItem(r, c.actor), p = place.get(wasIn(r) ?? ''), folder = p && p.space === r.space && p.kind === (r.type === 'task' ? 'list' : 'folder') ? p.title || 'Untitled' : '';
    return { ...brief({ ...i, title: i.title || 'Untitled' }, c.actor.zone, c.actor.units), removed: iso(r.deleted!), goes: iso(r.deleted! + KEPT), ...(who.get(r.id) ? { who: who.get(r.id) } : {}), ...(folder ? { folder } : {}), inside: count.get(r.id) ?? 0, mine: may.runs.has(r.space) || (r.owner === me && may.edits.has(r.space)) };
  });
}

/* ---- for good ---- */
type Light = Pick<Row, 'id' | 'type' | 'version' | 'owner' | 'space' | 'data'>;
/** These, and what went with those that are folders, as far down as it's this person's to remove: their own, or everything where they run the space. What isn't stays, by itself. */
const taking = async (c: Ctx, ids: string[], everyones: boolean) => (await c.env.DB.prepare(`WITH RECURSIVE w(id) AS (SELECT value FROM json_each(?1) UNION SELECT i.id FROM w JOIN items f ON f.id = w.id JOIN items i ON i.type = 'document' AND json_extract(i.data, '$.folder') = +w.id WHERE ${ALONG} AND (i.owner = ?2 OR ?3 = 1))
  SELECT i.id, i.type, i.version, i.owner, i.space, json_object('file', json_extract(i.data, '$.file')) AS data FROM w JOIN items i ON i.id = w.id`).bind(JSON.stringify(ids), c.actor.account, everyones ? 1 : 0).all<Light>()).results;
/** Removes them for good: what they said, the files, and every word of them in the history, plans and answers kept. Gives the ids of those that went: one put back at the last moment stays. */
async function forGood(c: Ctx, rows: Light[]): Promise<Set<string>> {
  const db = c.env.DB, now = +c.now, went = new Set<string>(), spaces = [...new Set(rows.map((r) => r.space))], STILL = "json_each(?1) w JOIN items i ON i.id = json_extract(w.value, '$[0]') AND i.version = json_extract(w.value, '$[1]') AND i.deleted IS NOT NULL", FOLK = 'account IN (SELECT ?2 UNION SELECT account FROM members WHERE space IN (SELECT value FROM json_each(?3)))';
  // (a file from before there was a row for each: without one, its bytes would never go)
  for (const account of new Set(rows.filter((r) => (JSON.parse(r.data) as { file: string | null }).file).map((r) => r.owner))) await known(c.env, { account });
  for (let i = 0; i < rows.length; i += 500) {
    const some = rows.slice(i, i + 500), ids = JSON.stringify(some.map((r) => [r.id, r.version])), gone = await emptying(db, some as Row[], now), names = (col: string) => `EXISTS (SELECT 1 FROM json_tree(${col}) t WHERE t.atom IN (SELECT i.id FROM ${STILL}))`;
    const done = await together(db, [
      // (going back to the first InFlite may have put it here, to be brought in again by going forward. Not now: they've said it's to go. First, as its bytes are kept while it may be)
      db.prepare(`UPDATE carried SET out = NULL WHERE item IN (SELECT i.id FROM ${STILL})`).bind(ids), ...gone.all,
      db.prepare(`UPDATE journal SET before = NULL, after = NULL, why = NULL, say = CASE did WHEN 'made' THEN 'Added something that’s been removed for good' WHEN 'removed' THEN 'Removed something for good' ELSE 'Changed something that’s been removed for good' END WHERE item IN (SELECT i.id FROM ${STILL})`).bind(ids),
      db.prepare(`DELETE FROM plans WHERE ${FOLK} AND (${names('steps')} OR ${names('results')})`).bind(ids, c.actor.account, JSON.stringify(spaces)), db.prepare(`DELETE FROM once WHERE ${FOLK} AND ${names('reply')}`).bind(ids, c.actor.account, JSON.stringify(spaces)),
      db.prepare(`SELECT i.id FROM ${STILL}`).bind(ids),
    ]);
    for (const r of done.at(-1)!.results as { id: string }[]) went.add(r.id); await letGo(c.env, gone.keys, now);
  }
  if (went.size) for (const s of spaces) c.touch(s); return went;
}

export const binViews: Pick<Handlers<'core', Env>, 'bin.list' | 'bin.restore' | 'bin.remove' | 'bin.empty'> = {
  async 'bin.list'(c) {
    const { kind, q, cursor, limit } = c.query, db = c.env.DB, at = readCursor(cursor), bin = await binOf(c), may = await theirs(c), asked = q?.trim(), words = asked ? [...new Set(plain(asked).match(/[\p{L}\p{N}]+/gu) ?? [])] : [];
    const counts = cursor ? null : db.prepare(`SELECT ${SORT} AS kind, count(*) AS count, sum(i.owner = ?5 AND i.space IN (SELECT value FROM json_each(?6))) AS mine FROM items i WHERE ${IN_BIN} AND ${BY_ITSELF} GROUP BY 1`).bind(...bin, c.actor.account, JSON.stringify([...may.edits])).all<AnswerOf<'bin.list'>['kinds'][number]>();
    // (looked for by a word, what went with a folder is found by itself)
    const from = `FROM items i WHERE ${IN_BIN} AND (?5 IS NULL OR ${SORT} = ?5) AND (?6 IS NULL OR i.deleted < ?6 OR (i.deleted = ?6 AND i.n < ?7))`, v = [...bin, kind ?? null, at?.[0] ?? null, at?.[1] ?? null], rows: (Row & { n: number })[] = [];
    if (!asked) rows.push(...(await db.prepare(`SELECT i.* ${from} AND ${BY_ITSELF} ORDER BY i.deleted DESC, i.n DESC LIMIT ?8`).bind(...v, limit + 1).all<Row & { n: number }>()).results);
    else if (words.length) for await (const r of saying(db, words, (await db.prepare(`SELECT i.n, length(i.data) + coalesce((SELECT length(x.words) FROM inside x WHERE x.item = i.id), 0) AS size ${from} ORDER BY i.deleted DESC, i.n DESC`).bind(...v).all<{ n: number; size: number }>()).results)) { rows.push(r); if (rows.length > limit) break; }
    const page = rows.slice(0, limit), last = page.at(-1), kinds = (await counts)?.results ?? [];
    return { items: await drawn(c, page, may), next: rows.length > limit && last ? cursorOf(last.deleted!, last.n) : null, now: iso(+c.now), kinds: BinKind.options.flatMap((k) => kinds.find((x) => x.kind === k) ?? []) };
  },
  async 'bin.restore'(c) {
    const was = await binned(c, c.params.id); if (!mayWrite(c.actor, was.type)) throw new Refused('not_allowed', 'That key isn’t allowed to do this.');
    if (!await canEdit(c.env.DB, c.actor, was.space)) throw new Refused('not_allowed', 'You can look at this space, but not change it.');
    const { item, count, folder } = await putBack(c, was, was, null); return { item, count, folder };
  },
  async 'bin.remove'(c) {
    const r = await binned(c, c.params.id), role = await roleIn(c.env.DB, c.actor, r.space); if (role !== 'owner' && (role !== 'edit' || r.owner !== c.actor.account)) throw new Refused('not_allowed', 'Only whoever added this, or whoever runs the space, can remove it for good.');
    return { count: (await forGood(c, await taking(c, [r.id], role === 'owner'))).size };
  },
  async 'bin.empty'(c) {
    const { edits } = await theirs(c), { results } = await c.env.DB.prepare(`SELECT i.id FROM items i WHERE ${IN_BIN} AND i.owner = ?5 AND i.space IN (SELECT value FROM json_each(?6)) AND i.deleted <= ?7 AND ${BY_ITSELF}`).bind(...await binOf(c), c.actor.account, JSON.stringify([...edits]), ms(c.body.before)).all<{ id: string }>();
    // (theirs alone, even in a space they run: someone else's is only ever removed for good by itself)
    const went = await forGood(c, await taking(c, results.map((r) => r.id), false)); return { count: results.filter((r) => went.has(r.id)).length };
  },
};
