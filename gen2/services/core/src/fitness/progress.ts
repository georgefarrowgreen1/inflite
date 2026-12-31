// How it's going, over months and years: fitness day by day, each week, the best they can do for every length, and what it says.
import type { AnswerOf, NumberEntry, Sport } from '@inflite/contract';
import { dayOf, forecast, formFor, loadSignals, modelEfficiency, modelIntensity, powerModel, runSpike, wallOf, weekSeen, type Act, type Load, type Sum } from '@inflite/fit';
import type { Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { addDays, dayAt, daysFrom, weekday, zoneOr } from '../views/when.ts';
import { cap, dayName } from '../views/say.ts';
import { SAID, bestName } from './activities.ts';
import { unbinned, unsaid } from './alone.ts';
import { eitherSide, topsOf } from './bests.ts';
import { daysOf, formOf, numbersSaid, seriesOf, type Asking, type DayDone } from './form.ts';
import { sessionsOf } from './sessions.ts';

type Progress = AnswerOf<'fitness.progress'>; type Say = Progress['says'][number];
/** Three years, and a little over so that none is cut short. */
const LONGEST = 1100, /** as far on as it looks, and never past the last day that has anything planned: after that it would fall for want of a plan, which nobody has said */ AHEAD = 28, WEEKS4 = 28, ENOUGH = 56, /** how far back their rides must go before anything's said of eight weeks ago, ms: a line drawn through them would reach back past the first */ REACH = 49 * 864e5, MOST = 4, tenth = (n: number) => Math.round(n * 10) / 10, dayLoad = (l: Load) => ({ day: dayOf(l.day), load: Math.round(l.tss), fitness: tenth(l.ctl), fatigue: tenth(l.atl), form: tenth(l.tsb) });
interface Done { item: string; day: string; seconds: number; metres: number | null; climb: number | null; load: number; sport: Sport; zones: string | null; hr: string | null; np: number | null; beats: number | null; share: number | null; drift: number | null; moving: number | null }

/** The best for each length in some days: the most watts, or the least time over a distance. */
async function curveOf(c: Asking, sport: Sport, by: 'power' | 'distance', from: string, to: string): Promise<Progress['curve']> {
  return (await topsOf(c, sport, [by], from, to)).map(({ at, value, id, day }) => ({ at, value, id, day }));
}
/** Bests of the last four weeks that beat all there were before them. A first one of its length beats nothing. */
async function beaten(c: Asking, sport: Sport, by: 'power' | 'distance', since: string): Promise<{ at: number; now: number; was: number }[]> {
  const results = await eitherSide(c, sport, by, since, SAID);
  return results.filter((r): r is { at: number; now: number; was: number } => r.now !== null && r.was !== null && (by === 'power' ? Math.round(r.now) > Math.round(r.was) : Math.round(r.now) < Math.round(r.was))).sort((a, b) => Math.abs(b.now / b.was - 1) - Math.abs(a.now / a.was - 1));
}
const clock = (s: number) => { const n = Math.round(s), h = Math.floor(n / 3600), m = Math.floor(n % 3600 / 60), two = (x: number) => String(x).padStart(2, '0'); return h ? `${h}:${two(m)}:${two(n % 60)}` : `${m}:${two(n % 60)}`; };
/** What it all comes to today, in a sentence or two each, the one that matters most first. */
function saysOf(o: { series: Load[]; days: DayDone[]; today: string; what: string; news: { at: number; now: number; was: number }[]; by: 'power' | 'distance'; change: number | null; split: string | null; spike: { over: number; day: number } | null }): Say[] {
  const out: Say[] = [], s = loadSignals(o.series), form = formOf(o.days, o.today, o.series), was = o.series.at(-1 - WEEKS4)?.ctl;
  // (said first: it's the one thing of all this that's been seen to come before runners are hurt)
  if (o.spike) out.push({ tone: 'warn', title: 'One run was a big step up', body: `${cap(dayName(dayOf(o.spike.day), o.today))}’s was ${Math.round(o.spike.over * 100)}% further than any in the thirty days before it. Runners are hurt more often after a jump like that, so keep the next few shorter.` });
  if (s && form && was !== undefined) {
    const up = Math.round(s.ctl) - Math.round(was), week = weekSeen(o.series), more = up > 0 && !!week && week.times > 1.5, tired = formFor(s.tsb, s.ctl) < -30;
    if (more) out.push({ tone: 'warn', title: 'A much bigger week than usual', body: `About ${Math.round(week.times * 10) / 10} times what your weeks have come to lately. Easy days and sleep now are what make it count.` }); else if (tired) out.push({ tone: 'warn', title: 'You’re very tired', body: 'You’ve built up a lot of fatigue. Go easy until you feel fresh again.' });
    out.push(up >= 2 ? { tone: 'good', title: 'You’re getting fitter', body: `Up ${up} in four weeks${more || tired ? '.' : ', at a pace you can keep.'}` } : up <= -4 ? { tone: 'info', title: 'Your fitness is slipping', body: `Down ${-up} in four weeks. Two or three ${o.what} a week would hold it.` } : { tone: 'info', title: 'You’re holding steady', body: `Your fitness is ${form.fitness}, much as it was four weeks ago.` });
    if (s.tsb > 15 && s.ctl > 30) out.push({ tone: 'good', title: 'You’re fresh', body: 'It’s a good time for a race, or a really hard session.' }); if (s.monotony > 2 && s.ctl > 20 && !more) out.push({ tone: 'warn', title: 'Every day has been much the same', body: 'Hard days harder, and easy ones easier, would do more for you.' });
  }
  const top = o.news[0], name = top && bestName(o.by, top.at); if (name) out.push({ tone: 'good', title: `A new best: ${name.toLowerCase()}`, body: `${o.by === 'power' ? `${Math.round(top!.now)} W, up from ${Math.round(top!.was)}` : `${clock(top!.now)}, down from ${clock(top!.was)}`}${o.news.length > 1 ? `, and ${o.news.length - 1} more in the last four weeks` : ''}.` });
  if (o.change !== null && o.change >= .02) out.push({ tone: 'good', title: 'You’re riding more efficiently', body: `${Math.round(o.change * 100)}% more power for the same heart rate than eight weeks ago.` }); else if (o.change !== null && o.change <= -.03) out.push({ tone: 'info', title: 'Your heart is working harder', body: `${Math.round(-o.change * 100)}% less power for the same heart rate than eight weeks ago. Heat, tiredness or a break can do that.` });
  if (o.split === 'Threshold') out.push({ tone: 'info', title: 'A lot of it is moderately hard', body: 'Most of what makes people fitter is easy. A few more easy hours, and the hard ones as they are, would do more for you.' }); else if (o.split === 'Polarised' || o.split === 'Pyramidal') out.push({ tone: 'good', title: 'You have a good mix', body: 'It’s mostly easy, with some that’s hard.' });
  return out.slice(0, MOST);
}
/** Each week, Monday first, with the empty ones too. */
function weeksOf(all: Done[], from: string, last: string): Progress['weeks'] {
  const monday = (d: string) => addDays(d, 1 - weekday(d)), by = new Map<string, Progress['weeks'][number]>(); for (let d = monday(from); d <= last; d = addDays(d, 7)) by.set(d, { from: d, minutes: 0, distance: 0, climb: 0, load: 0, count: 0 });
  const plus = (a: number[] | undefined, json: string | null, n: number) => { const z = json ? JSON.parse(json) as number[] : null; return z?.length === n ? z.map((v, i) => (a?.[i] ?? 0) + (v || 0)) : a; };
  for (const a of all) { const w = by.get(monday(a.day)); if (!w) continue; w.minutes += a.seconds / 60; w.distance += a.metres ?? 0; w.climb += a.climb ?? 0; w.load += a.load; w.count++; const power = plus(w.power, a.zones, 7), heart = plus(w.heart, a.hr, 5); if (power) w.power = power; if (heart) w.heart = heart; }
  return [...by.values()].map((w) => ({ ...w, minutes: Math.round(w.minutes), distance: Math.round(w.distance), climb: Math.round(w.climb), load: Math.round(w.load), ...(w.power ? { power: w.power.map(Math.round) } : {}), ...(w.heart ? { heart: w.heart.map(Math.round) } : {}) }));
}
const WHAT: Record<Sport | 'all', string> = { all: 'sessions', ride: 'rides', run: 'runs', swim: 'swims', walk: 'walks', row: 'rows', strength: 'sessions', other: 'sessions' };

export const progressViews: Pick<Handlers<'core', Env>, 'fitness.progress'> = {
  async 'fitness.progress'(c) {
    const db = c.env.DB, me = c.actor.account, { sport, to } = c.query, today = dayAt(zoneOr(c.actor.zone), +c.now), from = c.query.from < addDays(to, -LONGEST) ? addDays(to, -LONGEST) : c.query.from, only = sport === 'all' ? null : sport, best: Sport = only ?? 'ride', by = best === 'run' || best === 'swim' ? 'distance' : 'power', live = from <= today && to > today;
    if (from >= to) return { days: [], ahead: [], weeks: [], curve: [], before: [], model: null, efficiency: [], numbers: await numbersSaid(c), says: [] };
    const numbers: NumberEntry[] = await numbersSaid(c), long = daysFrom(from, to), [days, { results: all }, curve, before, sessions, news] = await Promise.all([
      daysOf(c, only ?? undefined), db.prepare(`SELECT a.item, a.day, a.seconds, a.metres, a.climb, a.load, a.sport, json_extract(a.sums, '$.zones') AS zones, json_extract(a.sums, '$.hrZones') AS hr, json_extract(a.sums, '$.np') AS np, json_extract(a.sums, '$.avgHr') AS beats, json_extract(a.sums, '$.iF') AS share, json_extract(a.sums, '$.drift') AS drift, json_extract(a.sums, '$.moving') AS moving FROM fit_activities a WHERE a.account = ?1 AND a.day >= ?2 AND a.day < ?3 AND (?4 IS NULL OR a.sport = ?4) AND ${unbinned('a.item')}${unsaid(c.actor, 'a.item')} ORDER BY +a.start, a.sport, a.item`).bind(me, from, to, only).all<Done>(),
      curveOf(c, best, by, from, to), curveOf(c, best, by, addDays(from, -long), from), live ? sessionsOf(c, today, addDays(today, AHEAD + 1)) : [], live ? beaten(c, best, by, addDays(today, 1 - WEEKS4)) : []]);
    const last = to > today ? today : addDays(to, -1), series = seriesOf(days, today), first = days[0]?.day, start = first && first > from ? first : from, acts: Act[] = all.map((a) => ({ id: a.item, start: wallOf(a.day), sport: a.sport, sum: { moving: a.moving ?? a.seconds, ...(a.metres ? { dist: a.metres } : {}), ...(a.np ? { np: a.np } : {}), ...(a.beats ? { avgHr: a.beats } : {}), ...(a.share ? { iF: a.share } : {}), ...(a.drift === null ? {} : { drift: a.drift }), zones: a.zones ? JSON.parse(a.zones) as number[] : null, hrZones: a.hr ? JSON.parse(a.hr) as number[] : null } satisfies Partial<Sum> }));
    const engine = modelEfficiency(acts, wallOf(last), long), modelOf = (c: Progress['curve']) => by === 'power' ? powerModel(Object.fromEntries(c.map((p) => [p.at, p.value]))) : null, model = modelOf(curve), was = modelOf(before);
    // what's still to be done, if it all is: today's too, unless it has been
    const planned: Record<number, number> = {}; let ends = today; for (const s of sessions) if (s.state === 'planned' && (!only || s.sport === only)) { planned[wallOf(s.day)] = (planned[wallOf(s.day)] ?? 0) + s.is.load; if (s.day > ends) ends = s.day; } const still = planned[wallOf(today)] ?? 0, begun = still ? seriesOf([...days.filter((d) => d.day < today), { day: today, load: still + (days.find((d) => d.day === today)?.load ?? 0) }], today) : series;
    return {
      days: first ? series.filter((d) => d.day >= wallOf(start) && d.day <= wallOf(last)).map(dayLoad) : [], ahead: live && ends > today ? forecast(begun.length ? begun : seriesOf([{ day: today, load: 0 }], today), planned, daysFrom(today, ends)).map(dayLoad) : [], weeks: first && all.length ? weeksOf(all, start, last) : [], curve, before,
      model: model ? { critical: model.cp, reserve: model.wPrime, peak: model.pmax, ...(model.tte ? { held: { watts: model.mftp, seconds: model.tte } } : {}) } : null, ...(was ? { was: { critical: was.cp, reserve: was.wPrime } } : {}), efficiency: engine.pts.map((p) => ({ day: dayOf(p.day), value: Math.round(p.ef * 100) / 100 })), numbers,
      says: live ? saysOf({ series, days, today, what: WHAT[sport], news, by, change: long >= ENOUGH && engine.pts.length > 4 && wallOf(last) - engine.pts[0]!.day >= REACH ? engine.change ?? null : null, split: all.length > 5 ? modelIntensity(acts)?.model ?? null : null, spike: daysFrom(from, today) >= 37 ? runSpike(acts, wallOf(today), {}) : null }) : [],
    };
  },
};
