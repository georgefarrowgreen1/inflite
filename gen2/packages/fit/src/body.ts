// How someone is and what they can take: the sums that were brought up to date for 3.50, beside 1.0's own (which stay as they were, for whatever was worked out with them).
// Each says what it's from. Where the evidence is thin the sum does less, not more: nothing here says who will be hurt or ill.
import { nightOf, readinessOf, type Act, type By, type Feel, type Load, type Night, type NightRead, type Ready, type Workout } from './gen1.js';
import type { Used } from './numbers.ts';
import { speedOf, timed } from './timed.ts';

const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length, spread = (xs: readonly number[], m = mean(xs)) => Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
/** Midnight, some days on, by this clock: the hours in between may be 23 or 25. */
const on = (day: number, n: number) => { const d = new Date(day); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n).getTime(); };

/* ---- the night ---- */
export interface NightSeen extends NightRead { /** one reading is out of its usual and nothing else agrees with it: worth showing, and not worth changing a day for */ odd: 'hrv' | 'rest' | null; /** how much faster than usual it beat as they slept, where that's what says it's up and their resting heart rate doesn't */ over: number | null }
/** How many of the last seven nights it takes to say how the week has been, and how many before them to know what's usual. */
const WEEK = 4, USUAL = 14, LONG = 60, /** beats a minute that somebody's nights differ by for no reason at all */ NOISE = 4;
/** A night against what's usual for them. Heart rate variability is read by its logarithm, as it's skewed, and a week of it against the sixty days before (half a spread is the least that means something: Plews, Buchheit). A single night's says little by itself, and nor does a single raised resting heart rate: it takes two things that agree. */
export function nightSeen(well: By<Night> | null | undefined, day: number): NightSeen | null {
  const n = nightOf(well, day); if (!n) return null;
  const logs = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => well?.[on(day, from + i)]?.hrv).filter((v): v is number => v != null && v > 0).map(Math.log);
  // (without its worst night too: one that's far out would carry a week by itself)
  const week = logs(-6, 1), rest = [...week].sort((a, b) => a - b).slice(1), base = logs(-6 - LONG, -6), known = base.length >= USUAL, m = known ? mean(base) : 0, sd = known ? Math.max(.05, spread(base, m)) : 0, w = week.length ? mean(week) : 0;
  // (a resting heart rate for today isn't known until later in it, and how fast it beat overnight is by the morning)
  const its = well![day]!.asleep, nights = Array.from({ length: LONG }, (_, i) => well?.[on(day, -i - 1)]?.asleep).filter((v): v is number => v != null && v > 0), more = its && nights.length >= USUAL ? its - mean(nights) : 0, fast = more > Math.max(NOISE, 1.5 * spread(nights)), up = n.rhrUp || fast, over = fast && !n.rhrUp ? Math.round(more) : null;
  const trendLow = known && week.length >= WEEK && w < m - .5 * sd && mean(rest) < m - .25 * sd && week.filter((v) => v < m).length > week.length / 2, under = n.hrv != null && n.hrv > 0 && (well![day]!.hrv_lo ? n.hrvLow : n.hrvLow && known && Math.log(n.hrv) < m - Math.max(.1, sd)), signs = [under, up, n.short || n.debt, trendLow].filter(Boolean).length, alone = signs === 1;
  const odd = alone && under ? 'hrv' : alone && up ? 'rest' : null;
  return { ...n, trendLow, hrvLow: under, rhrUp: up, over, ...(odd ? { hrvLow: false, rhrUp: false, over: null, said: null } : {}), green: (n.green || n.hrvLow && !under && !up && !n.short && !n.debt && ((n.sleep ?? 0) >= 7 * 3600 || (n.score ?? 0) >= 75)) && !trendLow && !odd && !up, odd };
}
/** The nights as 1.0's engines are to have them. They take one odd reading for a bad night, and one bad night for a bad week: so one that's alone isn't there, and one that isn't is only as low as the bottom of what's usual. */
export function calmed(well: By<Night>, day: number): By<Night> {
  const n = nightSeen(well, day), its = well[day], old = nightOf(well, day); if (!n || !its || !old) return well; const over = n.odd === 'rest' ? { rhr: null } : old.hrvLow && !n.hrvLow ? { hrv: null, hrv_lo: null, hrv_hi: null } : old.trendLow && !n.trendLow && n.hrvLow && old.lo ? { hrv: old.lo * .99, hrv_lo: old.lo, hrv_hi: old.hi } : null; return over ? { ...well, [day]: { ...its, ...over } } : well;
}

/* ---- how ready they are ---- */
/** Form as it is for them: 20 below is a hard week to somebody with a fitness of 80, and far too much to somebody with 25. The same as it was at 50. */
export const formFor = (tsb: number, ctl: number | null | undefined): number => ctl == null ? tsb : tsb * 50 / Math.max(25, ctl);
/** Out of 100. How they say they feel counts for most, as it follows training better than anything that's measured (Saw, Main and Gastin, 2016). */
export const readyOf = (tsb: number, ctl: number | null | undefined, feel?: Feel | null, night?: NightRead | null): Ready => readinessOf(formFor(tsb, ctl), feel, night);

/* ---- fitness, from the first day there is ---- */
const SLOW = 1 - Math.exp(-1 / 42), FAST = 1 - Math.exp(-1 / 7);
/** Fitness, fatigue and form over every day from the first to the last. What came before the first isn't known, and it isn't nothing: beginning at nought makes a month of steady training look like a great leap, and everybody look exhausted. So it begins at what their first four weeks came to. */
export function seriesSeen(daily: By<number>, from: number, to: number): Load[] {
  // (forty years of days at the most: one ride that says it was in 1200 would be a row for every day since)
  from = Math.max(from, on(to, -14_600)); const days: number[] = []; for (let d = from; d <= to; d = on(d, 1)) days.push(d);
  const first = days.slice(0, 28), had = first.length >= 14 ? first.reduce((n, d) => n + (daily[d] ?? 0), 0) / first.length : 0; let ctl = had, atl = had; const out: Load[] = [];
  for (const day of days) { const tss = daily[day] ?? 0, tsb = ctl - atl; ctl += (tss - ctl) * SLOW; atl += (tss - atl) * FAST; out.push({ day, tss, ctl, atl, tsb }); } return out;
}

/* ---- load, from how it felt ---- */
/** How hard out of ten, as a share of the most they could hold for an hour. (Foster's session effort follows training as well as heart rate does; this puts it on the scale the rest are on.) */
const FELT = [.4, .5, .6, .68, .75, .81, .87, .93, .98, 1.03, 1.08];
/** `scale`: how theirs has compared, where they've said so of ones that were measured. */
export const feltLoad = (minutes: number, effort: number, scale = 1): number => Math.max(0, Math.round(minutes / 60 * FELT[Math.max(0, Math.min(10, Math.round(effort)))]! ** 2 * 100 * scale));
/** Some call everything a four. From at least five they've both measured and said, the middle of how the two compare, and never by much. */
export function feltScale(pairs: readonly { minutes: number; effort: number; load: number }[]): number {
  const by = pairs.map((p) => p.load / (feltLoad(p.minutes, p.effort) || NaN)).filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b); return by.length < 5 ? 1 : Math.max(.7, Math.min(1.4, by[by.length >> 1]!));
}

/* ---- too much, too soon ---- */
/** How far a run goes, metres: as it was measured, or as far as an easy one of its length goes. */
const metresOf = (a: Act, n: Used) => a.sum?.dist || (a.sum?.moving ?? a.sum?.secs ?? 0) * speedOf('run', n) * .8;
export const runMetres = (w: Pick<Workout, 'steps'> & { sport: string }, n: Used): number => { const speed = speedOf('run', n), one = (s: { secs?: number | null; from: number; to?: number | null }) => (s.secs ?? 0) * speed * (s.from + (s.to ?? s.from)) / 2; return timed(w, n).steps.reduce((m, s) => m + ('repeat' in s ? s.repeat * s.steps.reduce((k, x) => k + one(x), 0) : one(s)), 0); };
/** Their longest run of the thirty days before a day, metres. Nought with none. */
export const longestRun = (acts: readonly Act[], day: number, n: Used): number => acts.reduce((m, a) => a.sport === 'run' && a.start < day && a.start >= on(day, -30) ? Math.max(m, metresOf(a, n)) : m, 0);
/** The furthest a run should go: a tenth on from the longest of the last thirty days. Of 5,200 runners followed for eighteen months, those whose one run went past that were hurt more often, and neither how a week compared with the last nor with the last few said so (Frandsen and others, 2025). */
export const SPIKE = 1.1;
/** A run of the last week that went well past that, and by how much. */
export function runSpike(acts: readonly Act[], today: number, n: Used): { over: number; day: number } | null {
  let out: { over: number; day: number } | null = null; for (const a of acts) { if (a.sport !== 'run' || a.start < on(today, -6) || a.start >= on(today, 1)) continue; const d = new Date(a.start), day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), before = longestRun(acts, day, n), over = before ? metresOf(a, n) / before - 1 : 0; if (over > SPIKE - 1 + 1e-9 && over > (out?.over ?? 0)) out = { over, day }; } return out;
}
/** This last week beside the four before it: how many times over, and what those came to. Null where there's too little to say what's usual. It's a way of saying "more than you're used to", and isn't a measure of risk. */
export function weekSeen(series: readonly Pick<Load, 'tss'>[]): { times: number; now: number; usual: number } | null {
  if (series.length < 28) return null; const sum = (xs: readonly Pick<Load, 'tss'>[]) => xs.reduce((n, d) => n + d.tss, 0), before = series.slice(-35, -7), now = sum(series.slice(-7)), usual = sum(before) / before.length * 7; return usual < 50 ? null : { times: now / usual, now, usual };
}
