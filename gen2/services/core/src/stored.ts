// The one place that names a stored file's key, or lets go of one. What's under a key never changes: a file that's
// replaced has a new key, and the old one is a version of it until it's one too many. Several things may name one key,
// so a copy costs nothing, and its bytes go once nothing does. A key that's been let go of is marked `gone` along with
// the last thing that named it, so that nothing half way through can name it again, and its row is kept for a day after.
import { Refused, itemTypes } from '@inflite/contract';
import { newId, together } from '@inflite/server';
import { broke, type Ctx, type Env } from './env.ts';
import { letGoOf } from './fitness/leave.ts';
import { emptied, type Row, type Write } from './store.ts';

/** Earlier versions kept of each file. */
export const VERSIONS = 20;
const DAY = 864e5, LOT = 1000, FILE = "json_extract(i.data, '$.file')";
interface Bytes { file?: string; mime?: string; size?: number }
const bytesOf = (r: Row | null): Bytes => r?.type === 'document' ? JSON.parse(r.data) as Bytes : {};
/** A copy (`c`, in `carried`) that nothing names yet, because it's still to be switched to. Once there's an item, that says
 *  what's kept: one somebody removed isn't coming back, unless going back is what removed it and it's on its way here again. */
const WAITS = `c.state = 'copied' AND CASE WHEN c.out IS NULL THEN NOT EXISTS (SELECT 1 FROM items i WHERE i.id = c.item AND i.deleted IS NOT NULL)
  ELSE EXISTS (SELECT 1 FROM crossings x WHERE x.account = c.account AND x.area = c.area AND x.state IN ('copying', 'checked')) END`;
/** Whether anything names this key: an item, an earlier version of one, or a copy still waiting. `of`: anything of theirs. Both are SQL.
 *  (each `+` is so that it's looked up by the key: a column's own type would keep it from `items_file`, and an owner would have all of theirs read) */
const named = (key: string, of?: string) => { const theirs = (who: string) => of ? ` AND +${who} = ${of}` : ''; return `(EXISTS (SELECT 1 FROM items i WHERE i.type = 'document' AND ${FILE} = +${key}${theirs('i.owner')})
  OR EXISTS (SELECT 1 FROM versions v JOIN items i ON i.id = v.item WHERE v.key = ${key}${theirs('i.owner')}) OR EXISTS (SELECT 1 FROM carried c WHERE c.key = ${key} AND ${WAITS}${theirs('c.account')}))`; };
/** Whose room it takes: whoever has it in use, before whoever has it in the Bin or as an earlier version. */
const OWNER = `coalesce((SELECT i.owner FROM items i WHERE i.type = 'document' AND ${FILE} = +stored.key ORDER BY i.deleted IS NOT NULL, i.created, i.id LIMIT 1),
  (SELECT i.owner FROM versions v JOIN items i ON i.id = v.item WHERE v.key = stored.key ORDER BY i.deleted IS NOT NULL, i.created, i.id LIMIT 1), (SELECT c.account FROM carried c WHERE c.key = stored.key AND ${WAITS} LIMIT 1), account)`;
/** Marks what nothing names, and passes the rest to someone who has it if whoever it counted against hasn't. For the batch that took the names away, or any time after. */
function loosed(db: D1Database, of: { keys: string[] } | { account: string }, now: number): D1PreparedStatement[] {
  const [from, v] = 'keys' in of ? ['json_each(?1)', JSON.stringify(of.keys)] : ['(SELECT key AS value FROM stored WHERE account = ?1 AND gone IS NULL)', of.account];
  // (one that never had a row gets one, so that it's known about until it has really gone)
  return [db.prepare(`INSERT INTO stored (key, account, size, mime, made, gone) SELECT k.value, '', 0, '', ?2, ?2 FROM ${from} k WHERE NOT ${named('k.value')} ON CONFLICT (key) DO UPDATE SET gone = coalesce(stored.gone, excluded.gone)`).bind(v, now),
    db.prepare(`UPDATE stored SET account = ${OWNER} WHERE key IN (SELECT value FROM ${from}) AND gone IS NULL AND NOT ${named('stored.key', 'stored.account')}`).bind(v)];
}
/** One that's in a Drive InFlite may still sign in to is put in Google's bin first (./drive.ts), however long that takes. */
export const FOR_GOOGLE = "(place IS NOT NULL AND lost IS NULL AND EXISTS (SELECT 1 FROM drives d WHERE d.account = stored.holder AND d.state <> 'off'))";
/** Deletes the bytes of those that are marked. What can't be deleted now stays marked, and the next tidying has it. `over`: and their rows, as nothing can be about to name them. */
async function clear(env: Env, keys: string[], over = false): Promise<void> {
  const { results } = await env.DB.prepare('SELECT s.key FROM json_each(?1) k JOIN stored s ON s.key = k.value WHERE s.gone IS NOT NULL').bind(JSON.stringify(keys)).all<{ key: string }>(), gone = results.map((r) => r.key); if (!gone.length) return;
  try { await env.FILES.delete(gone); } catch (e) { broke('stored', e); return; }
  if (over) await env.DB.prepare(`DELETE FROM stored WHERE gone IS NOT NULL AND key IN (SELECT value FROM json_each(?1)) AND NOT ${FOR_GOOGLE}`).bind(JSON.stringify(gone)).run();
}
const lots = (keys: Iterable<string>) => { const all = [...new Set(keys)]; return Array.from({ length: Math.ceil(all.length / LOT) }, (_, i) => all.slice(i * LOT, (i + 1) * LOT)); };

/** Sees that every file of an account's, or one item's, has its row in `stored`: a version from before there were any takes files in without. Safe to run at any time. */
export async function known(env: Env, of: { account: string } | { item: string }): Promise<void> {
  await env.DB.prepare(`INSERT OR IGNORE INTO stored (key, account, size, mime, made)
    SELECT json_extract(data, '$.file'), owner, coalesce(json_extract(data, '$.size'), 0), coalesce(json_extract(data, '$.mime'), 'application/octet-stream'), created
    FROM items WHERE ${'item' in of ? 'id' : 'owner'} = ?1 AND type = 'document' AND json_extract(data, '$.file') IS NOT NULL`).bind('item' in of ? of.item : of.account).run();
}
/** The rows for files that are new in these writes, for the same batch, which is refused if any of them has been let go of. */
export function taken(db: D1Database, writes: Write[]): D1PreparedStatement[] {
  const all = writes.flatMap(({ was, now, entry }) => {
    if (now.deleted !== null || now.type !== 'document') return []; const b = bytesOf(now), had = bytesOf(was), same = b.file === had.file; if (!b.file || (same && was!.deleted === null)) return [];
    return [[b.file, now.owner, same ? '' : entry?.account ?? '', b.size ?? 0, b.mime ?? 'application/octet-stream', had.file && !same ? now.updated : now.created]];
  }); if (!all.length) return [];
  const v = JSON.stringify(all), col = (n: number) => `json_extract(w.value, '$[${n}]')`;
  return [db.prepare(`INSERT OR IGNORE INTO stored (key, account, who, size, mime, made) SELECT ${[0, 1, 2, 3, 4, 5].map(col).join(', ')} FROM json_each(?1) w`).bind(v),
    db.prepare(`INSERT INTO guard (ok) SELECT NOT EXISTS (SELECT 1 FROM json_each(?1) w JOIN stored s ON s.key = ${col(0)} WHERE s.gone IS NOT NULL)`).bind(v)];
}
/** A write that gives an item other bytes: refuses if they aren't kept any more, and gives what keeps the ones it had as a version, for the same batch.
 *  They may be an earlier version's, or have just come up: then their upload is still there to say so. */
export async function swapped(c: Ctx, was: Row, now: Row): Promise<D1PreparedStatement[]> {
  const db = c.env.DB, old = bytesOf(was).file, key = bytesOf(now).file!; await known(c.env, { item: was.id });
  if (!await db.prepare('SELECT 1 AS x FROM stored WHERE key = ?1 AND gone IS NULL UNION ALL SELECT 1 FROM uploads WHERE key = ?1 AND account = ?2 AND NOT EXISTS (SELECT 1 FROM stored WHERE key = ?1) LIMIT 1').bind(key, c.actor.account).first()) throw new Refused('cannot', 'That version isn’t kept any more.');
  const { results } = await db.prepare('SELECT key, at FROM versions WHERE item = ?1 ORDER BY at DESC, id DESC').bind(was.id).all<{ key: string; at: number }>(), over = [...(old ? [old] : []), ...results.map((r) => r.key)].filter((k, i, all) => k !== key && all.indexOf(k) === i).slice(VERSIONS);
  return [
    db.prepare('INSERT INTO guard (ok) SELECT EXISTS (SELECT 1 FROM stored WHERE key = ?1 AND gone IS NULL)').bind(key),
    // (in the order they were put aside, even if two were in one moment)
    ...(old ? [db.prepare('INSERT INTO versions (id, item, key, at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (item, key) DO UPDATE SET at = excluded.at').bind(newId('ver'), was.id, old, Math.max(+c.now, (results[0]?.at ?? 0) + 1))] : []),
    db.prepare('DELETE FROM versions WHERE item = ?1 AND key IN (SELECT value FROM json_each(?2))').bind(was.id, JSON.stringify([key, ...over])),
    ...(over.length ? loosed(db, { keys: over }, +c.now) : []),
  ];
}
/** Marks keys as let go of, in the batch that takes away what named them: `letGo` after it deletes them, and if that never happens the next tidying does. */
export const going = (db: D1Database, keys: string[], now: number): D1PreparedStatement[] => lots(keys).flatMap((some) => loosed(db, { keys: some }, now));
/** Lets go of keys that nothing names now. After the rows that named them have gone, never before. */
export async function letGo(env: Env, keys: string[], now = Date.now()): Promise<void> { for (const some of lots(keys)) { await together(env.DB, loosed(env.DB, { keys: some }, now)); await clear(env, some); } }
/** What's left of each type of thing once it's been emptied, as JSON, to ask SQL for by type. */
export const blanks = () => JSON.stringify(Object.fromEntries(itemTypes.map((t) => [t, emptied(t).data])));
const RACE = 'EXISTS (SELECT 1 FROM fit_races r WHERE r.item = items.id AND r.gone IS NOT items.deleted)';
/** SQL: what a line of the history says of something that has gone for good. */
export const WENT = "CASE did WHEN 'made' THEN 'Added something that’s been removed for good' WHEN 'removed' THEN 'Removed something for good' ELSE 'Changed something that’s been removed for good' END";
/** And every word of them in the history, plans and answers kept, of whoever they were theirs or shared with. */
function untold(db: D1Database, ids: string, still: string): D1PreparedStatement[] {
  const folk = `account IN (SELECT owner FROM items WHERE id IN ${still} UNION SELECT account FROM members WHERE space IN (SELECT space FROM items WHERE id IN ${still}))`, names = (col: string) => `EXISTS (SELECT 1 FROM json_tree(${col}) t WHERE t.atom IN ${still})`;
  return [
    db.prepare(`UPDATE journal SET before = NULL, after = NULL, why = NULL, say = ${WENT} WHERE item IN ${still}`).bind(ids),
    db.prepare(`DELETE FROM plans WHERE ${folk} AND (${names('steps')} OR ${names('results')})`).bind(ids), db.prepare(`DELETE FROM once WHERE ${folk} AND ${names('reply')}`).bind(ids),
  ];
}
/** Empties removed items for good: what they said, what was found inside them, how they were before, every word of them in the history, here and in what's still to be told to their source, and for a ride what Fitness has of it. `keys` are to be let go of once it's done: they're marked here, so if that never happens the next tidying does it. One that's been put back meanwhile is left as it is. */
export async function emptying(db: D1Database, rows: Row[], now = Date.now()): Promise<{ all: D1PreparedStatement[]; keys: string[] }> {
  if (!rows.length) return { all: [], keys: [] };
  const ids = JSON.stringify(rows.map((r) => [r.id, r.version])), still = "(SELECT i.id FROM json_each(?1) w JOIN items i ON i.id = json_extract(w.value, '$[0]') WHERE i.version = json_extract(w.value, '$[1]') AND i.deleted IS NOT NULL)";
  const { results } = await db.prepare("SELECT v.key FROM json_each(?1) w JOIN versions v ON v.item = json_extract(w.value, '$[0]')").bind(ids).all<{ key: string }>();
  const rides = await letGoOf(db, rows.flatMap((r) => r.type === 'activity' ? [r.id] : []), { ids, of: still }), keys = [...rows.flatMap((r) => bytesOf(r).file ?? []), ...results.map((r) => r.key), ...rides.keys]; return { keys, all: [
    // (once Fitness has let go of a ride, its item's time is all it's known by: so that's kept, as the recording has it, or a service that still has the ride would bring it back)
    ...(rides.also.length ? [db.prepare(`UPDATE items SET starts = coalesce((SELECT a.start FROM fit_activities a WHERE a.item = items.id), starts) WHERE type = 'activity' AND id IN ${still}`).bind(ids)] : []),
    ...['versions', 'inside', 'pins'].map((t) => db.prepare(`DELETE FROM ${t} WHERE item IN ${still}`).bind(ids)),
    // (and a race that's still theirs, out of the diary, is on the day they'd moved it to there)
    db.prepare(`UPDATE items SET title = '', links = '[]', data = json_extract(?2, '$.' || type), because = NULL, chip = NULL, starts = CASE WHEN type = 'activity' AND (EXISTS (SELECT 1 FROM fit_sources f WHERE f.item = items.id) OR ${RACE}) THEN starts END, ends = NULL, all_day = CASE WHEN type = 'activity' AND ${RACE} THEN all_day END, all_day_until = NULL, repeats = 0 WHERE id IN ${still}`).bind(ids, blanks()),
    // (and without what it was, a source that won't let go of its copy can't bring it back: it's asked again)
    db.prepare(`UPDATE outbox SET before = NULL WHERE item IN ${still}`).bind(ids),
    ...rides.also, ...going(db, keys, now), ...untold(db, ids, still),
  ] };
}
/** Lets go of what nothing has named for a day, and finishes what was let go of a day ago, whoever's it was. The end of an account's tidying. */
export async function strays(env: Env, account: string, now: number): Promise<void> {
  const db = env.DB, old = now - DAY, list = async (sql: string, ...v: unknown[]) => (await db.prepare(sql).bind(...v).all<{ key: string }>()).results.map((r) => r.key);
  // (what's only someone else's now, as they left the space it's in, stops counting against them)
  await letGo(env, await list(`SELECT key FROM stored WHERE account = ?1 AND gone IS NULL AND made <= ?2 AND NOT ${named('stored.key', '?1')} LIMIT ${LOT}`, account, old), now);
  const due = await list(`SELECT key FROM stored WHERE gone <= ?1 ORDER BY ${FOR_GOOGLE} LIMIT ${LOT}`, old); if (!due.length) return;
  // (asked once more: nothing should have named one since. If something has it's wanted, as long as its bytes are still there: a row never says they are when they've gone)
  const wanted: string[] = []; for (const { key, place } of (await db.prepare(`SELECT s.key, s.place FROM json_each(?1) k JOIN stored s ON s.key = k.value WHERE ${named('s.key')}`).bind(JSON.stringify(due)).all<{ key: string; place: string | null }>()).results) if (place || await env.FILES.head(key)) wanted.push(key);
  if (wanted.length) await db.prepare(`UPDATE stored SET gone = NULL, account = ${OWNER} WHERE key IN (SELECT value FROM json_each(?1))`).bind(JSON.stringify(wanted)).run();
  await clear(env, due, true);
}
/** Someone goes: nothing is counted against them or says it was theirs. `rows` go last in the batch that takes the rest of them; then `bytes`, given any keys that same batch marked. `more`: keys of theirs that aren't files yet. */
export async function forsaken(env: Env, account: string, now: number, more: string[]): Promise<{ rows: D1PreparedStatement[]; bytes: (also?: string[]) => Promise<void> }> {
  const db = env.DB; await known(env, { account });
  const { results } = await db.prepare(`SELECT key FROM stored WHERE account = ?1 UNION SELECT ${FILE} FROM items i WHERE i.owner = ?1 AND i.type = 'document' AND ${FILE} IS NOT NULL
    UNION SELECT v.key FROM versions v JOIN items i ON i.id = v.item WHERE i.owner = ?1 UNION SELECT key FROM carried WHERE account = ?1 AND key IS NOT NULL`).bind(account).all<{ key: string }>(), all = lots([...results.map((r) => r.key), ...more]);
  return { rows: [...all.flatMap((keys) => loosed(db, { keys }, now)), ...loosed(db, { account }, now), db.prepare("UPDATE stored SET account = CASE account WHEN ?1 THEN '' ELSE account END, who = CASE who WHEN ?1 THEN 'gone' ELSE who END WHERE account = ?1 OR who = ?1").bind(account)], bytes: async (also = []) => { for (const keys of lots([...all.flat(), ...also])) await clear(env, keys, true); } };
}
