// What the rest go by: the numbers they've given, and fitness, fatigue and form, summed over every day since the
// first activity (which begins at what their first weeks came to, and not at nought), from one question to the database. There's no table of it, so it can't fall behind what was done.
import type { Form, NumberEntry, Sport } from '@inflite/contract';
import { seriesSeen, wallOf, type Load } from '@inflite/fit';
import type { Ctx } from '../env.ts';
import { addDays } from '../views/when.ts';
import { unbinned, unsaid } from './alone.ts';

/** What a question about someone's own training needs of a call. */
export type Asking = Pick<Ctx, 'env' | 'actor' | 'now'> & Partial<Pick<Ctx, 'later'>>;
/** `guessed`: how many had only their time to go by. */
export interface DayDone { day: string; load: number; count: number; guessed: number }
const WEEKS = 42, FEW = 6;
/** Every day anything was done on, oldest first. */
export async function daysOf(c: Asking, sport?: Sport): Promise<DayDone[]> {
  return (await c.env.DB.prepare(`SELECT a.day, sum(a.load) AS load, count(*) AS count, sum(a.how = 'time') AS guessed FROM fit_activities a WHERE a.account = ?1 AND ${unbinned('a.item')} AND (?2 IS NULL OR a.sport = ?2)${unsaid(c.actor, 'a.item')} GROUP BY a.day ORDER BY a.day`).bind(c.actor.account, sport ?? null).all<DayDone>()).results;
}
/** Each day from the first to `on`, rest days too. Form is what the day began with, before what was done on it. */
export const seriesOf = (days: Pick<DayDone, 'day' | 'load'>[], on: string): Load[] => days.length && days[0]!.day <= on ? seriesSeen(Object.fromEntries(days.map((d) => [wallOf(d.day), d.load])), wallOf(days[0]!.day), wallOf(on)) : [];
/** How they are on a day. Null with fewer than six activities in the six weeks up to it: that's too few to say. */
export function formOf(days: DayDone[], on: string, series = seriesOf(days, on)): Form | null {
  const since = addDays(on, 1 - WEEKS), lately = days.filter((d) => d.day >= since && d.day <= on), sum = (k: 'count' | 'guessed') => lately.reduce((n, d) => n + d[k], 0), of = sum('count'), guessed = sum('guessed'), now = series.at(-1); if (of < FEW || !now) return null;
  return { fitness: Math.round(now.ctl), fatigue: Math.round(now.atl), form: Math.round(now.tsb), on, before: Math.round(series.at(-29)?.ctl ?? 0), said: of - guessed, of, guessed };
}

/** Every number they've given, or that was seen, newest first. */
export async function numbersSaid(c: Asking): Promise<NumberEntry[]> { return (await c.env.DB.prepare('SELECT what, day, value, how FROM fit_numbers WHERE account = ?1 ORDER BY day DESC, what').bind(c.actor.account).all<NumberEntry>()).results; }

/** Something it goes by has changed. For the same batch as whatever that was. */
export const planDue = (db: D1Database, me: string, now: number) => db.prepare('UPDATE fit_people SET plan_due = ?2 WHERE account = ?1 AND plan_due IS NULL').bind(me, now);
/** After a change of theirs. `plan_due` stands if it can't be done now, and the night's plan does it. */
export { replanned as again } from './plan.ts';
