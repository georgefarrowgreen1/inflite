// What was asked, step by step, beside what was ridden, with the time stopped left out. The first generation lines the steps up by the time since the start, so that one coffee puts every step after it in the wrong place.
import { perSecond, reviewWorkout, flatten, type Recording, type Samples, type Workout, type WorkoutReview } from './gen1.js';

/** A stop this near the end of a step, with a rest to come, is the rest: nobody stops on the second. */
const NEAR = 15;
/** `moving`: each step begins where the riding had got to, and a stop is no part of any but a rest. */
export type RiddenReview = Omit<WorkoutReview, 'alignment'> & { alignment: WorkoutReview['alignment'] | 'moving' };

/** Steps with a length in metres are found by how far they'd gone, and a swim's rests are stops, so those are as the first generation has them. */
export function reviewRidden(workout: Workout | null | undefined, recording: Recording | null | undefined, numbers: { ftp?: number; thresholdSpeed?: number } = {}): RiddenReview {
  const plain = reviewWorkout(workout, recording, numbers); if (plain.reason || plain.alignment !== 'elapsed' || !workout || !recording || workout.sport === 'swim') return plain;
  const cuts = cutsOf(workout, recording); if (!cuts.length) return plain;
  // (where the clock is, when they'd been riding for that long: at a stop, before it for what ends there and after it for what begins)
  const clock = (at: number, begins: boolean) => { let t = at; for (const [from, to] of cuts) if (begins ? t >= from : t > from) t += to - from; else break; return t; };
  const r = reviewWorkout(workout, { ...recording, s: without(recording.s, cuts) }, numbers);
  return { ...r, alignment: 'moving', intervals: r.intervals.map((i) => ({ ...i, start: i.start === null ? null : clock(i.start, true), end: i.end === null ? null : clock(i.end, false) })) };
}

type Cut = [from: number, to: number];
/** The time to leave out: every stop, but for as much of one as was a rest that had been asked for. */
function cutsOf(workout: Workout, recording: Recording): Cut[] {
  const { moving } = perSecond(recording), steps = flatten(workout), ends: number[] = [], cuts: Cut[] = [], t = recording.s.t, last = new Set<number>(); let sum = 0, gone = 0, k = 0; for (const s of steps) ends.push(sum += s.secs ?? 0);
  // (a device that pauses itself writes nothing more, and its last reading was a second of riding like any other)
  for (let i = 1; i < t.length; i++) if (t[i]! - t[i - 1]! > 10) last.add(Math.ceil(t[i - 1]!));
  for (let i = 0; i < moving.length;) {
    if (moving[i] || i && moving[i - 1] && last.has(i)) { i++; continue; } let to = i + 1; while (to < moving.length && !moving[to]) to++;
    const at = i - gone; while (k < ends.length && ends[k]! <= at) k++; const left = k < ends.length ? ends[k]! - at : 0, rest = (n: number) => steps[n]?.kind === 'rest';
    const asked = rest(k) ? left : left <= NEAR && rest(k + 1) ? ends[k + 1]! - at : 0, from = i + Math.min(to - i, Math.max(0, asked)); if (to > from) { cuts.push([from, to]); gone += to - from; } i = to;
  }
  return cuts;
}
/** The same readings with that time gone, and what's after it moved up. */
function without(s: Samples, cuts: Cut[]): Samples {
  const keep: number[] = [], t: number[] = []; let c = 0, gone = 0;
  for (let i = 0; i < s.t.length; i++) {
    const at = s.t[i]!; while (c < cuts.length && at >= cuts[c]![1]) { gone += cuts[c]![1] - cuts[c]![0]; c++; }
    // (the last reading before the end stays, where the riding stopped: it says when that was)
    const inside = c < cuts.length && at >= cuts[c]![0], now = inside ? cuts[c]![0] - gone : at - gone; if (inside && i < s.t.length - 1 || t.length && now <= t.at(-1)!) continue; keep.push(i); t.push(now);
  }
  return { ...Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Array.isArray(v) || ArrayBuffer.isView(v) ? keep.map((i) => (v as ArrayLike<number | null>)[i]!) : v])), t } as Samples;
}
