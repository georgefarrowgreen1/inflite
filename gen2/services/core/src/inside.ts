// The words inside a text file, so that search finds it by them. They're kept beside the item's own, which are written
// again whenever it's renamed, and belong to the bytes they came from: other bytes, and they've gone before those are read.
import { together } from '@inflite/server';
import { kept } from './bytes.ts';
import { broke, type Env } from './env.ts';
import type { Row } from './store.ts';
import { wordsOf } from './words.ts';

/** No bigger than this is read, and of that no more than so many letters are kept. */
const BIGGEST = 256 * 1024, MOST = 100_000, KINDS = ['text/plain', 'text/csv', 'text/markdown', 'application/json'], ENDS = ['.txt', '.csv', '.md', '.json'];
interface File { kind?: string; file?: string; mime?: string; size?: number }
const fileOf = (r: Row): File => r.type === 'document' ? JSON.parse(r.data) as File : {};
/** What's inside this item, to go after its own words. `item` is SQL for its id. */
export const wordsInside = (item: string) => `coalesce((SELECT char(10) || x.words FROM inside x WHERE x.item = ${item}), '')`;
/** What search finds these by, written again: their own words, and what's inside them now. One that's changed since is left as it is. */
export function worded(db: D1Database, rows: Row[]): D1PreparedStatement[] {
  const all = JSON.stringify(rows.filter((r) => !r.sealed && r.deleted === null).map((r) => [r.id, r.version, wordsOf(r.type, JSON.parse(r.data)).replace(/\p{Surrogate}|\0/gu, '')])), same = "FROM json_each(?1) w JOIN items i ON i.id = json_extract(w.value, '$[0]') AND i.version = json_extract(w.value, '$[1]')";
  return [db.prepare(`DELETE FROM found WHERE rowid IN (SELECT i.n ${same})`).bind(all), db.prepare(`INSERT INTO found (rowid, id, space, title, body) SELECT i.n, i.id, i.space, i.title, json_extract(w.value, '$[2]') || ${wordsInside('i.id')} ${same} WHERE true`).bind(all)];
}
/** It has other bytes: what was inside the ones before is forgotten. For the same batch. */
export const forgotten = (db: D1Database, now: Row): D1PreparedStatement[] => [db.prepare('DELETE FROM inside WHERE item = ?1').bind(now.id), ...worded(db, [now])];
/** Copies have the same words inside as what they were copied from. `pairs`: each one's id, and that one's. */
export const alike = (db: D1Database, pairs: [string, string][], rows: Row[]): Promise<unknown> => together(db, [db.prepare(`INSERT OR IGNORE INTO inside (item, key, words) SELECT i.id, x.key, x.words FROM json_each(?1) w JOIN inside x ON x.item = json_extract(w.value, '$[1]') JOIN items i ON i.id = json_extract(w.value, '$[0]') AND json_extract(i.data, '$.file') = x.key`).bind(JSON.stringify(pairs)), ...worded(db, rows)]);

/** The words in these bytes, or none if they aren't text at all. */
function textOf(b: ArrayBuffer): string {
  if (b.byteLength > BIGGEST) return ''; try { const s = new TextDecoder('utf-8', { fatal: true }).decode(b); return s.includes('\0') ? '' : s.slice(0, MOST).replace(/[\uD800-\uDBFF]$/, ''); } catch { return ''; }
}
/** Reads a file that has just come and keeps its words, if it's a kind that has any. One that has none is noted too, so that it's read once. */
export async function readInside(env: Env, row: Row): Promise<void> {
  const db = env.DB, { kind, file, mime, size } = fileOf(row), name = row.title.toLowerCase(); if (kind !== 'file' || !file || !size || size > BIGGEST || !(KINDS.includes(mime ?? '') || ENDS.some((e) => name.endsWith(e)))) return;
  try {
    const b = await (await kept(env, file))?.read(); if (!b) return; const words = textOf(await new Response(b as BodyInit).arrayBuffer());
    // (as it is by now: it may have been renamed while it was read, or have other bytes, which are read by themselves)
    for (let turn = 0; turn < 4; turn++) {
      const now = await db.prepare('SELECT * FROM items WHERE id = ?1').bind(row.id).first<Row>(); if (!now || now.deleted !== null || fileOf(now).file !== file) return;
      const [kept] = await together(db, [db.prepare('INSERT INTO inside (item, key, words) SELECT id, ?2, ?3 FROM items WHERE id = ?1 AND version = ?4 ON CONFLICT (item) DO UPDATE SET key = excluded.key, words = excluded.words RETURNING item').bind(now.id, file, words, now.version), ...worded(db, [now])]); if (kept!.results.length) return;
    }
  } catch (e) { broke('inside', e); }
}
/** Text files of someone's that nobody has read: they were here before this was, or couldn't be read when they came. A few at a time, as their things are tidied. */
export async function unread(env: Env, account: string): Promise<void> {
  const { results } = await env.DB.prepare(`SELECT i.* FROM items i WHERE i.owner = ?1 AND i.type = 'document' AND i.deleted IS NULL AND json_extract(i.data, '$.kind') = 'file' AND json_extract(i.data, '$.file') IS NOT NULL AND json_extract(i.data, '$.size') BETWEEN 1 AND ${BIGGEST}
    AND (json_extract(i.data, '$.mime') IN (SELECT value FROM json_each(?2)) OR ${ENDS.map((e) => `i.title LIKE '%${e}'`).join(' OR ')}) AND NOT EXISTS (SELECT 1 FROM inside x WHERE x.item = i.id AND x.key = json_extract(i.data, '$.file')) ORDER BY i.n DESC LIMIT 40`).bind(account, JSON.stringify(KINDS)).all<Row>();
  for (const r of results) await readInside(env, r);
}
