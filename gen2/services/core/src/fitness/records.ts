// The bests, and a year of it.
import type { AnswerOf, YearReview } from '@inflite/contract';
import { bestsOf, dayOf, loadSeries, riderType, streak, toWall, wallOf, weekly, yearReview, type Sport } from '@inflite/fit';
import { iso, type Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';
import { DAY, addDays, dayAt, startOf, zoneOr } from '../views/when.ts';
import { BRIEF, NAMED, SAID, bestName, briefs, outside, type Listing } from './activities.ts';
import { alone } from './same.ts';
import { numbersFor } from './work.ts';

type Records = AnswerOf<'fitness.records'>;
/** An activity as the sums know one, its `start` on the clock where they are. */
interface Done { id: string; name: string; start: number; sport: Sport; sum: { moving: number; dist?: number; ascent?: number; tss: number; curve?: Record<number, number> } }
/** Everything they've done, oldest first. */
async function everything(c: Pick<Ctx, 'env' | 'actor'>): Promise<Done[]> {
  const zone = zoneOr(c.actor.zone), { results } = await c.env.DB.prepare(`SELECT a.item, i.title, coalesce(i.starts, a.start) AS start, a.day, a.sport, a.seconds, a.metres, a.climb, a.load, json_extract(a.sums, '$.curve."1200"') AS best FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.account = ?1 AND i.deleted IS NULL${outside(c.actor) ? ` AND NOT ${alone('a.item')}` : ''} ORDER BY a.start`).bind(c.actor.account).all<{ item: string; title: string; start: number; day: string; sport: Sport; seconds: number; metres: number | null; climb: number | null; load: number; best: number | null }>();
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
    const db = c.env.DB, me = c.actor.account, { sport, since } = c.query, zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), from = since === 'all' ? '' : since === 'year' ? `${today.slice(0, 4)}-01-01` : addDays(today, -89), hide = outside(c.actor) ? ` AND NOT ${alone('b.item')}` : '';
    const best = "CASE b.kind WHEN 'power' THEN -b.value ELSE b.value END", of = `fit_bests b JOIN items i ON i.id = b.item WHERE b.account = ?1 AND b.sport = ?2 AND i.deleted IS NULL${hide}`;
    const [{ results: rows }, { results: lately }, top, acts, nums] = await Promise.all([
      // (each one's best, and what it was before that)
      db.prepare(`SELECT t.id, t.kind, t.at, t.value, t.day, (SELECT min(${best}) FROM ${of} AND b.kind = t.kind AND b.at = t.at AND b.day < t.day) AS before FROM (SELECT b.item AS id, b.kind, b.at, b.value, b.day, row_number() OVER (PARTITION BY b.kind, b.at ORDER BY ${best}, b.day, b.item) AS n FROM ${of} AND ${NAMED('b', 4)} AND b.day >= ?3) t WHERE t.n = 1 ORDER BY t.kind DESC, t.at`).bind(me, sport, from, SAID).all<{ id: string; kind: string; at: number; value: number; day: string; before: number | null }>(),
      db.prepare(`SELECT b.item AS id, b.at, b.value, b.day FROM ${of} AND b.kind = 'power' AND b.at IN (5, 60, 300) AND b.day >= ?3 AND ?2 = 'ride'`).bind(me, sport, addDays(today, -90)).all<{ id: string; at: number; value: number; day: string }>(),
      Promise.all(['a.metres', 'a.climb', 'a.load'].map(async (by) => (await briefs(db, me, (await db.prepare(`SELECT ${BRIEF} FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.account = ?1 AND a.sport = ?2 AND a.day >= ?3 AND i.deleted IS NULL AND ${by} > 0${hide.replace('b.item', 'a.item')} ORDER BY ${by} DESC, a.start DESC LIMIT 1`).bind(me, sport, from).all<Listing>()).results))[0] ?? null)), everything(c), numbersFor(c, me)]);
    const bests: Records['bests'] = rows.flatMap(({ before, ...r }) => { const name = bestName(r.kind, r.at); return name ? [{ ...r, name, ...(before === null ? {} : { before: Math.abs(before) }) }] : []; });
    const wall = wallOf(today), weeks = acts.length ? streak(weekly(acts, toWall(+c.now, zone), Math.min(2000, Math.ceil((wall - acts[0]!.start) / (7 * DAY)) + 2))).now : 0; let rider: Records['rider'] = null;
    if (lately.length) {
      const curves = lately.map((r) => ({ start: wallOf(r.day), sport: 'ride' as const, sum: { curve: { [r.at]: r.value } } }));
      const t = riderType(Object.fromEntries(Object.entries(bestsOf(curves, wall - 90 * DAY, wall + DAY)).map(([at, b]) => [at, { w: b!.raw }])), nums.on(today).ftp ?? await nums.seen(today)); if (t) rider = { name: t.name, says: t.said, scores: t.scores };
    }
    return { bests, longest: top[0]!, highest: top[1]!, hardest: top[2]!, years: [...new Set(acts.map((a) => Number(dayOf(a.start).slice(0, 4))))].sort((a, b) => b - a), weeks, rider };
  },
  async 'fitness.year'(c) {
    const { year } = c.params, zone = zoneOr(c.actor.zone), today = dayAt(zone, +c.now), sofar = Number(today.slice(0, 4)) === year, all = await everything(c), daily: Record<number, number> = {}; for (const a of all) { const d = wallOf(dayOf(a.start)); daily[d] = (daily[d] ?? 0) + a.sum.tss; }
    const last = Math.min(wallOf(today), Date.UTC(year, 11, 31)), series = all.length ? loadSeries(daily, wallOf(dayOf(all[0]!.start)), last) : [], until = `${year - 1}${sofar ? today.slice(4) : '-12-31'}`, before = all.filter((a) => dayOf(a.start) <= until);
    return { year: yearOf(all, year, zone, series), sofar, lastYear: yearOf(before, year - 1, zone, series.filter((d) => dayOf(d.day) <= until)) };
  },
};
