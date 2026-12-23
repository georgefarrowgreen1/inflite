// What the rest go by: the numbers they've given, and fitness, fatigue and form, which are 1.0's sum over every day since the
// first activity, from one question to the database. There's no table of it, so it can't fall behind what was done.
import { Refused, type Form, type NumberEntry, type Sport } from '@inflite/contract';
import { loadSeries, wallOf, type Load } from '@inflite/fit';
import { broke, type Ctx } from '../env.ts';
import { addDays } from '../views/when.ts';
import { unsaid } from './alone.ts';
import { replan } from './plan.ts';

/** What a question about someone's own training needs of a call. */
export type Asking = Pick<Ctx, 'env' | 'actor' | 'now'>;
/** `guessed`: how many had only their time to go by. */
export interface DayDone { day: string; load: number; count: number; guessed: number }
const WEEKS = 42, FEW = 6;
/** Every day anything was done on, oldest first. */
export async function daysOf(c: Asking, sport?: Sport): Promise<DayDone[]> {
  return (await c.env.DB.prepare(`SELECT a.day, sum(a.load) AS load, count(*) AS count, sum(a.how = 'time') AS guessed FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.account = ?1 AND i.deleted IS NULL AND (?2 IS NULL OR a.sport = ?2)${unsaid(c.actor, 'a.item')} GROUP BY a.day ORDER BY a.day`).bind(c.actor.account, sport ?? null).all<DayDone>()).results;
}
/** Each day from the first to `on`, rest days too. Form is what the day began with, before what was done on it. */
export const seriesOf = (days: Pick<DayDone, 'day' | 'load'>[], on: string): Load[] => days.length && days[0]!.day <= on ? loadSeries(Object.fromEntries(days.map((d) => [wallOf(d.day), d.load])), wallOf(days[0]!.day), wallOf(on)) : [];
/** How they are on a day. Null with fewer than six activities in the six weeks up to it: that's too few to say. */
export function formOf(days: DayDone[], on: string, series = seriesOf(days, on)): Form | null {
  const since = addDays(on, 1 - WEEKS), lately = days.filter((d) => d.day >= since && d.day <= on), sum = (k: 'count' | 'guessed') => lately.reduce((n, d) => n + d[k], 0), of = sum('count'), guessed = sum('guessed'), now = series.at(-1); if (of < FEW || !now) return null;
  return { fitness: Math.round(now.ctl), fatigue: Math.round(now.atl), form: Math.round(now.tsb), on, before: Math.round(series.at(-29)?.ctl ?? 0), said: of - guessed, of, guessed };
}

/** Every number they've given, or that was seen, newest first. */
export async function numbersSaid(c: Asking): Promise<NumberEntry[]> { return (await c.env.DB.prepare('SELECT what, day, value, how FROM fit_numbers WHERE account = ?1 ORDER BY day DESC, what').bind(c.actor.account).all<NumberEntry>()).results; }

/** Something it goes by has changed. For the same batch as whatever that was. */
export const planDue = (db: D1Database, me: string, now: number) => db.prepare('UPDATE fit_people SET plan_due = ?2 WHERE account = ?1 AND plan_due IS NULL').bind(me, now);
/** The plan made again after a change of theirs, and what that did to it. What they changed is kept whatever becomes of this: `plan_due` stands, and the night's plan does it. */
export async function again(c: Ctx, today: string): Promise<string | null> { try { return (await replan(c, today)).changed; } catch (e) { if (!(e instanceof Refused)) broke('replan', e); return null; } }
