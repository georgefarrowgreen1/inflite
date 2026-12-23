// Notifications: whose devices there are, and how a note gets to each. A browser's is locked and signed by packages/server/src/webpush.ts,
// as the status page's are. The iPhone app's go the same way with another signature: ./apns.ts.
import { Refused } from '@inflite/contract';
import { hashText, keep, reveal } from '@inflite/server';
import { fit, keysLoad, push, pushable as browsers, vapid as keyOf, type Sent, type Sub } from '@inflite/server/webpush.ts';
import { appleReady, isApple, sendApple } from './apns.ts';
import { reach } from './safe.ts';
import { broke, type Deps, type Env, type Note } from './types.ts';

export { authorization, lock, type Sent, type Sub } from '@inflite/server/webpush.ts';
/** A browser's own notification service, or one iPhone at Apple's. */
export const pushable = (endpoint: string) => browsers(endpoint) || isApple(endpoint);
/** The key that says it's InFlite. ('live' is what it was locked under first, so it's always that) */
export const vapid = (env: Env) => keyOf(env, 'live');
/** A note as the device gets it. (Its kind has done its work here.) */
export const pack = ({ kind: _k, urgent: _u, until: _t, ttl: _l, ...n }: Note, most?: number): Uint8Array => fit(n, most);

/* ---- devices ---- */
export async function remember(env: Env, account: string, access: string, s: Sub, name: string, now: number) {
  if (!pushable(s.endpoint)) throw new Refused('cannot', 'This browser’s notifications go through a service InFlite doesn’t know.');
  if (isApple(s.endpoint) && !appleReady(env)) throw new Refused('cannot', 'Notifications in the app aren’t set up yet.');
  if (!await keysLoad(s)) throw new Refused('bad_request', 'Those notification keys aren’t right.');
  const hash = await hashText(s.endpoint), sub = await keep(env.KEEP_KEY, 'push', account, JSON.stringify(s));
  await env.DB.batch([
    env.DB.prepare('INSERT INTO devices (hash, account, access, name, sub, made) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (hash) DO UPDATE SET account = ?2, access = ?3, name = ?4, sub = ?5, made = ?6').bind(hash, account, access, name, sub, now),
    env.DB.prepare('DELETE FROM devices WHERE account = ?1 AND hash NOT IN (SELECT hash FROM devices WHERE account = ?1 ORDER BY made DESC LIMIT 20)').bind(account),
  ]);
}
/** When the service may stop trying a device it can't reach: a day after it was said, or as soon as whoever said it asked. */
export const lapses = (n: Pick<Note, 'ttl'>, at: number) => at + Math.min(n.ttl ?? 86400, 86400) * 1000;
export async function sendTo(env: Env, d: Deps, sub: Sub, n: Note, at: number): Promise<Sent> {
  if (isApple(sub.endpoint)) return sendApple(env, d, sub, n, at);
  const post = (url: string, init: RequestInit) => reach(d, url, init, { check: (u) => { if (!pushable(u.href)) throw new Error('elsewhere'); }, wait: 10000, most: 64 * 1024 });
  return push(sub, pack(n), { key: await vapid(env), contact: env.ORIGIN ?? 'https://2.inflite.ai', now: d.now(), until: lapses(n, at), tag: n.tag, post, refused: (status) => broke('push', { name: 'refused', status }) });
}
/** Sends a note to an account's devices; answers with those worth another go, and in how long. */
export async function notify(env: Env, d: Deps, account: string, n: Note, at: number, only?: string): Promise<{ sent: number; again: { hash: string; seconds: number }[] }> {
  const { results } = await env.DB.prepare(`SELECT hash, sub FROM devices WHERE account = ?1${only ? ' AND hash = ?2' : ''}`).bind(...only ? [account, only] : [account]).all<{ hash: string; sub: string }>();
  const again: { hash: string; seconds: number }[] = []; let sent = 0;
  await Promise.all(results.map(async (row) => {
    let s: Sent; try { s = await sendTo(env, d, JSON.parse(await reveal(env.KEEP_KEY, 'push', account, row.sub)) as Sub, n, at); } catch (e) { broke('push', e); return; }
    if (s === 'sent') sent++; else if (s === 'gone') await env.DB.prepare('DELETE FROM devices WHERE hash = ?1 AND account = ?2').bind(row.hash, account).run(); else if (s !== 'refused') again.push({ hash: row.hash, seconds: s.again });
  }));
  return { sent, again };
}
