// The year ahead: what fitness comes to week by week if it goes to plan, round the races, the time away and everything else that gets in the way.
// It isn't the plan (plan.ts makes that, a fortnight at a time). It's where the plan is going, so that somebody can see it, and see what moving a thing would do.
import { DAY } from './gen1.js';
import type { Phase } from './plan.ts';
import { dayOf, wallOf } from './wall.ts';

/** How much a race matters: the one it's all for, one on the way, or one for the fun of it. */
export type Matters = 'main' | 'some' | 'fun';
export type RaceKind = 'sportive' | 'race' | 'tt' | 'run' | 'tri' | 'other';
export interface SeasonRace { id: string; name: string; day: string; kind: RaceKind; matters?: Matters; /** how long it's likely to take */ minutes?: number }
/** A stretch that isn't like the rest. `to` is its last day; without one it isn't over, and `asks` is when they're next asked. `share`: how much of what they usually do they can do in it. */
export interface Break { id: string; kind: 'away' | 'busy' | 'ill' | 'hurt'; from: string; to?: string; asks?: string; share: number }
export interface SeasonAsk { today: string; /** as the day begins */ fitness: number; fatigue: number; /** minutes they have, Monday first */ days: readonly number[]; mode: 'build' | 'hold';
  races: readonly SeasonRace[]; breaks: readonly Break[]; /** the load of each day that's planned already */ planned?: { [day: string]: number }; /** and its minutes, where they're known: else they're worked out from its load */ lasts?: { [day: string]: number }; /** how many of today's are done */ did?: number; /** how the plan has its weeks, from each Monday */ phases?: { [monday: string]: Phase | null };
  /** how much of what's planned they do, of 1 */ kept?: number; /** what a week of theirs has come to lately, and an hour of it: some do more than the minutes they've said */ usual?: number; rate?: number; until: string }
export interface SeasonWeek { from: string; phase: Phase; /** how many weeks of building this is since the last easier one, 1 to 3 */ nth: number; load: number; minutes: number; /** as the week ends */ fitness: number; low: number; high: number; /** and how tired, by the same as `fitness` */ fatigue: number; breaks: string[] }
export interface SeasonRaceMade { id: string; days: number; /** on the morning of it */ fitness: number; low: number; high: number; form: number; /** days of doing less before it */ taper: number; state: 'week' | 'taper' | 'building' | 'far'; /** what would help most, if anything: more weeks than there are, or a longer day than they have */ wants: 'time' | 'longer' | null }
export interface SeasonMade { weeks: SeasonWeek[]; races: SeasonRaceMade[] }

const later = (day: string, n: number) => dayOf(wallOf(day) + n * DAY), between = (a: string, b: string) => Math.round((wallOf(b) - wallOf(a)) / DAY), weekday = (day: string) => (new Date(wallOf(day)).getUTCDay() + 6) % 7, monday = (day: string) => later(day, -weekday(day)), hold = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** What an hour of ordinary training comes to: mostly easy, with some that's hard. */
const HOUR = 55;
/** A week at one load moves fitness this much of the way to it. */
const SLOW = 1 - Math.exp(-1 / 42), FAST = 1 - Math.exp(-1 / 7), WEEKLY = 1 - (1 - SLOW) ** 7;
/** How far fitness can go up in a week: less, the fitter they are. The plan's own engine builds by the same. */
export const rampOf = (fitness: number): number => Math.max(1.5, 4.5 - fitness / 40);
/** Days of doing less before a race. The best measured are of eight days to a fortnight, and up to three weeks (Bosquet 2007, Wang 2023): longer for somebody with more to shed. A race on the way only gets a few, or it would cost more than it's worth. */
export const taperOf = (matters: Matters, fitness: number): number => matters === 'main' ? fitness >= 60 ? 14 : fitness >= 35 ? 11 : 8 : matters === 'some' ? 4 : 1;
/** How much of the usual there is so many days before one: 41 to 60% less in all is what works best, coming down as it goes. How often, and how hard, stay. */
const easeOf = (matters: Matters, away: number, long: number): number => matters === 'main' ? away > long / 2 ? .65 : .4 : matters === 'some' ? .6 : .5;
/** Doing less into a race, as stretches of the plan: for one the engines don't ease into themselves (a run, a triathlon, or one on the way). */
export const easingInto = (r: Pick<SeasonRace, 'id' | 'name' | 'day' | 'matters'>, fitness: number): (Break & { why: string })[] => {
  const m = r.matters ?? 'main', long = taperOf(m, fitness), half = Math.floor(long / 2), of = (from: number, to: number): Break & { why: string } => ({ id: `${r.id}-${from}`, kind: 'busy', from: later(r.day, -from), to: later(r.day, -to), share: easeOf(m, from, long), why: `Shorter, before ${r.name}` }); return m === 'fun' ? [] : half && m === 'main' ? [of(long, half + 1), of(half, 1)] : [of(long, 1)];
};
/** What one takes out of them, by how long it is and how hard that can be held. */
const TAKES: Record<RaceKind, [minutes: number, of: number]> = { sportive: [270, .7], race: [120, .86], tt: [60, .98], run: [75, .92], tri: [165, .8], other: [90, .75] };
export const raceLoad = (r: Pick<SeasonRace, 'kind' | 'minutes'>): number => { const [m, of] = TAKES[r.kind], mins = r.minutes ?? m; return Math.round(mins / 60 * (of - hold((mins - m) / 60 * .02, -.06, .1)) ** 2 * 100); };
/** Easy days after one. */
const afterOf = (matters: Matters, load: number): number => matters === 'main' ? hold(Math.round(load / 40), 3, 10) : matters === 'some' ? 3 : 1;
/** Nobody knows when an illness ends. Until it has: a few days more. An injury: a week. */
const GUESS = { away: 0, busy: 0, ill: 2, hurt: 6 };
export const lastOf = (b: Pick<Break, 'kind' | 'from' | 'to' | 'asks'>, today: string): string => b.to ?? (b.asks && b.asks >= today ? b.asks : later(today, GUESS[b.kind]) > b.from ? later(today, GUESS[b.kind]) : later(b.from, GUESS[b.kind]));
/** Days with nothing hard in them, once they're back from so many days of nothing. */
export const easyAfter = (missed: number): number => missed >= 14 ? 7 : missed >= 7 ? 4 : missed >= 4 ? 2 : 0;
/** After a stretch with next to nothing in it, how much of the usual to come back to, so many days after: from half, over as long again as it was, up to a fortnight. */
export const backOf = (missed: number, since: number): number => { const over = hold(missed, 0, 14); return missed < 4 || since >= over ? 1 : .5 + .5 * since / over; };

/** The weeks from this one to `until`. The same given makes the same. */
export function seasonOf(a: SeasonAsk): SeasonMade {
  const start = monday(a.today), minutes = a.days.reduce((n, m) => n + m, 0), races = [...a.races].filter((r) => r.day >= a.today).sort((x, y) => x.day < y.day ? -1 : x.day > y.day ? 1 : x.id < y.id ? -1 : 1), breaks = a.breaks.map((b) => ({ ...b, end: lastOf(b, a.today) })), kept = hold(a.kept ?? .9, .75, 1), rate = hold(a.rate ?? HOUR, 35, 80);
  const main = (r: SeasonRace) => (r.matters ?? 'main') === 'main', weeks: { from: string; phase: Phase; nth: number; done: number[]; tired: number; load: number; minutes: number; breaks: string[] }[] = [], mornings = new Map<string, { fit: number[]; form: number }>();
  // (three at once: as they usually do, a good deal less than that, and all of it)
  const by = [kept, kept - .2, 1], ctl = by.map(() => a.fitness), atl = by.map(() => a.fatigue); let since = 0, level = a.fitness;
  for (let w = start; w <= a.until; w = later(w, 7)) {
    const next = races.find((r) => main(r) && r.day >= w), away = next ? between(w, next.day) : Infinity, long = next ? taperOf('main', ctl[0]!) : 0, near = away < 7 ? 'race' : away < long + 3 ? 'taper' : null, off = Array.from({ length: 7 }, (_, i) => later(w, i)).filter((d) => breaks.some((b) => b.share < .5 && d >= b.from && d <= b.end)).length >= 4;
    const said = a.phases?.[w], rest = said === 'easier' || said == null && !near && since >= 3, phase: Phase = near ?? (rest ? 'easier' : said && said !== 'taper' && said !== 'race' ? said : !next || away > 84 ? 'base' : 'build'); since = phase === 'easier' || near || off ? 0 : since + 1;
    // what the week would come to with nothing in its way
    // (with nothing to build to, they stay as they are: a little more than that in three weeks of four, for the easier one and what's missed)
    const grows = a.mode === 'build' && !!next; if (grows) level = ctl[0]!; const usual = Math.max(minutes / 60 * rate, (a.usual ?? 0) / kept) / 7, day = Math.min(usual, grows ? ctl[0]! + rampOf(ctl[0]!) / WEEKLY : level / kept / .9), full = phase === 'easier' ? day * .6 : day, share = minutes ? a.days.map((m) => m / minutes * 7) : a.days.map(() => 1), week = { from: w, phase, nth: phase === 'easier' ? 0 : since, done: [] as number[], tired: 0, load: 0, minutes: 0, breaks: breaks.filter((b) => b.from <= later(w, 6) && b.end >= w).map((b) => b.id) };
    for (let i = 0; i < 7; i++) {
      const d = later(w, i); if (d < a.today) continue; mornings.set(d, { fit: [...ctl], form: ctl[0]! - atl[0]! });
      const race = races.find((r) => r.day === d), after = races.findLast((r) => r.day < d), before = races.find((r) => r.day > d), here = breaks.filter((b) => d >= b.from && d <= b.end), gone = breaks.filter((b) => b.share < .5 && b.end < d).sort((x, y) => x.end < y.end ? 1 : -1)[0]; let load = full * share[i]!;
      if (before) { const m = before.matters ?? 'main', n = between(d, before.day), t = taperOf(m, ctl[0]!); if (n <= t) load = day * share[i]! * easeOf(m, n, t); }
      if (after && between(after.day, d) <= afterOf(after.matters ?? 'main', raceLoad(after))) load = Math.min(load, day * share[i]! * .35);
      if (gone) load *= backOf(between(gone.from, gone.end) + 1, between(gone.end, d) - 1); for (const b of here) load *= b.share;
      const plan = here.length || race ? undefined : a.planned?.[d], today = race ? raceLoad(race) * (here.length ? Math.min(...here.map((b) => b.share)) : 1) : plan ?? load; week.load += today;
      const long = race ? race.minutes ?? TAKES[race.kind][0] : plan === undefined ? today / rate * 60 : a.lasts?.[d] ?? plan / rate * 60; week.minutes += d === a.today ? Math.max(long, a.did ?? 0) : long;
      by.forEach((k, j) => { const x = race ? today : today * k; ctl[j]! += (x - ctl[j]!) * SLOW; atl[j]! += (x - atl[j]!) * FAST; });
    }
    weeks.push({ ...week, done: [...ctl], tired: atl[0]! });
  }
  const span = (v: number[]) => ({ fitness: Math.round(v[0]!), low: Math.round(Math.min(...v)), high: Math.round(Math.max(...v)) }), longest = Math.max(0, ...a.days);
  return { weeks: weeks.map(({ done, tired, ...w }) => ({ ...w, fatigue: Math.round(tired), load: Math.round(w.load), minutes: Math.round(w.minutes / 5) * 5, ...span(done) })), races: races.flatMap((r) => {
    const m = mornings.get(r.day); if (!m) return []; const days = between(a.today, r.day), matters = r.matters ?? 'main', taper = taperOf(matters, m.fit[0]!), takes = r.minutes ?? TAKES[r.kind][0];
    return [{ id: r.id, days, ...span(m.fit), form: Math.round(m.form), taper, state: days < 7 ? 'week' as const : days <= taper ? 'taper' as const : days > 112 ? 'far' as const : 'building' as const, wants: matters !== 'main' ? null : r.kind !== 'tt' && takes >= 120 && longest < takes * .55 ? 'longer' as const : days < 42 && days > taper && raceLoad(r) > m.fit[0]! * 3.5 ? 'time' as const : null }];
  }) };
}
