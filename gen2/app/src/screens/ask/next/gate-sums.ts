// The gate's own sums: how long, how hard and what it's called, all of it from a session's steps and never from its name (@inflite/fit has the arithmetic). Pure.
import type { Sport, Workout, WorkoutStep } from '@inflite/contract';
import { measured } from '@inflite/fit';
import type { Used } from '../../../parts/fit/workout.ts';
import { kindFor } from '../mind/coach-session.ts';
import type { HowYouAre, Sized, Weighed } from './how-types.ts';

/** What somebody who isn't well may do, and no more than: minutes, load, and the hardest of it as a share of what they can hold for an hour (a run or a swim's is of a pace, and so is higher for the same ease). */
export const EASY = { minutes: 60, load: 60, ride: .68, other: .78 };
const flat = (steps: Workout['steps']): WorkoutStep[] => steps.flatMap((s) => 'repeat' in s ? s.steps : [s]);
/** How big it is, by its steps alone: whatever kind it says it is counts for nothing. Undefined: it can't be measured, as there's nothing in it, or something in it that's as they like. */
export function sizeOf(w: Pick<Workout, 'sport' | 'steps'> | undefined, n: Used): Sized | undefined {
  const all = w ? flat(w.steps) : []; if (!w || !all.length || w.sport === 'strength' || w.sport === 'other' || all.some((s) => s.kind === 'free' || !s.secs && !s.metres || !Number.isFinite(s.from))) return undefined;
  const { minutes, load, hard } = measured({ sport: w.sport, kind: '', steps: w.steps } as never, n), top = Math.max(...all.flatMap((s) => [s.from, s.to ?? 0])); return [minutes, load, top].every(Number.isFinite) && minutes > 0 ? { minutes, load, hard, top } : undefined;
}
/** Easy enough for somebody who isn't well. What can't be measured isn't. */
export const isGentle = (is: Sized | undefined, sport: Sport | undefined): boolean => !!is && !!sport && sport !== 'strength' && sport !== 'other' && !is.hard && is.minutes <= EASY.minutes && is.load <= EASY.load && is.top <= (sport === 'ride' ? EASY.ride : EASY.other);
/** Whether nothing at all of that sport is to be done, by Fitness's own rules for the same thing: a fever, or a knee that won't be run on. */
export const stopsFor = (is: HowYouAre | null, sport: Sport | undefined): boolean => !!is?.worse && (!is.sports?.length || !sport || is.sports.includes(sport));

/** All that there is of how they are, the first of it first. */
export const allIn = (w: Pick<Weighed, 'is' | 'also'>): HowYouAre[] => [...(w.is ? [w.is] : []), ...(w.also ?? [])];
/** Whether any of it is of that sport: what only Fitness has been told is of the sports it names, and of no others. */
export const holds = (w: Pick<Weighed, 'is' | 'also'>, sport: Sport | undefined): boolean => { const all = allIn(w); return !all.length || all.some((x) => !(x.by === 'fitness' && x.sports?.length && sport && !x.sports.includes(sport))); };
/** Whether any of it stops that sport altogether: a cold that leads says nothing of the knee beside it. */
export const stops = (w: Pick<Weighed, 'is' | 'also'>, sport: Sport | undefined): boolean => allIn(w).some((x) => stopsFor(x, sport));

const SHARE: { [S in Sport]?: number } = { ride: .55, run: .7, swim: .7, row: .6, walk: .5 };
/** An hour at most of that sport, so easy that they could chat all the way: ten minutes in, the middle, five out. Null: there's no easy one of it, so it waits. */
export function easyOne(sport: Sport, minutes: number): Workout | null {
  const share = SHARE[sport]; if (!share) return null; const all = Math.max(10, Math.min(EASY.minutes, Math.round((Number.isFinite(minutes) ? minutes : EASY.minutes) / 5) * 5)), into = all >= 40 ? 10 : all >= 20 ? 5 : 0, out = all >= 20 ? 5 : 0, less = Math.round((share - .1) * 100) / 100;
  const w: Workout = { id: `easy-${sport}-${all}`, sport, kind: 'Recovery', name: '', about: 'So easy you could chat all the way.', steps: [...(into ? [{ kind: 'warmup' as const, secs: into * 60, from: less, to: share }] : []), { kind: 'steady', secs: (all - into - out) * 60, from: share }, ...(out ? [{ kind: 'cooldown' as const, secs: out * 60, from: share, to: less }] : [])] }; return { ...w, name: nameFrom(w) };
}
const CALLED: { [S in Sport]?: string } = { ride: 'An easy spin', run: 'An easy run', swim: 'An easy swim', row: 'An easy row', walk: 'An easy walk' };
const long = (s: Pick<WorkoutStep, 'secs' | 'metres'>): string => s.secs ? s.secs < 60 || s.secs % 60 && s.secs < 120 ? `${s.secs} s` : `${Math.round(s.secs / 60)} min` : `${s.metres} m`;
/** What a session's called, from what's in it: “Threshold, 4 × 8 min”, “Endurance, 90 min”, “An easy spin”. */
export function nameFrom(w: Pick<Workout, 'sport' | 'steps'> & { name?: string }): string {
  const all = w.steps.reduce((n, s) => n + ('repeat' in s ? s.repeat * s.steps.reduce((k, x) => k + (x.secs ?? 0), 0) : s.secs ?? 0), 0), is = sizeOf(w, {}), minutes = `${is?.minutes ?? Math.max(1, Math.round(all / 60))} min`; if (w.sport === 'strength') return `Strength, ${minutes}`; if (isGentle(is, w.sport)) return CALLED[w.sport] ?? 'An easy one'; const kind = kindFor(w.steps);
  // (its main part's whatever hard thing is done most of, all told)
  const by = new Map<string, { n: number; secs: number }>(); for (const s of w.steps) for (const x of 'repeat' in s ? s.steps : [s]) if (x.kind === 'work') { const k = long(x), had = by.get(k) ?? { n: 0, secs: 0 }, n = 'repeat' in s ? s.repeat : 1; by.set(k, { n: had.n + n, secs: had.secs + n * (x.secs ?? (x.metres ?? 0) / 4) }); }
  const main = [...by].sort((a, b) => b[1].secs - a[1].secs)[0]; return main ? `${kind}, ${main[1].n > 1 ? `${main[1].n} × ` : ''}${main[0]}` : `${kind}, ${minutes}`;
}
