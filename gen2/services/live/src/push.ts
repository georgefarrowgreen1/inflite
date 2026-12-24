// Notifications: whose devices there are, and how a note gets to each. A browser's is locked and signed by packages/server/src/webpush.ts,
// as the status page's are. The iPhone app's go the same way with another signature: ./apns.ts.
import { Refused } from '@inflite/contract';
import { hashText, keep, ms, reveal } from '@inflite/server';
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
export async function remember(env: Env, account: string, access: string, s: Sub, name: string, now: number, only: 'weather' | null = null) {
  if (!pushable(s.endpoint)) throw new Refused('cannot', 'This browser’s notifications go through a service InFlite doesn’t know.');
  if (isApple(s.endpoint) && !appleReady(env)) throw new Refused('cannot', 'Notifications in the app aren’t set up yet.');
  if (!await keysLoad(s)) throw new Refused('bad_request', 'Those notification keys aren’t right.');
  const hash = await hashText(s.endpoint), sub = await keep(env.KEEP_KEY, 'push', account, JSON.stringify(s));
  await env.DB.batch([
    // (an app says this each time it opens, so how it has been doing is kept: turning it off and on begins again)
    env.DB.prepare('INSERT INTO devices (hash, account, access, name, sub, made, only) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT (hash) DO UPDATE SET sent = CASE WHEN account = ?2 THEN sent END, failing = CASE WHEN account = ?2 THEN failing END, why = CASE WHEN account = ?2 THEN why END, also = CASE WHEN account = ?2 THEN also END, account = ?2, access = ?3, name = ?4, sub = ?5, made = ?6, only = ?7').bind(hash, account, access, name, sub, now, only),
    env.DB.prepare('DELETE FROM devices WHERE account = ?1 AND hash NOT IN (SELECT hash FROM devices WHERE account = ?1 ORDER BY made DESC LIMIT 20)').bind(account),
    // (the one that stopped is this one, back under another address)
    env.DB.prepare('DELETE FROM lost WHERE account = ?1 AND (hash = ?2 OR name = ?3 AND only IS ?4)').bind(account, hash, name, only),
  ]);
}
/** When a note stops being worth bringing: a day on, or sooner if it says so, as a time or as so many seconds from when it was said. */
export const endsAt = (n: Pick<Note, 'until' | 'ttl'>, at: number) => Math.min(at + Math.min(n.ttl ?? 86400, 86400) * 1000, n.until ? ms(n.until) : Infinity);
export async function sendTo(env: Env, d: Deps, sub: Sub, n: Note, at: number): Promise<Sent> {
  if (isApple(sub.endpoint)) return sendApple(env, d, sub, n, at);
  const post = (url: string, init: RequestInit) => reach(d, url, init, { check: (u) => { if (!pushable(u.href)) throw new Error('elsewhere'); }, wait: 10000, most: 64 * 1024 });
  return push(sub, pack(n), { key: await vapid(env), contact: env.ORIGIN ?? 'https://2.inflite.ai', now: d.now(), until: endsAt(n, at), tag: n.tag, post, refused: (status) => broke('push', { name: 'refused', status }) });
}
/** How it went with one device. `later`: its service asked to wait, or didn't answer, and says how many seconds. */
export interface Went { hash: string; name: string; went: 'sent' | 'refused' | 'gone' | 'later'; seconds?: number }
/** Writes down how a device is doing. `later` is for one that has been tried enough. One that has gone is kept as lost, so that they can be told it stopped. */
export async function stands(env: Env, account: string, { hash, name, went }: Went, now: number): Promise<void> {
  const db = env.DB, one = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(account, hash, now, ...v);
  try {
    if (went === 'gone') await db.batch([one('INSERT INTO lost (account, hash, name, at, only) VALUES (?1, ?2, ?4, ?3, (SELECT only FROM devices WHERE account = ?1 AND hash = ?2)) ON CONFLICT (account, hash) DO UPDATE SET name = ?4, at = ?3, only = excluded.only', name), db.prepare('DELETE FROM devices WHERE account = ?1 AND hash = ?2').bind(account, hash)]);
    else if (went === 'sent') await one('UPDATE devices SET sent = ?3, failing = NULL, why = NULL WHERE account = ?1 AND hash = ?2').run();
    else await one('UPDATE devices SET failing = coalesce(failing, ?3), why = ?4 WHERE account = ?1 AND hash = ?2', went === 'refused' ? 'refused' : 'unreachable').run();
  } catch (e) { broke('push:device', e); }
}
/** InFlite's own, by whether they've said it's another phone than the one Weather's on. */
const split = <T extends { also: number | null }>(rest: T[]) => ({ apart: rest.filter((r) => r.also), same: rest.filter((r) => !r.also) });
/** Which of InFlite's leave the weather to Weather, as things stand: what `notify` does when it reaches every one of Weather's. */
export const leaves = (d: { name: string; only: string | null; also: number | null }, all: (typeof d)[]) => !d.only && !d.also && all.filter((r) => r.only && r.name === d.name).length >= split(all.filter((r) => !r.only)).same.filter((r) => r.name === d.name).length;
/** Which of someone's devices a note is for. What isn't about the weather is never for Weather by itself. */
export const FOR = (weather: boolean) => weather ? '' : ' AND only IS NULL';
/** Sends a note to an account's devices, all at once, and says how it went with each. `one`: only to this device, as it's being tried again; `last`: and it won't be after this. `all`: a test, which goes to every one of
 *  them alike. (Whether it should go is ./notices.ts's to say, and nothing else calls this) */
export async function notify(env: Env, d: Deps, account: string, n: Note, at: number, { one, last = false, all = false }: { one?: string; last?: boolean; all?: boolean } = {}): Promise<Went[]> {
  const { results } = await env.DB.prepare(`SELECT hash, name, sub, only, also FROM devices WHERE account = ?1${one ? ' AND hash = ?2' : FOR(all || n.kind === 'weather')}`).bind(...one ? [account, one] : [account]).all<{ hash: string; name: string; sub: string; only: string | null; also: number | null }>();
  const send = (to: typeof results) => Promise.all(to.map(async ({ hash, name, sub }): Promise<Went> => {
    let s: Sent = 'refused'; try { s = await sendTo(env, d, JSON.parse(await reveal(env.KEEP_KEY, 'push', account, sub)) as Sub, n, at); } catch (e) { broke('push', e); }
    if (typeof s !== 'string') return { hash, name, went: 'later', seconds: s.again }; const went = { hash, name, went: s }; await stands(env, account, went, d.now()); return went;
  }));
  // (Weather's was being tried again for InFlite on the same phone too. It can't be any more, so InFlite has it)
  if (one && results[0]?.only) { const went = await send(results), [w] = went; if (w!.went === 'sent' || w!.went === 'later' && !last) return went; const { results: rest } = await env.DB.prepare('SELECT hash, name, sub, only, also FROM devices WHERE account = ?1 AND only IS NULL AND also IS NULL AND name = ?2').bind(account, w!.name).all<typeof results[number]>(); return [...went, ...await send(rest)]; }
  const own = results.filter((r) => r.only), rest = results.filter((r) => !r.only); if (all || !own.length || !rest.length) return send(results);
  // (Weather by itself has it first, and InFlite on the same phone isn't told again. All that says it's the same phone is what it's called, so if more are called that than Weather reached, they're all told. One they've said is another phone is told whatever Weather's was)
  const first = await send(own), had = (name: string) => first.filter((w) => w.name === name && w.went === 'sent').length, { apart, same } = split(rest), called = (name: string) => same.filter((r) => r.name === name).length, [second, others] = await Promise.all([send(same.filter((r) => called(r.name) > had(r.name))), send(apart)]);
  // (InFlite's had it there, so Weather's isn't tried again, or it'd come twice)
  const [again, over] = [first.filter((w) => !(w.went === 'later' && second.some((o) => o.name === w.name && o.went === 'sent'))), first.filter((w) => w.went === 'later' && second.some((o) => o.name === w.name && o.went === 'sent'))]; for (const w of over) await stands(env, account, w, d.now());
  // (neither was reached yet: only Weather's is tried again, or it'd be told of twice once they can be)
  const waits = new Map<string, number>(); for (const w of again) if (w.went === 'later') waits.set(w.name, (waits.get(w.name) ?? 0) + 1); const held = second.filter((o) => { const n = waits.get(o.name) ?? 0; if (o.went !== 'later' || !n) return true; waits.set(o.name, n - 1); return false; });
  return [...again, ...held, ...others];
}
