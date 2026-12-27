// A workout as Wahoo's plan.json, which its computers follow: a header, and each step with when it ends and what to hold. Its repeats are
// written out in full, so there's no doubt how many times each is done.
import type { Workout, WorkoutStep } from '@inflite/contract';
import { clip } from './text.ts';

/** What Wahoo's files call these. Only rides and runs can be followed. */
export const FAMILY = { ride: 0, run: 1 } as const;
export type Followed = keyof typeof FAMILY;
export const followed = (s: Workout['sport']): s is Followed => s === 'ride' || s === 'run';
const FEELS: Record<WorkoutStep['kind'], string> = { warmup: 'wu', work: 'active', steady: 'active', rest: 'recover', cooldown: 'cd', free: 'active' }, NAMES: Record<WorkoutStep['kind'], string> = { warmup: 'Warm up', work: 'Interval', steady: 'Steady', rest: 'Easy', cooldown: 'Cool down', free: 'As you like' };
const round = (n: number) => Math.round(n * 100) / 100;
export const stepsOf = (w: Pick<Workout, 'steps'>): WorkoutStep[] => w.steps.flatMap((s) => 'repeat' in s ? Array.from({ length: s.repeat }, () => s.steps).flat() : [s]);
/** Metres a second at threshold, for how long a step in metres takes, when nobody's told us. */
const PACE: Record<Followed, number> = { ride: 9, run: 3.5 };
export const minutesFor = (w: Workout & { sport: Followed }, run?: number): number => Math.max(1, Math.round(stepsOf(w).reduce((n, s) => n + (s.secs ?? (s.metres ? s.metres / ((w.sport === 'run' && run ? 1000 / run : PACE[w.sport]) * Math.max(.4, s.from || .7)) : 60)), 0) / 60));
export function planOf(w: Workout & { sport: Followed }, o: { ftp?: number; run?: number }): object {
  const share = w.sport === 'ride' ? 'ftp' : 'threshold_speed';
  return {
    header: { name: clip(w.name, 60) || 'Workout', version: '1.0.0', description: clip(w.about, 500), workout_type_family: FAMILY[w.sport], workout_type_location: 1, ...(w.sport === 'ride' && o.ftp ? { ftp: Math.round(o.ftp) } : {}), ...(w.sport === 'run' && o.run ? { threshold_speed: round(1000 / o.run) } : {}) },
    intervals: stepsOf(w).map((s) => {
      // (one held steady is given a little either side, or a computer says you're off it all the way through)
      const to = s.to ?? s.from, held = to === s.from, low = round(Math.min(s.from, to) - (held ? .02 : 0)), high = round(Math.max(s.from, to) + (held ? .03 : 0));
      const targets = [...(s.kind !== 'free' && high > .05 ? [{ type: share, low: Math.max(0, low), high }] : []), ...(s.cad ? [{ type: 'rpm', low: s.cad[0], high: s.cad[1] }] : [])];
      return { name: clip(s.name, 40) || NAMES[s.kind], ...(s.metres && !s.secs ? { exit_trigger_type: 'distance', exit_trigger_value: Math.round(s.metres) } : { exit_trigger_type: 'time', exit_trigger_value: Math.round(s.secs ?? 60) }), intensity_type: FEELS[s.kind], ...(targets.length ? { targets } : {}) };
    }),
  };
}
