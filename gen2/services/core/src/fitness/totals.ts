// What they've done lately, added up, and each activity's figures by themselves for a screen to add up its own way.
import type { AnswerOf, Sport } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { addDays, dayAt, weekday, zoneOr } from '../views/when.ts';
import { unbinned, unsaid } from './alone.ts';
import { daysOf } from './form.ts';

type Totals = AnswerOf<'fitness.totals'>; type Total = Totals['week']; type Figures = AnswerOf<'fitness.figures'>['activities'][number];
const MOST = 2000, SPANS = ['week', 'month', 'year'] as const;
/** The first day of each of the three that `today` is in. */
export const spansOf = (today: string) => ({ week: addDays(today, 1 - weekday(today)), month: `${today.slice(0, 7)}-01`, year: `${today.slice(0, 4)}-01-01` });
/** Days one after another, up to today. One with nothing in it yet doesn't break it. */
export function inRow(days: string[], today: string): number { const had = new Set(days); let d = had.has(today) ? today : addDays(today, -1), n = 0; for (; had.has(d); d = addDays(d, -1)) n++; return n; }

type Summed = { sport: Sport } & Record<`${(typeof SPANS)[number]}_${keyof Total}`, number | null>;
/** Whose totals they are: rides where there are any this year, or else what they've done most of in it. The week may have begun in the year before, and counts only while there's nothing in this one. */
export function whichOf<R extends { sport: Sport } & Pick<Summed, 'year_count' | 'year_minutes' | 'week_minutes'>>(all: R[]): R | null {
  const now = all.filter((r) => r.year_count), from = now.length ? now : all, long = (r: R) => (now.length ? r.year_minutes : r.week_minutes) ?? 0; return from.find((r) => r.sport === 'ride') ?? from.reduce<R | null>((a, b) => !a || long(b) > long(a) ? b : a, null);
}
export const totalViews: Pick<Handlers<'core', Env>, 'fitness.totals' | 'fitness.figures'> = {
  async 'fitness.totals'(c) {
    const today = dayAt(zoneOr(c.actor.zone), +c.now), from = spansOf(today), sums = SPANS.map((k, i) => { const its = (v: string) => `sum(CASE WHEN a.day >= ?${i + 3} THEN ${v} END)`; return `${its('1')} AS ${k}_count, ${its('a.seconds')} / 60.0 AS ${k}_minutes, ${its('a.metres')} AS ${k}_distance, ${its('a.climb')} AS ${k}_climb`; }).join(', ');
    // (the week may have begun in the year before)
    const [{ results }, days] = await Promise.all([c.env.DB.prepare(`SELECT a.sport, ${sums} FROM fit_activities a WHERE a.account = ?1 AND a.day >= min(?3, ?5) AND a.day <= ?2 AND ${unbinned('a.item')}${unsaid(c.actor, 'a.item')} GROUP BY a.sport`).bind(c.actor.account, today, from.week, from.month, from.year).all<Summed>(), daysOf(c)]);
    const its = whichOf(results);
    const of = (k: (typeof SPANS)[number]): Total => { const n = (v: keyof Total) => Math.round(its?.[`${k}_${v}`] ?? 0); return { count: n('count'), minutes: n('minutes'), distance: n('distance'), climb: n('climb') }; };
    return { on: today, sport: its?.sport ?? null, week: of('week'), month: of('month'), year: of('year'), row: inRow(days.map((d) => d.day), today) };
  },
  async 'fitness.figures'(c) {
    const { sport, from, to } = c.query, /* (one that can't be nought is unknown when it is. A ride with no climbing in it is a flat one) */ sum = (k: string) => `json_extract(a.sums, '$.${k}')`, whole = (k: 'distance' | 'work' | 'power' | 'heart' | 'cadence', n: number | null) => n && n > 0 ? { [k]: Math.round(n) } : {}; if (from >= to) return { activities: [] };
    const { results } = await c.env.DB.prepare(`SELECT a.item, a.day, i.title, a.seconds, a.load, a.metres, a.climb, ${sum('kj')} AS work, ${sum('np')} AS power, ${sum('iF')} AS share, ${sum('avgHr')} AS heart, ${sum('avgCad')} AS cadence FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.account = ?1 AND a.day >= ?2 AND a.day < ?3 AND (?4 IS NULL OR a.sport = ?4) AND i.deleted IS NULL${unsaid(c.actor, 'a.item')} ORDER BY a.day DESC, +a.start DESC, a.item DESC LIMIT ${MOST}`)
      .bind(c.actor.account, from, to, sport ?? null).all<{ item: string; day: string; title: string; seconds: number; load: number; metres: number | null; climb: number | null; work: number | null; power: number | null; share: number | null; heart: number | null; cadence: number | null }>();
    return { activities: results.reverse().map((r): Figures => ({ id: r.item, day: r.day, title: r.title, minutes: Math.round(r.seconds / 60), load: Math.round(r.load), ...whole('distance', r.metres), ...(r.climb === null ? {} : { climb: Math.round(r.climb) }), ...whole('work', r.work), ...whole('power', r.power), ...(r.share && r.share > 0 ? { share: Math.round(r.share * 1000) / 1000 } : {}), ...whole('heart', r.heart), ...whole('cadence', r.cadence) })) };
  },
};
