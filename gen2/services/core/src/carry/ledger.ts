// What copying an area needs whatever it holds: how far it's got (`crossings`), one at a time for each person, asking the
// first generation for bytes, and knowing them again by their hash.
import { Refused, type Actor } from '@inflite/contract';
import { b64u, gen1Fetch, secret } from '@inflite/server';
import type { Env } from '../env.ts';
import type { Area } from './run.ts';

export interface Crossing { account: string; area: string; state: 'copying' | 'checked' | 'on' | 'back'; counted: string | null; kept: string; revision: number | null; error: string | null; tries: number; started: number; looked: number; switched: number | null }
export const crossingOf = (db: D1Database, account: string, area: Area) => db.prepare('SELECT * FROM crossings WHERE account = ?1 AND area = ?2').bind(account, area).first<Crossing>();
/** Writes some of it down. For a batch too. Nothing's made: someone who has gone has no crossing, and mustn't get one again. */
export const crossed = (db: D1Database, account: string, area: Area, o: Partial<Omit<Crossing, 'account' | 'area'>>) => {
  const all = Object.entries(o); return db.prepare(`UPDATE crossings SET ${all.map(([k], i) => `${k} = ?${i + 3}`).join(', ')} WHERE account = ?1 AND area = ?2`).bind(account, area, ...all.map(([, v]) => v));
};
/** Begins one, or begins again after going back. One that's under way or done is as it was. */
export async function begun(db: D1Database, account: string, area: Area, now: number): Promise<{ x: Crossing; again: boolean }> {
  const had = await crossingOf(db, account, area); if (had && had.state !== 'back') return { x: had, again: false };
  await db.prepare("INSERT INTO crossings (account, area, state, started) VALUES (?1, ?2, 'copying', ?3) ON CONFLICT (account, area) DO UPDATE SET state = 'copying', started = ?3, revision = NULL, counted = NULL, error = NULL, tries = 0, switched = NULL").bind(account, area, now).run();
  return { x: (await crossingOf(db, account, area))!, again: !!had };
}

/** The longest one go can take: twenty seconds of files, and the last of them read three times. After that whoever had it is taken to have stopped. */
const HOLD = 5 * 60e3;
/** Does it if nobody else is doing this area for them at this moment. Null: somebody is. */
export async function alone<T>(env: Env, account: string, area: Area, now: number, go: () => Promise<T>): Promise<T | null> {
  const key = `carry:${area}:${account}`, mine = secret(12);
  if (!await env.DB.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET value = excluded.value, until = excluded.until WHERE until <= ?4 RETURNING key').bind(key, mine, now + HOLD, now).first()) return null;
  try { return await go(); } finally { await env.DB.prepare('DELETE FROM cache WHERE key = ?1 AND value = ?2').bind(key, mine).run().catch(() => { /* it runs out by itself */ }); }
}
/** How many seconds to leave it after so many tries: twice as long each time, to a ceiling. */
export const later = (tries: number, first: number, most: number) => Math.min(most, first * 2 ** Math.max(0, Math.min(tries, 30) - 1));

/** How long after each failure something whose bytes don't come as they should is tried again, in milliseconds: five tries, over a day. */
export const WAITS = [0, 5 * 60e3, 3600e3, 5 * 3600e3, 18 * 3600e3], TRIES = WAITS.length;

const HOUR = 3600;
/** The older one is only away, busy or changing: that passes by itself, so nobody waits longer than this for it, in seconds. */
export const AWAY = 600, isAway = (e: Refused) => ['source_down', 'busy', 'slow_down', 'changed_elsewhere'].includes(e.code);
/** The older InFlite was away, busy or signed out. That's written down, and it's for whoever asked to try again: after longer each time, to ten minutes, or to six hours for what needs them. */
export async function refused(db: D1Database, x: Crossing, area: Area, e: Refused, first = 60, most = 6 * HOUR): Promise<Refused> {
  const tries = x.tries += 1; await crossed(db, x.account, area, { tries, error: e.message }).run(); return new Refused(e.code, e.message, { ...e.extra, retry: Math.max(e.extra.retry ?? 0, later(tries, first, isAway(e) ? Math.min(most, AWAY) : most)) });
}

/** One thing couldn't be had, as goes after what it's called: “Lease.pdf” didn’t arrive whole. `then`: the rest wouldn't come now either. */
export class Off extends Error { say: string; then: Refused | null; constructor(say: string, then: Refused | null = null) { super(say); this.name = 'Off'; this.say = say; this.then = then; } }
export const SHORT = 'didn’t arrive whole';
/** Asks for the bytes of something there. A big one has a minute. */
export async function bytesOf(env: Env, actor: Actor, path: string, headers: Record<string, string> = {}): Promise<Response> {
  const r = await gen1Fetch(env, actor, 'account', `/api/account/${path}`, { headers: { accept: '*/*', ...headers } }, 60e3).catch((e: unknown) => { throw e instanceof Refused ? new Off('couldn’t be opened there', e) : e; }); if (r.status === 200) return r;
  r.body?.cancel().catch(() => {}); if (r.status === 401) throw new Refused('source_signed_out'); if (r.status === 429) throw new Refused('slow_down', undefined, { retry: 60 }); if (r.status === 409) throw new Refused('changed_elsewhere');
  throw new Off('couldn’t be opened there', r.status === 404 ? null : new Refused('source_down'));
}
/** Whether there's anyone to ask as, and anywhere to ask: trying again would change neither. */
export function askable(env: Env, a: Actor) { if (!env.GEN1) throw new Refused('cannot', 'The older InFlite isn’t connected here.'); if (!a.gen1) throw nobody(a); }
const nobody = (a: Actor) => new Refused('cannot', a.gen1gone ? 'The older InFlite account has gone, so there’s nothing there to bring.' : 'Sign in to the older InFlite first, so that InFlite can see what’s there.');
/** Reads it all, handing it on if there's somewhere for it to go, and says how much there was and its hash. No more than `most`: past that it isn't what was asked for. */
export async function hashed(body: ReadableStream<Uint8Array> | null, most: number, to?: (b: Uint8Array) => Promise<void>): Promise<{ size: number; sha: string }> {
  const sum = new (crypto as unknown as { DigestStream: typeof DigestStream }).DigestStream('SHA-256'), adds = sum.getWriter(), from = body?.getReader(); let size = 0; sum.digest.catch(() => {});
  try {
    for (;;) { const got = await from?.read(); if (!got || got.done) break; size += got.value.length; if (size > most) throw new Off(SHORT); await adds.write(got.value); await to?.(got.value); }
    await adds.close(); return { size, sha: b64u(await sum.digest) };
  } catch (e) { from?.cancel().catch(() => {}); adds.abort(e).catch(() => {}); throw e instanceof Off ? e : new Off(SHORT, null); }
}
