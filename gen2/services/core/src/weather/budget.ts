// What InFlite may ask Open-Meteo in a day, which is one allowance for everyone here together. It's in three purses, so
// that nobody without an account can spend what someone's own forecast needs. It's counted as they count it, by size: each
// request says its cost where it's made (forecast.ts and more.ts), and only one that really goes out is counted.
import type { Actor } from '@inflite/contract';
import { DAY, HOUR } from '../views/when.ts';

/** `out`: anyone signed out. `in`: someone signed in, for somewhere that isn't theirs. `held`: anyone's home and saved places, and what InFlite does by itself.
 *  `rain`: a look for rain on its way, which has what `held` has, but is the first to stop. */
type Kind = 'out' | 'in' | 'held' | 'rain';
/** With whose it is after it, what it takes counts towards their own share as well. */
export type Purse = Kind | `${'in' | 'held'}:${string}`;
export const kindOf = (p: Purse) => p.split(':', 1)[0] as Kind;
/** Their day is 10,000. This is all of it, and theirs is the UTC day. */
export const MOST = { out: 1500, in: 6500, held: 2000 } as const;
/** One account's share of a day: a hundred new places or so. Past that there's still some for their home and what they've saved, so that nobody uses up what's everybody's. */
export const EACH = { in: 1000, held: 2000 } as const;
/** What stops sooner than the rest: what's beside a forecast for anyone signed out, the archive, and what looks for rain leave in `held`. */
export const BESIDE = 1200, ARCHIVE = 4000, RAIN_LEAVES = 500;
/** How much of what's for people here may be spent renewing forecasts before anyone asks (`renewAhead`). */
export const AHEAD = 4000;
/** They've said it's too much, so our count was wrong or somebody else has spent some of it. */
const ENOUGH = 'asked:enough';
/** Which one a question comes from. `theirs`: it's about their home, or a place they've saved. */
export const purseFor = (who: Actor | null, theirs = false): Purse => !who ? 'out' : `${theirs || who.via === 'rule' || who.via === 'system' ? 'held' : 'in'}:${who.account}`;

/** Adds `n` to a day's count, if that's still within `most`: what it comes to, or null. It's one statement, so two at once can't both have the last of it. */
export async function count(db: D1Database, key: string, n: number, most: number, until: number, mind = 0): Promise<number | null> {
  const v = await db.prepare(`INSERT INTO cache (key, value, until) SELECT ?1, CAST(?2 AS INTEGER), ?4 WHERE ?2 <= ?3 AND NOT EXISTS (SELECT 1 FROM cache WHERE key = '${ENOUGH}' AND until > ?5 AND ?5 > 0)
    ON CONFLICT (key) DO UPDATE SET value = CAST(value AS INTEGER) + CAST(?2 AS INTEGER) WHERE CAST(value AS INTEGER) + ?2 <= ?3 RETURNING value`).bind(key, n, most, until, mind).first<string>('value');
  return v === null ? null : Number(v);
}
/** Takes `cost` from it, if there's that much left today, and says whether there was. `most`: it can wait, so it stops once this much has gone. */
export async function take(db: D1Database, purse: Purse, cost: number, { most = Infinity, now = Date.now() } = {}): Promise<boolean> {
  const day = new Date(now).toISOString().slice(0, 10), kind = kindOf(purse), who = purse.slice(kind.length + 1), held = kind === 'held' || kind === 'rain', from = async (p: keyof typeof MOST, top: number) => {
    const n = await count(db, `asked:${day}:${p}`, cost, Math.min(top, most), Date.parse(day) + 2 * DAY, held ? 0 : now); if (n === null) return false; const much = MOST[p] * .7;
    if (n >= much && n - cost < much) console.log(JSON.stringify({ service: 'core', where: 'weather allowance', purse: p, spent: n, of: MOST[p] })); return true;
  };
  if (who && cost && await count(db, `asked-by:${day}:${who}`, cost, EACH[kind === 'held' ? 'held' : 'in'], Date.parse(day) + 2 * DAY) === null) return false;
  // (what's held back is for when the other's empty)
  return kind === 'held' || kind === 'rain' ? await from('in', MOST.in) || await from('held', MOST.held - (kind === 'rain' ? RAIN_LEAVES : 0)) : from(kind, MOST[kind]);
}
/** Turned away for asking too much: for an hour only what's held back goes on. */
export async function turnedAway(db: D1Database, now = Date.now()): Promise<void> {
  await db.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET until = ?3').bind(ENOUGH, '1', now + HOUR).run();
  console.log(JSON.stringify({ service: 'core', where: 'weather allowance', turned: 'away' }));
}
