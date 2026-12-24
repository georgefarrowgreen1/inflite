// The best at each length over some days, by going straight to it. Somebody with years of rides has thousands of bests, and only
// one for each length is ever wanted, so none of these reads them all: the index has them in order of length, day and how good.
import { NAMED } from './activities.ts';
import { unbinned, unsaid } from './alone.ts';
import type { Asking } from './form.ts';

/** Every kind and length there's a best of for this person (?1) and sport (?2), each found from the one before. `kinds`: which, as JSON, by where it's bound. */
const HAD = (kinds: number) => { const next = (kind: string, after = '') => `(SELECT min(b.at) FROM fit_bests b WHERE b.account = ?1 AND b.sport = ?2 AND b.kind = ${kind}${after})`; return `had (kind, at) AS (SELECT k.value, ${next('k.value')} FROM json_each(?${kinds}) k UNION ALL SELECT h.kind, ${next('h.kind', ' AND b.at > h.at')} FROM had h WHERE h.at IS NOT NULL)`; };
/** The best value of a length `h`, of those `also` leaves. */
const best = (c: Asking, h: string, also: string) => { const of = (which: string) => `(SELECT ${which}(b.value) FROM fit_bests b WHERE b.account = ?1 AND b.sport = ?2 AND b.kind = ${h}.kind AND b.at = ${h}.at${also} AND ${unbinned('b.item')}${unsaid(c.actor, 'b.item')})`; return `CASE ${h}.kind WHEN 'power' THEN ${of('max')} ELSE ${of('min')} END`; };
export type Kind = 'power' | 'distance';
export interface Top { kind: Kind; at: number; value: number; id: string; day: string }

/** The best of each length in some days, and which it was: of two as good, the first by id, or with `named` the first by day. `named` also leaves the lengths nobody has a word for, and says what each beat.
 *  (with no first day the best is most likely near the top, so it's looked for from there: `+` keeps the days' own index out of it) */
export async function topsOf(c: Asking, sport: string, kinds: Kind[], from: string, to: string, named?: string): Promise<(Top & { before?: number | null })[]> {
  const days = from ? ' AND b.day >= ?4 AND b.day < ?5' : ' AND +b.day >= ?4 AND +b.day < ?5';
  const { results } = await c.env.DB.prepare(`WITH RECURSIVE ${HAD(3)}, top AS MATERIALIZED (SELECT h.kind, h.at, ${best(c, 'h', days)} AS value FROM had h WHERE h.at IS NOT NULL${named ? ` AND ${NAMED('h', 6)}` : ''}),
    won AS MATERIALIZED (SELECT t.kind, t.at, t.value, b.item, b.day, min(${named ? 'b.day || b.item' : 'b.item'}) FROM top t CROSS JOIN fit_bests b INDEXED BY fit_bests_of WHERE b.account = ?1 AND b.sport = ?2 AND b.kind = t.kind AND b.at = t.at AND b.value = t.value AND b.day >= ?4 AND b.day < ?5 AND ${unbinned('b.item')}${unsaid(c.actor, 'b.item')} GROUP BY t.kind, t.at)
    SELECT w.item AS id, w.kind, w.at, w.value, w.day${named ? `, ${best(c, 'w', ' AND +b.day < w.day')} AS before` : ''} FROM won w ORDER BY w.kind DESC, w.at`).bind(c.actor.account, sport, JSON.stringify(kinds), from, to, ...(named ? [named] : [])).all<Top & { before?: number | null }>(); return results;
}
/** The best of each length somebody has a word for, since a day and before it. */
export async function eitherSide(c: Asking, sport: string, kind: Kind, since: string, named: string): Promise<{ at: number; now: number | null; was: number | null }[]> {
  return (await c.env.DB.prepare(`WITH RECURSIVE ${HAD(3)} SELECT h.at, ${best(c, 'h', ' AND b.day >= ?4')} AS now, ${best(c, 'h', ' AND +b.day < ?4')} AS was FROM had h WHERE h.at IS NOT NULL AND ${NAMED('h', 5)} ORDER BY h.at`).bind(c.actor.account, sport, JSON.stringify([kind]), since, named).all<{ at: number; now: number | null; was: number | null }>()).results;
}
