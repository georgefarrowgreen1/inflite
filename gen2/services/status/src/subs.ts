// The browsers that asked to be told. Nobody says who they are: a browser is a hash of where its notifications go, and the rest of it
// is locked. Anyone may ask, so whether one's taken is decided here and nowhere else.
import { Refused, type StatusBrowser, type StatusPart } from '@inflite/contract';
import { hashText, keep, reveal, secret } from '@inflite/server';
import { keysLoad, pushable, vapid, type Sub } from '@inflite/server/webpush.ts';
import { HOUR, type Env } from './env.ts';
import { world, type World } from './out.ts';
import { packed, pushTo } from './push.ts';
import type { Note } from './tell.ts';

export type Browser = ReturnType<typeof StatusBrowser['parse']>;
/** The key a browser needs before it can ask. */
export const keyOf = async (env: Env) => (await vapid(env, 'status')).pub;
/** As `subs` keeps one, and back. (Locked to its own hash, so that a row copied over another won't open) */
export async function lockSub(env: Env, { endpoint, keys }: Browser): Promise<{ hash: string; sub: string }> { const hash = await hashText(endpoint); return { hash, sub: await keep(env.KEEP_KEY, 'sub', hash, JSON.stringify({ endpoint, ...keys } satisfies Sub)) }; }
export const openSub = async (env: Env, row: { hash: string; sub: string }) => JSON.parse(await reveal(env.KEEP_KEY, 'sub', row.hash, row.sub)) as Sub;

/** Who a note is for, but for the owner's own, which are told of everything. ?1: its parts, as JSON. ?2: 1 if it's planned work. Who's counted before something's said, and who's then sent it, are both this. */
export const FOR = "own = 0 AND (?2 = 0 OR works = 1) AND (parts = '[]' OR ?1 = '[]' OR EXISTS (SELECT 1 FROM json_each(subs.parts) a JOIN json_each(?1) b ON b.value = a.value))";
export const forNote = (n: Pick<Note, 'parts' | 'works'>) => [JSON.stringify(n.parts), Number(!!n.works)] as const;
/** How many browsers would be told: said to the owner before they say it. */
export const howMany = async (db: D1Database, n: Pick<Note, 'parts' | 'works'>) => (await db.prepare(`SELECT count(*) AS n FROM subs WHERE own = 1 OR (${FOR})`).bind(...forNote(n)).first<number>('n')) ?? 0;

/** How many from one address in an hour, and how many browsers there's room for, the owner's own besides. */
const HOURLY = 10, ROOM = 2000;
/** One IPv6 home is a /64: whoever has one has all of it. */
const homeOf = (ip: string) => { if (!ip.includes(':')) return ip; const [a = '', b] = ip.toLowerCase().split('::'), split = (x = '') => x.split(':').filter(Boolean), head = split(a), tail = split(b); return [...head, ...Array<string>(b === undefined ? 0 : Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail].slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':'); };
/** Counts this try, and refuses one too many. Who it was is a hash with a salt that's thrown away with the day, so the next day nobody can tell. */
async function paced(db: D1Database, from: string, now: number): Promise<void> {
  const day = Math.floor(now / 864e5), read = () => db.prepare("SELECT v ->> 'salt' FROM meta WHERE k = 'salt' AND v ->> 'day' = ?1").bind(day).first<string>("v ->> 'salt'"); let salt = await read();
  if (!salt) { await db.batch([db.prepare("DELETE FROM turns WHERE NOT EXISTS (SELECT 1 FROM meta WHERE k = 'salt' AND v ->> 'day' = ?1)").bind(day), db.prepare("INSERT INTO meta (k, v) VALUES ('salt', ?1) ON CONFLICT (k) DO UPDATE SET v = excluded.v WHERE v ->> 'day' <> excluded.v ->> 'day'").bind(JSON.stringify({ day, salt: secret() }))]); salt = (await read())!; }
  const n = await db.prepare('INSERT INTO turns (who, hour, n) VALUES (?1, ?2, 1) ON CONFLICT (who, hour) DO UPDATE SET n = n + 1 RETURNING n').bind(await hashText(`${salt} ${homeOf(from)}`), Math.floor(now / HOUR)).first<number>('n');
  if (n! > HOURLY) throw new Refused('slow_down', 'That’s a lot of tries from here. Come back in an hour.', { retry: Math.ceil((HOUR - now % HOUR) / 1000) });
}
const FULL = 'Too many are signed up just now. The feed says the same things.', NO = 'This browser’s notification service wouldn’t take it. Try again, or use the feed.';
/** One that's been sent a note and hasn't turned it away. `own`: the owner's, for whom there's always room. */
async function keepOne(env: Env, b: Browser, wants: { parts: StatusPart[]; works: boolean } | null, now: number, w: World): Promise<void> {
  const db = env.DB, row = await lockSub(env, b), own = Number(!wants), had = await db.prepare('SELECT sub, own, worked FROM subs WHERE hash = ?1').bind(row.hash).first<{ sub: string; own: number; worked: number | null }>(), sub: Sub = { endpoint: b.endpoint, ...b.keys };
  const parts = JSON.stringify([...new Set(wants?.parts ?? [])]), works = Number(wants?.works ?? true);
  // (one that's told already has only changed its mind, and is sent nothing)
  if (had?.worked) { const was = await openSub(env, { hash: row.hash, sub: had.sub }).catch(() => null); if (was?.p256dh === sub.p256dh && was.auth === sub.auth) { await db.prepare(wants ? 'UPDATE subs SET parts = ?2, works = ?3 WHERE hash = ?1' : 'UPDATE subs SET own = 1 WHERE hash = ?1').bind(...wants ? [row.hash, parts, works] : [row.hash]).run(); return; } }
  const room = "(SELECT count(*) FROM subs WHERE own = 0) < " + ROOM, untried = 'SELECT hash FROM subs WHERE own = 0 AND worked IS NULL ORDER BY made, hash LIMIT 1';
  if (!own && !had && !await db.prepare(`SELECT 1 AS yes WHERE ${room} OR EXISTS (${untried})`).first()) throw new Refused('slow_down', FULL, { retry: 3600 });
  const went = await pushTo(env, sub, packed({ title: 'You’ll be told here', body: own ? 'This browser will be told first when InFlite isn’t working.' : 'This browser will be told when InFlite isn’t working.', tag: 'told', url: `${env.OWN}/` }), 'told', now, w);
  if (went === 'gone' || went === 'refused') { if (went === 'gone') await stop(env, b.endpoint); throw new Refused('cannot', NO); }
  // (if it only didn't answer, it's kept, untried. The oldest that's never worked makes room, and one that has never does)
  const kept = (await db.batch<{ hash: string }>([
    ...(!own && !had ? [db.prepare(`DELETE FROM subs WHERE NOT ${room} AND hash = (${untried})`)] : []),
    db.prepare(`INSERT INTO subs (hash, sub, parts, works, own, made, worked) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE ?5 = 1 OR ${room} OR EXISTS (SELECT 1 FROM subs WHERE hash = ?1)
      ON CONFLICT (hash) DO UPDATE SET sub = excluded.sub, parts = CASE WHEN ?5 = 1 THEN parts ELSE excluded.parts END, works = CASE WHEN ?5 = 1 THEN works ELSE excluded.works END, own = max(own, excluded.own), worked = coalesce(excluded.worked, worked), fails = 0 RETURNING hash`).bind(row.hash, row.sub, parts, works, own, now, went === 'sent' ? now : null),
  ])).at(-1)!.results.length; if (!kept) throw new Refused('slow_down', FULL, { retry: 3600 });
}
/** Takes one that asked, once it's been sent a first note and hasn't turned it away. `from`: the address it asked from, which is only ever kept as a hash of the day's. Refuses with what to say. */
export async function take(env: Env, b: Browser, wants: { parts: StatusPart[]; works: boolean }, from: string, now: number, w: World = world): Promise<void> { await paced(env.DB, from, now); await right(b); await keepOne(env, b, wants, now, w); }
/** Anyone may ask, so it's only ever sent to a browser's own notification service, with keys that load. */
async function right({ endpoint, keys }: Browser): Promise<void> {
  if (!pushable(endpoint)) throw new Refused('cannot', 'This browser’s notifications go through a service this page doesn’t know. The feed says the same things.'); if (!await keysLoad(keys)) throw new Refused('bad_request', 'Those notification keys aren’t right.');
}
/** Lets one go, the owner's or anyone's. Whoever knows where its notifications go may ask, and hears nothing of whether it was there. */
export async function stop(env: Env, endpoint: string): Promise<void> { await env.DB.prepare('DELETE FROM subs WHERE hash = ?1').bind(await hashText(endpoint)).run(); }
/** This browser's the owner's, taken as `take` does. Only for whoever's signed in as the owner. */
export async function first(env: Env, b: Browser, now: number, w: World = world): Promise<void> { await right(b); await keepOne(env, b, null, now, w); }
/** It isn't the owner's any more. It goes on being told as anyone's is. */
export async function unfirst(env: Env, endpoint: string): Promise<void> { await env.DB.prepare('UPDATE subs SET own = 0 WHERE hash = ?1').bind(await hashText(endpoint)).run(); }
