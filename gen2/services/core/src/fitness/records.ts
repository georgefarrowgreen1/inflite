// The bests, and a year of it.
import type { AnswerOf, YearReview } from '@inflite/contract';
import { bestsOf, dayOf, riderType, streak, toWall, wallOf, weekly, yearReview, type Sport } from '@inflite/fit';
import { iso, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { DAY, addDays, dayAt, startOf, zoneOr } from '../views/when.ts';
import { BRIEF, SAID, bestName, briefs, type Listing } from './activities.ts';
import { unbinned, unsaid } from './alone.ts';
import { topsOf } from './bests.ts';
import { daysOf, seriesOf, type Asking } from './form.ts';
import { numbersFor } from './work.ts';

type Records = AnswerOf<'fitness.records'>;
/** An activity as the sums know one, its `start` on the clock where they are. */
interface Done { id: string; name: string; start: number; sport: Sport; sum: { moving: number; dist?: number; ascent?: number; tss: number; curve?: Record<number, number> } }
/** What they did in some days, oldest first. */
async function during(c: Asking, from: string, to: string): Promise<Done[]> {
  const zone = zoneOr(c.actor.zone), { results } = await c.env.DB.prepare(`SELECT a.item, i.title, coalesce(i.starts, a.start) AS start, a.day, a.sport, a.seconds, a.metres, a.climb, a.load, json_extract(a.sums, '$.curve."1200"') AS best FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.account = ?1 AND a.day BETWEEN ?2 AND ?3 AND i.deleted IS NULL${unsaid(c.actor, 'a.item')} ORDER BY +a.start, a.item`).bind(c.actor.account, from, to).all<{ item: string; title: string; start: number; day: string; sport: Sport; seconds: number; metres: number | null; climb: number | null; load: number; best: number | null }>();
  // (its day is kept with it: someone who has moved since rode it on the day it was there)
  return results.map((r) => { const wall = toWall(r.start, zone); return { id: r.item, name: r.title, start: dayOf(wall) === r.day ? wall : wallOf(r.day) + 12 * 36e5, sport: r.sport, sum: { moving: r.seconds, dist: r.metres ?? undefined, ascent: r.climb ?? undefined, tss: r.load, ...(r.best && r.sport === 'ride' ? { curve: { 1200: r.best } } : {}) } }; });
}
/** 1.0's year in review, with its days as days and which activity each was. */
function yearOf(all: Done[], year: number, zone: string, series: Parameters<typeof yearReview>[2]): YearReview | null {
  const r = yearReview(all, year, series); if (!r) return null; const long = r.longest && all.find((a) => a.start === r.longest!.start && a.sum.moving === r.longest!.secs), of = (id: string) => { const a = all.find((x) => x.id === id); return a && dayOf(a.start); };
  return { year: r.year, count: r.count, rides: r.rides, dist: r.dist, secs: r.secs, ascent: r.ascent, tss: r.tss, days: r.days, months: r.months, longest: r.longest ? { ...(long ? { id: long.id } : {}), name: r.longest.name, start: iso(startOf(zone, dayOf(r.longest.start)) + r.longest.start % DAY), secs: r.longest.secs, dist: r.longest.dist } : null,
    bigWeek: r.bigWeek ? { from: dayOf(r.bigWeek.mon), secs: r.bigWeek.secs } : null, best20: r.best20 ? { value: r.best20.w, id: r.best20.id, ...(of(r.best20.id) ? { day: of(r.best20.id)! } : {}) } : null, peak: r.peak ? { value: r.peak.ctl, day: dayOf(r.peak.day) } : null };
}
export const recordViews: Pick<Handlers<'core', Env>, 'fitness.records' | 'fitness.year'> = {
  async 'fitness.records'(c) {
    const db = c.env.DB, me = c.actor.account, { sport, since } = c.query, zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), from = since === 'all' ? '' : since === 'year' ? `${today.slice(0, 4)}-01-01` : addDays(today, -89);
    const [rows, { results: lately }, top, days, nums] = await Promise.all([
      // (each one's best, and what it was before that)
      topsOf(c, sport, ['power', 'distance'], from, '9999', SAID),
      db.prepare(`SELECT b.item AS id, b.at, b.value, b.day FROM fit_bests b WHERE b.account = ?1 AND b.sport = ?2 AND b.kind = 'power' AND b.at IN (5, 60, 300) AND b.day >= ?3 AND ?2 = 'ride' AND ${unbinned('b.item')}${unsaid(c.actor, 'b.item')}`).bind(me, sport, addDays(today, -90)).all<{ id: string; at: number; value: number; day: string }>(),
      Promise.all(['a.metres', 'a.climb', 'a.load'].map(async (by) => (await briefs(db, c.actor, (await db.prepare(`SELECT ${BRIEF} FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.item = (SELECT a.item FROM fit_activities a WHERE a.account = ?1 AND a.sport = ?2 AND a.day >= ?3 AND ${unbinned('a.item')} AND ${by} > 0${unsaid(c.actor, 'a.item')} ORDER BY ${by} DESC, +a.start DESC, a.item LIMIT 1)`).bind(me, sport, from).all<Listing>()).results))[0] ?? null)), daysOf(c), numbersFor(c, me)]);
    const bests: Records['bests'] = rows.flatMap(({ before, ...r }) => { const name = bestName(r.kind, r.at); return name ? [{ ...r, name, ...(before === null || before === undefined ? {} : { before }) }] : []; });
    const wall = wallOf(today), acts = days.flatMap((d) => Array.from({ length: d.count }, () => ({ id: '', start: wallOf(d.day), sport, sum: {} }))), weeks = acts.length ? streak(weekly(acts, toWall(+c.now, zone), Math.min(2000, Math.ceil((wall - acts[0]!.start) / (7 * DAY)) + 2))).now : 0; let rider: Records['rider'] = null;
    if (lately.length) {
      const curves = lately.map((r) => ({ start: wallOf(r.day), sport: 'ride' as const, sum: { curve: { [r.at]: r.value } } }));
      const t = riderType(Object.fromEntries(Object.entries(bestsOf(curves, wall - 90 * DAY, wall + DAY)).map(([at, b]) => [at, { w: b!.raw }])), nums.on(today).ftp ?? await nums.seen(today)); if (t) rider = { name: t.name, says: t.said, scores: t.scores };
    }
    return { bests, longest: top[0]!, highest: top[1]!, hardest: top[2]!, years: [...new Set(days.map((d) => Number(d.day.slice(0, 4))))].sort((a, b) => b - a), weeks, rider };
  },
  async 'fitness.year'(c) {
    const { year } = c.params, zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), sofar = Number(today.slice(0, 4)) === year, end = `${year}-12-31`;
    const [days, all] = await Promise.all([daysOf(c), during(c, `${year - 1}-01-01`, end)]), series = seriesOf(days, today < end ? today : end), until = `${year - 1}${sofar ? today.slice(4) : '-12-31'}`, before = all.filter((a) => dayOf(a.start) <= until);
    return { year: yearOf(all, year, zone, series), sofar, lastYear: yearOf(before, year - 1, zone, series.filter((d) => dayOf(d.day) <= until)) };
  },
};
