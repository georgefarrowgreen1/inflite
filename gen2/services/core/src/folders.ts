// Folders inside folders: never one inside itself, never too deep, and one removed with all that's in it.
import { Refused, placeOf } from '@inflite/contract';
import type { Ctx } from './env.ts';
import { visible } from './spaces.ts';
import { Stale, commit, dataOf, explain, findAll, toItem, type Done, type Row, type Why } from './store.ts';
import { cap } from './views/say.ts';
import { quoted } from './words.ts';

/** How deep folders go. */
export const DEEP = 16;
const DEEPEST = 'That’s too many folders deep. Sixteen is the most.', IN = "i.type = 'document' AND json_extract(i.data, '$.folder')", UP = "json_extract(i.data, '$.folder')";
/** What one removal takes: more than this many things, or this much of them, is more than one write can hold. */
const MOST = 500, HEAVY = 8_000_000;
export const isFolder = (r: Row) => r.type === 'document' && dataOf<'document'>(r).kind === 'folder';
/** SQL: that `i` went into the Bin along with folder `f`, whose child it is: at the same moment, with nothing in the history about it by itself. */
export const ALONG = "i.space = f.space AND i.deleted = f.deleted AND NOT EXISTS (SELECT 1 FROM journal j WHERE j.item = i.id AND j.version = i.version AND j.did = 'removed')";

/** The folder something says it's in, and those that one is in, from the inside out. It stops a step after the deepest there may be, so a loop ends too. */
const above = async (db: D1Database, id: string) => (await db.prepare(`WITH RECURSIVE up(id, deep) AS (SELECT ?1, 1 UNION ALL SELECT ${UP}, deep + 1 FROM up JOIN items i ON i.id = up.id WHERE deep <= ${DEEP} AND i.type = 'document' AND ${UP} IS NOT NULL) SELECT id FROM up ORDER BY deep`).bind(id).all<{ id: string }>()).results.map((r) => r.id);
/** SQL for how many folders deep the ones inside ?1 go, itself counted. */
const DOWN = `down(id, deep) AS (SELECT ?1, 1 UNION SELECT i.id, deep + 1 FROM down JOIN items i ON ${IN} = +down.id WHERE deep <= ${DEEP} AND i.deleted IS NULL AND json_extract(i.data, '$.kind') = 'folder')`;
/** For the same batch as a folder's move, once it's written: two devices that each did half of a loop can't both be right. */
const holds = (db: D1Database, id: string) => db.prepare(`WITH RECURSIVE up(id, deep) AS (SELECT ?1, 1 UNION ALL SELECT ${UP}, deep + 1 FROM up JOIN items i ON i.id = up.id WHERE deep <= ${DEEP} AND i.type = 'document' AND ${UP} IS NOT NULL), ${DOWN} INSERT INTO guard (ok) SELECT (SELECT max(deep) FROM up) + (SELECT max(deep) FROM down) <= ${DEEP + 1}`).bind(id);
/** Refuses a folder that would be inside itself, or too deep, and gives what checks it again in the same batch. */
export async function fits(c: Ctx, was: Row, now: Row): Promise<D1PreparedStatement[]> {
  const db = c.env.DB, id = dataOf<'document'>(now).folder!, fresh = was === now, no = (words: string) => new Refused('cannot', words, { field: 'data.folder' }), to = (await findAll(db, [id])).get(id);
  // (a new one may be going into another that's as new. Or into one that's gone since, by somebody with no connection: then it's in the Library)
  if (!to || to.deleted !== null || !(await visible(db, c.actor)).includes(to.space)) { if (!fresh) throw new Refused('not_found', 'That folder isn’t here any more.', { field: 'data.folder' }); }
  else if (!isFolder(to)) throw new Refused('bad_request', 'That isn’t a folder.', { field: 'data.folder' });
  else if (to.space !== now.space) throw no('That folder is in another space.');
  const up = await above(db, id); if (up.includes(now.id)) throw no('A folder can’t go inside itself.');
  const down = fresh ? 1 : (await db.prepare(`WITH RECURSIVE ${DOWN} SELECT max(deep) AS n FROM down`).bind(now.id).first<number>('n'))!;
  if (up.length + down > DEEP) throw no(DEEPEST); return [holds(db, now.id)];
}
/** Whether a folder that's coming back out of the Bin with `kids` can go into this one again, and what checks it as it does. */
export async function fitsAgain(db: D1Database, r: Row, kids: Row[], into: string): Promise<D1PreparedStatement | null> {
  const up = await above(db, into); if (up.includes(r.id)) return null; let down = 1;
  for (let at = new Set([r.id]); down <= DEEP; down++) { at = new Set(kids.filter((k) => isFolder(k) && at.has(dataOf<'document'>(k).folder!)).map((k) => k.id)); if (!at.size) break; }
  return up.length + down > DEEP ? null : holds(db, r.id);
}
/** Everything in a folder, however far down: what's in it now, or if it's in the Bin, what went there with it. */
export async function within(db: D1Database, f: Row): Promise<Row[]> {
  const inside = `WITH RECURSIVE w(id) AS (SELECT ?1 UNION SELECT i.id FROM w JOIN items f ON f.id = w.id JOIN items i ON ${IN} = +w.id WHERE ${f.deleted === null ? 'i.space = f.space AND i.deleted IS NULL' : ALONG} LIMIT ${MOST + 2})`;
  // (weighed first: this many long notes are more than can be read at once)
  const { n, size } = (await db.prepare(`${inside} SELECT count(*) AS n, sum(length(i.data) + length(i.links)) AS size FROM w JOIN items i ON i.id = w.id`).bind(f.id).first<{ n: number; size: number }>())!;
  if (n > MOST + 1) throw new Refused('cannot', `That folder has more than ${MOST} things in it. Remove some of what’s inside first.`); if (n > 1 && size > HEAVY) throw new Refused('cannot', 'There’s too much in that folder to remove it in one go. Remove some of what’s inside first.');
  return n < 2 ? [] : (await db.prepare(`${inside} SELECT i.* FROM w JOIN items i ON i.id = w.id WHERE i.id <> ?1`).bind(f.id).all<Row>()).results;
}
export const andInside = (n: number) => !n ? '' : n === 1 ? ' and the one thing in it' : ` and the ${n} things in it`;
/** Removes a folder and everything in it, all at one time. */
export async function removeAll(c: Ctx, was: Row, because: Why, undoes: string | null = null): Promise<Done & { count: number }> {
  const db = c.env.DB, gone = (r: Row): Row => ({ ...r, version: r.version + 1, updated: +c.now, deleted: +c.now, gone: null, because: null });
  for (let turn = 0; ; turn++) {
    const kids = await within(db, was), now = gone(was), d = dataOf<'document'>(was), fixed = kids.find((k) => k.readonly);
    if (fixed) throw new Refused('cannot', `${cap(quoted(toItem(fixed, c.actor)))} comes from ${placeOf({ source: fixed.source, type: fixed.type, mine: fixed.owner === c.actor.account })}, and can’t be removed here. Move it out of the folder first.`);
    // (one that's somehow inside what's in it would be hidden in the Bin by itself)
    if (kids.some((k) => k.id === d.folder)) { delete d.folder; now.data = JSON.stringify(d); }
    const entry = explain(c, 'removed', was, now, `Removed ${quoted(toItem(was, c.actor))}${andInside(kids.length)}`, because, undoes); now.because = null;
    try { c.touch(was.space, 'items', (await commit(db, [{ was, now, entry, push: true }, ...kids.map((k) => ({ was: k, now: gone(k), push: true }))])).get(was.space)); return { item: toItem(now, c.actor), row: now, journal: entry.id, count: kids.length + 1 }; }
    catch (e) {
      if (!(e instanceof Stale)) throw e; const at = (await findAll(db, [was.id])).get(was.id)?.version;
      // (something in it was changed as it went: it goes as it is by now)
      if (at !== was.version) throw new Refused('changed_elsewhere', undefined, { current: at }); if (turn < 3) continue; throw new Refused('busy');
    }
  }
}
