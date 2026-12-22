// What Astra holds about someone: handed over, or gone, with them or from a space they've left, and the bytes of a road nobody can reach any more tidied away.
import type { Env } from '../env.ts';
import type { Going } from '../fitness/leave.ts';

/** Every road of theirs in the store, whether or not a row names it: one can be put there and never written down. */
async function roadsOf(env: Env, account: string): Promise<R2Object[]> {
  const all: R2Object[] = []; for (let cursor: string | undefined; ;) { const l = await env.FILES.list({ prefix: `astra/${account}/`, cursor }); all.push(...l.objects); if (!l.truncated) return all; cursor = l.cursor; }
}
/** Everything of someone's. What they arranged goes too, with everyone's places in it (what was for a space has passed to someone else there by now). */
export async function astraGone(env: Env, me: string): Promise<Going> {
  const db = env.DB; return { keys: (await roadsOf(env, me)).map((o) => o.key), also: [db.prepare('DELETE FROM astra_events WHERE host = ?1').bind(me), ...['astra_captains', 'astra_entries', 'astra_asked', 'astra_times', 'astra_roads', 'astra_kept'].map((t) => db.prepare(`DELETE FROM ${t} WHERE account = ?1`).bind(me))] };
}
/** They've left a space: they're out of what's still to be ridden there, and what they arranged is run by whoever runs the space. A finish stands. */
export function astraLeft(db: D1Database, space: string, who: string, runs: string): D1PreparedStatement[] {
  const its = 'IN (SELECT id FROM astra_events WHERE space = ?1)';
  return [...[`astra_entries WHERE account = ?2 AND finish IS NULL AND event ${its}`, `astra_asked WHERE account = ?2 AND event ${its}`, `astra_captains WHERE account = ?2 AND series ${its}`].map((t) => db.prepare(`DELETE FROM ${t}`).bind(space, who)), db.prepare('UPDATE astra_events SET host = ?3 WHERE space = ?1 AND host = ?2').bind(space, who, runs)];
}
/** A space has closed, and what was arranged for it goes with everyone's places in it. */
export const astraShut = (db: D1Database, space: string): D1PreparedStatement => db.prepare('DELETE FROM astra_events WHERE space = ?1').bind(space);
export async function astraOut(all: <T>(sql: string) => Promise<T[]>) {
  const [kept, road, times, hosted, entries] = await Promise.all([all<{ what: string; body: string | null; at: number }>('SELECT what, body, at FROM astra_kept WHERE account = ?1'), all<{ size: number; at: number }>('SELECT size, at FROM astra_roads WHERE account = ?1 AND key IS NOT NULL'), all<{ trace: string }>('SELECT course, seconds, trace, scope, made FROM astra_times WHERE account = ?1'),
    all('SELECT id, space, title, kind, course, starts, series, round, made FROM astra_events WHERE host = ?1'), all('SELECT n.event, e.title, e.course, e.starts, n.team, n.joined, n.metres, n.finish, n.ruling FROM astra_entries n JOIN astra_events e ON e.id = n.event WHERE n.account = ?1')]);
  return { kept: kept.map((k) => ({ ...k, body: k.body === null ? null : JSON.parse(k.body) as unknown })), road: road[0] ?? null, times: times.map((t) => ({ ...t, trace: JSON.parse(t.trace) as unknown })), hosted, entries };
}
/** Roads that were put in the store and never named, or whose taking away failed: a day old, so that one arriving now is let be. */
export async function tidyAstra(env: Env, account: string, now: number): Promise<void> {
  const key = await env.DB.prepare('SELECT key FROM astra_roads WHERE account = ?1').bind(account).first<string | null>('key');
  const old = (await roadsOf(env, account)).filter((o) => o.key !== key && +o.uploaded < now - 864e5).map((o) => o.key); for (let i = 0; i < old.length; i += 1000) await env.FILES.delete(old.slice(i, i + 1000));
}
