// How much room someone's files take, and how much they have. Everything kept counts, once, against someone who has it:
// what's in the Bin and what files were before too, but never a copy, which is the same bytes. A file on its way up has
// its room kept from the start, so that two can't both have the last of it. (A copy of someone else's has to fit all the same: `borrow`)
import { Refused, type AnswerOf } from '@inflite/contract';
import { iso, type Handlers } from '@inflite/server';
import { GOES } from './drive.ts';
import type { Env } from './env.ts';
import { inReach } from './spaces.ts';
import { brief, toItem, visible, type Row } from './store.ts';
import { known } from './stored.ts';
import { sizeOf } from './words.ts';

/** Bytes for each person. The setting is in GB, counted in thousands as sizes are shown, and 1 without it. */
export const roomIn = (env: Env) => { const n = Number(env.ROOM_GB ?? 1); return Math.round((Number.isFinite(n) && n > 0 ? n : 1) * 1e9); };
/** How long after its last part a file still has its room kept. After that it asks again as it carries on: one that was given up on doesn't keep anything else out. */
export const QUIET = 10 * 60e3;
// (each is SQL, and so are `who` and `now`. A file that takes another's place will be that one's owner's, so it counts there)
/** What's here in InFlite, or will be: not what's in its own person's Google Drive (./drive.ts). */
const HERE = '(s.place IS NULL OR s.holder <> s.account)';
const KEPT = (who: string) => `coalesce((SELECT sum(s.size) FROM stored s WHERE s.account = ${who} AND s.gone IS NULL AND ${HERE}), 0)`;
const COMING = (who: string, now: string, its = '') => `coalesce((SELECT sum(u.size) FROM uploads u WHERE u.at > ${now} - ${QUIET} AND coalesce((SELECT r.owner FROM items r WHERE r.id = u.replaces AND r.deleted IS NULL), u.account) = ${who} AND NOT EXISTS (SELECT 1 FROM stored s WHERE s.key = u.key)${its}), 0)`;
const fits = (who: string, size: string, now: string, limit: string) => `${KEPT(who)} + ${COMING(who, now)} + ${size} <= ${limit}`;

const LIVE = 'AND i.deleted IS NULL', FILE = "json_extract(i.data, '$.file')", MINE = `i.type = 'document' AND +i.owner = ?1`;
/** Whether something of theirs names a stored file: as it is, or as it was. `+` keeps the query to the index on what's named (stored.ts). */
const has = (more: string) => `EXISTS (SELECT 1 FROM items i WHERE ${MINE} AND ${FILE} = +s.key ${more})`, had = (more: string) => `EXISTS (SELECT 1 FROM versions v JOIN items i ON i.id = v.item WHERE v.key = s.key AND ${MINE} ${more})`;
/** What someone's files take, and how much of it is earlier versions or in the Bin. Each file is one thing: in use if anything has it so, then
 *  an earlier version, and only then in the Bin, so that what's said to be in the Bin is what emptying it gives back. `its`: the end of a WHERE, for an
 *  app that's only told of what's in some spaces. To it a file that nothing it can reach has isn't there, so it's in none of these. */
const sums = (its = '') => `SELECT coalesce(sum(${its ? 'CASE WHEN what IS NOT NULL THEN size END' : 'size'}), 0) AS kept, coalesce(sum(CASE what WHEN 'was' THEN size END), 0) AS versions, coalesce(sum(CASE what WHEN 'bin' THEN size END), 0) AS bin
  FROM (SELECT s.size, CASE WHEN ${has(LIVE + its)} THEN 'now' WHEN ${had(LIVE + its)} THEN 'was' WHEN ${has(its)} OR ${had(its)} THEN 'bin' END AS what FROM stored s WHERE s.account = ?1 AND s.gone IS NULL AND ${HERE})`;
interface Sums { kept: number; versions: number; bin: number }

export interface Upload { id: string; account: string; space: string; folder: string | null; name: string; mime: string; size: number; key: string; upload: string; parts: number; at: number; replaces: string | null }
const COLS = ['id', 'account', 'space', 'folder', 'name', 'mime', 'size', 'key', 'upload', 'parts', 'at', 'replaces'] as const;
const said = (n: number) => sizeOf(n).replace(/\.0 (?=GB)/, ' ');
/** Refuses what there isn't room for. `owner`: who it will count against. It's asked again as the upload is written down (`begin`). */
export async function room(env: Env, owner: string, me: string, size: number, now: number): Promise<void> {
  const limit = roomIn(env), r = (await env.DB.prepare(`SELECT ${KEPT('?1')} AS kept, ${COMING('?1', '?2')} AS coming`).bind(owner, now).first<{ kept: number; coming: number }>())!; if (r.kept + r.coming + size <= limit) return;
  if (owner !== me) throw new Refused('too_big', 'There isn’t room for that where the file is kept. Add it as a new one instead.');
  const left = limit - r.kept;
  if (size > limit) throw new Refused('too_big', `That’s ${said(size)}, and there’s ${said(limit)} in all for your files.`);
  if (size <= left) throw new Refused('too_big', `That’s ${said(size)}, and files on their way up now are taking the room. Wait for them to finish, or stop one and try again in ten minutes.`);
  // (what needn't be missed first, if it's enough by itself. What's removed waits in the Bin, so anything else takes emptying it too)
  const { bin, versions: was } = (await env.DB.prepare(sums()).bind(me).first<Sums>())!, need = r.kept + r.coming + size - limit;
  const how = bin && bin >= need ? `Empty the Bin to get ${said(bin)} back.` : was && was >= need ? `Clear earlier versions of your files, in Settings, to get ${said(was)} back.` : bin && was && bin + was >= need ? `Empty the Bin and clear earlier versions of your files, in Settings, to get ${said(bin + was)} back.`
    : `Remove something large, then empty the Bin${bin ? `, which has ${said(bin)} in it already` : ''}.`;
  throw new Refused('too_big', left < 1 ? `That’s ${said(size)}, and you have no room left. ${how}` : said(size) === said(left) ? `That’s just more than the ${said(left)} you have left. ${how}` : `That’s ${said(size)}, and you have ${said(left)} left. ${how}`, { field: 'room' });
}
/** Writes an upload down, only if there's still room for it. */
export const begin = async (env: Env, u: Upload, owner: string): Promise<boolean> => !!await env.DB.prepare(`INSERT INTO uploads (${COLS.join(', ')}) SELECT ${COLS.map((_, i) => `?${i + 1}`).join(', ')} WHERE ${fits('?13', '?7', '?11', '?14')} ON CONFLICT DO NOTHING RETURNING id`).bind(...COLS.map((k) => u[k]), owner, roomIn(env)).first();
/** Keeps an upload's room for it as it goes on, and asks for it again if it had been quiet too long. */
export async function goOn(env: Env, u: Upload, now: number): Promise<void> {
  if (u.at > now - QUIET / 2) return; const db = env.DB, owner = await db.prepare('SELECT owner FROM items WHERE id = ?1 AND deleted IS NULL').bind(u.replaces).first<string>('owner') ?? u.account;
  if (await db.prepare(`UPDATE uploads SET at = ?2 WHERE id = ?1 AND (at > ?2 - ${QUIET} OR ${fits('?3', 'size', '?2', '?4')}) RETURNING id`).bind(u.id, now, owner, roomIn(env)).first()) return;
  await room(env, owner, u.account, u.size, now); throw new Refused('busy');
}

/** Refuses copies of other people's files past what this person has room for. A copy costs nothing while the first is there,
 *  but counts against whoever has it once that goes; so all they've borrowed must fit as though it were theirs already. */
export async function borrow(env: Env, me: string, keys: string[], now: number): Promise<void> {
  const db = env.DB, { others, more } = (await db.prepare(`WITH mine (item, key) AS (SELECT i.id, ${FILE} FROM items i WHERE i.owner = ?1 AND i.type = 'document'), had (key) AS (SELECT key FROM mine WHERE key IS NOT NULL UNION SELECT v.key FROM mine m JOIN versions v ON v.item = m.item)
    SELECT coalesce(sum(s.size), 0) AS others, coalesce(sum(CASE WHEN s.key NOT IN (SELECT key FROM had) THEN s.size END), 0) AS more FROM stored s WHERE s.key IN (SELECT key FROM had UNION SELECT value FROM json_each(?2)) AND s.account <> ?1 AND s.gone IS NULL`).bind(me, JSON.stringify(keys)).first<{ others: number; more: number }>())!; if (!more) return;
  const limit = roomIn(env), r = (await db.prepare(`SELECT ${KEPT('?1')} + ${COMING('?1', '?2')} AS used`).bind(me, now).first<{ used: number }>())!, left = limit - r.used - (others - more); if (more <= left) return;
  throw new Refused('too_big', `There isn’t room for that copy. It’s ${said(more)}, which would count as yours if the first were removed, and you have ${left < 1 ? 'no room' : said(left)} left${others > more ? ', with the copies you have already' : ''}. Remove something large, then empty the Bin.`);
}

/** Someone's Google Drive, as it's kept (./drive.ts). */
export interface Drive { account: string; who: string; state: 'on' | 'back' | 'off'; after: number; folder: string | null; older: string | null; used: number | null; most: number | null; full: number | null; many: number | null; at: number }
/** What fits in it, by what Google last said. */
export const roomThere = (d: Drive) => d.used === null || d.most === null ? Number.MAX_SAFE_INTEGER : Math.max(0, d.most - d.used);
/** Whether what's coming back from their Drive fits. */
export async function roomFor(env: Env, me: string, size: number, now: number): Promise<void> {
  const r = (await env.DB.prepare(`SELECT ${KEPT('?1')} + ${COMING('?1', '?2')} AS used`).bind(me, now).first<{ used: number }>())!, left = Math.max(0, roomIn(env) - r.used);
  if (size > left) throw new Refused('too_big', `There isn’t room to bring them back. They’re ${said(size)}, and you have ${said(left)} left here.`, { field: 'room' });
}
/** What their Drive has, for the Storage screen. Null: they've never had one here, or nothing's left of it. */
async function drive(env: Env, me: string): Promise<AnswerOf<'files.room'>['drive']> {
  const db = env.DB, d = await db.prepare('SELECT * FROM drives WHERE account = ?1').bind(me).first<Drive>(); if (!d) return undefined;
  const [there, goes, all] = await db.batch<{ n: number; size: number; least: number | null }>([
    db.prepare('SELECT count(*) AS n, coalesce(sum(s.size), 0) AS size FROM stored s WHERE s.holder = ?1 AND s.place IS NOT NULL AND s.gone IS NULL AND s.lost IS NULL').bind(me),
    db.prepare(`SELECT count(*) AS n, coalesce(sum(s.size), 0) AS size FROM stored s WHERE ${GOES}`).bind(me), db.prepare(`SELECT count(*) AS n, coalesce(sum(s.size), 0) AS size, min(s.size) AS least FROM stored s WHERE ${GOES} AND s.made > ?2`).bind(me, d.after),
  ]), at = there!.results[0]!, here = goes!.results[0]!, waits = all!.results[0]!, left = d.state === 'back' ? at.n : waits.n; if (d.state === 'off' && !at.n) return undefined;
  return { who: d.who, state: d.state, count: at.n, size: at.size, ...d.used === null ? {} : { used: d.used }, ...d.most === null ? {} : { limit: d.most }, ...d.folder ? { folder: d.folder } : {}, full: d.state === 'on' && waits.n > 0 && (!!d.full || waits.least! > roomThere(d)), here: { count: here.n, size: here.size }, ...d.many && left ? { moving: { of: Math.max(d.many, left), done: Math.max(0, d.many - left) } } : {} };
}

export const roomViews: Pick<Handlers<'core', Env>, 'files.room'> = {
  async 'files.room'(c) {
    // (an app has no files, so there's no room for it to hear of)
    if (c.actor.via === 'app') throw new Refused('not_found');
    const db = c.env.DB, me = c.actor.account, its = inReach(c.actor, 'i.space'); await known(c.env, { account: me });
    const [taken, coming, files, largest] = await db.batch<Record<string, unknown>>([
      db.prepare(sums(its)).bind(me),
      db.prepare(`SELECT ${COMING('?1', '?2', inReach(c.actor, 'u.space'))} AS n`).bind(me, +c.now),
      db.prepare(`SELECT count(*) AS n FROM items i WHERE i.owner = ?1 AND i.type = 'document' ${LIVE} AND ${FILE} IS NOT NULL${its}`).bind(me),
      db.prepare(`SELECT * FROM items i WHERE i.owner = ?1 AND i.type = 'document' ${LIVE} AND ${FILE} IS NOT NULL AND i.space IN (SELECT value FROM json_each(?2)) ORDER BY json_extract(i.data, '$.size') DESC, i.updated DESC, i.id LIMIT 10`).bind(me, JSON.stringify(await visible(db, c.actor))),
    ]);
    const sum = taken!.results[0] as unknown as Sums, theirs = its ? undefined : await drive(c.env, me);
    return { ...theirs ? { drive: theirs } : {}, used: sum.kept + Number(coming!.results[0]!.n), limit: roomIn(c.env), bin: sum.bin, versions: sum.versions, count: Number(files!.results[0]!.n), now: iso(+c.now), largest: (largest!.results as unknown as Row[]).map((r) => { const i = toItem(r, c.actor); return { ...brief({ ...i, title: i.title || 'Untitled' }, c.actor.zone), size: i.type === 'document' ? i.data.size ?? 0 : 0 }; }) };
  },
};
