// Where something from the first generation is now, by the name it had there: for a link in an old message, and for what's
// left on a device. Someone else's is answered as if there were no such thing. And a file it hadn't sent from a device yet,
// which is one file here however often it's sent.
import type { OldPart } from '@inflite/contract';
import { b64u, hashText, type Handlers } from '@inflite/server';
import { kept } from './bytes.ts';
import type { Env } from './env.ts';
import type { Upload } from './room.ts';
import { dataOf, visible, type Row } from './store.ts';

/** How each part is known here: what it's an item of, the connector it came through, and what it was copied as. (Files come two ways: the ordinary copy, and `left`, from a device) */
const KNOWN: Record<OldPart, { type: Row['type']; source?: string; areas?: string[]; kind?: string }> = {
  notes: { type: 'document', source: 'gen1-notes' }, calendar: { type: 'event', source: 'gen1-calendar' }, people: { type: 'person', source: 'gen1-people' }, reminders: { type: 'task', source: 'gen1-reminders' },
  files: { type: 'document', areas: ['files', 'left'], kind: 'file' }, folders: { type: 'document', areas: ['files'], kind: 'folder' }, activities: { type: 'activity', source: 'gen1-fitness', areas: ['fitness'], kind: 'activity' },
};
const ROOMS: Record<string, string> = { note: '/note/', list: '/list/', file: '/file/', folder: '/library/folder/' };
/** The address it opens at, as the app has it (app/src/parts/kinds.ts). */
const placeOf = (r: Row) => `${r.type === 'person' ? '/people/' : r.type === 'document' ? ROOMS[dataOf<'document'>(r).kind] ?? '/item/' : '/item/'}${encodeURIComponent(r.id)}`;

export const leftViews: Pick<Handlers<'core', Env>, 'left.find'> = {
  async 'left.find'(c) {
    const k = KNOWN[c.query.part], db = c.env.DB;
    // (still linked to it, moved here from it, or copied)
    const { results } = await db.prepare(`SELECT * FROM items WHERE type = ?4 AND deleted IS NULL AND id IN (SELECT id FROM items WHERE owner = ?1 AND source = ?3 AND ref = ?2 UNION ALL SELECT item FROM came WHERE account = ?1 AND source = ?3 AND ref = ?2
      UNION ALL SELECT item FROM carried WHERE account = ?1 AND area IN (SELECT value FROM json_each(?5)) AND ref = ?2 AND part = '' AND kind = ?6 AND item IS NOT NULL) ORDER BY created, id`)
      .bind(c.mine, c.query.ref, k.source ?? '', k.type, JSON.stringify(k.areas ?? []), k.kind ?? '').all<Row>(); if (!results.length) return { to: null };
    const spaces = await visible(db, c.actor), r = results.find((x) => spaces.includes(x.space)); return { to: r ? placeOf(r) : null };
  },
};

/* ---- a file it hadn't sent ---- */
/** The upload one is sent as, always the same, so the item made of it is too; and whether that's here already, by this way or the ordinary copy. */
export async function sentAs(db: D1Database, account: string, ref: string): Promise<{ upload: string; item: string | null }> {
  const own = (await hashText(`${account} left ${ref}`)).slice(0, 32);
  const item = await db.prepare("SELECT id FROM items WHERE id = ?1 UNION ALL SELECT i.id FROM carried c JOIN items i ON i.id = c.item WHERE c.account = ?2 AND c.area IN ('files', 'left') AND c.ref = ?3 AND c.part = '' AND c.kind = 'file' LIMIT 1").bind(`itm_${own}`, account, ref).first<string>('id');
  return { upload: `upl_${item ? item.slice(4) : own}`, item };
}
/** What it was called there, written down before it goes up. (Apart from the ordinary copy's, which counts its own against what's there) */
export const named = (db: D1Database, account: string, ref: string, item: string, size: number, now: number) => db.prepare("INSERT INTO carried (account, area, ref, item, kind, more, size, state, at) VALUES (?1, 'left', ?2, ?3, 'file', json_object('own', ?3), ?4, 'found', ?5) ON CONFLICT DO UPDATE SET item = excluded.item, state = 'found', here = NULL, size = excluded.size, at = excluded.at").bind(account, ref, item, size, now);
/** The ordinary copy of the very same file, where this one would go. The older InFlite may have had it from the device all along, and its answer been
 *  lost: there it has an id of its own, which the device never learnt, so only its name, its place and what's in it can say. Null: it's a new one. */
export async function alikeAs(env: Env, account: string, own: string, u: Pick<Upload, 'key' | 'size' | 'name' | 'space'>, folder: string | null): Promise<string | null> {
  const { results } = await env.DB.prepare(`SELECT i.id, c.sha FROM carried l JOIN carried c ON c.account = l.account JOIN items i ON i.id = c.item WHERE l.account = ?1 AND l.area = 'left' AND json_extract(l.more, '$.own') = ?2 AND c.area = 'files' AND c.kind = 'file' AND c.part = '' AND c.size = ?3 AND c.sha IS NOT NULL
    AND i.deleted IS NULL AND i.title = ?4 AND i.space = ?5 AND json_extract(i.data, '$.folder') IS ?6 AND json_extract(i.data, '$.file') = c.key`).bind(account, own, u.size, u.name, u.space, folder).all<{ id: string; sha: string }>(); if (!results.length) return null;
  const sha = await shaOf(env, u.key); return results.find((r) => r.sha === sha)?.id ?? null;
}
/** What's in one that's kept, in short. Null when it isn't there any more. */
export async function shaOf(env: Env, key: string): Promise<string | null> { const b = await (await kept(env, key))?.read(); if (!b) return null; const sum = new (crypto as unknown as { DigestStream: typeof DigestStream }).DigestStream('SHA-256'); await b.pipeTo(sum); return b64u(await sum.digest); }
/** What a device has sent that the ordinary copy hasn't met: each as it was when it came, whatever's been done with it since. Its own page there may send it too, once
 *  that InFlite's gone back to, under an id of its own: it's this one all the same. */
export const sentHere = async (db: D1Database, account: string) => (await db.prepare(`SELECT l.item, l.size, json_extract(l.more, '$.name') AS name, json_extract(l.more, '$.folder') AS folder, json_extract(l.more, '$.key') AS key FROM carried l JOIN items i ON i.id = l.item AND i.owner = ?1 WHERE l.account = ?1 AND l.area = 'left' AND l.state = 'here'
  AND json_extract(l.more, '$.key') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM carried c WHERE c.account = ?1 AND c.area = 'files' AND c.item = l.item) ORDER BY l.at, l.ref`).bind(account).all<{ item: string; size: number; name: string; folder: string | null; key: string }>()).results;
/** It's a file here now, `r`: the one its upload was named for, `own`, or the one whose place it took. Nothing happens for one that never had a name there. */
export const arrived = (db: D1Database, account: string, own: string, r: Pick<Row, 'id' | 'version'>) => db.prepare("UPDATE carried SET state = 'here', here = ?4, item = ?3, more = (SELECT json_insert(carried.more, '$.name', i.title, '$.folder', json_extract(i.data, '$.folder'), '$.key', json_extract(i.data, '$.file')) FROM items i WHERE i.id = ?3) WHERE account = ?1 AND area = 'left' AND json_extract(more, '$.own') = ?2").bind(account, own, r.id, r.version);
/** It never became one. */
export const forgotten = (db: D1Database, item: string) => db.prepare("DELETE FROM carried WHERE item = ?1 AND area = 'left' AND state = 'found' AND NOT EXISTS (SELECT 1 FROM items WHERE id = ?1)").bind(item);
/** The file here that came from there, asked for by its own id or by the one its upload was named for. (One they've removed since is still known to have come, and isn't sent again) */
export const cameAs = (db: D1Database, account: string, id: string) => db.prepare("SELECT item FROM carried WHERE account = ?1 AND area IN ('files', 'left') AND kind = 'file' AND (item = ?2 OR json_extract(more, '$.own') = ?2) LIMIT 1").bind(account, id).first<string>('item');
