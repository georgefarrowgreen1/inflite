// How long a step takes that's so far, and not so long: one answer, for the screen, the plan, the recorder and a file alike.
import type { Workout } from './gen1.js';
import type { Used } from './numbers.ts';

/** Metres a second at threshold. What's usual, for someone who hasn't said; and for a ride, which has no pace of its own, a good speed on the flat. */
export const speedOf = (sport: string, n: Used): number => sport === 'run' ? 1000 / (n.run || 260) : sport === 'swim' ? 100 / (n.swim || 108) : 9;
/** The middle of what a step asks for, and never less than a walk: one that asks for nothing would never end. */
const SLOWEST = .4, secsOf = (s: { secs?: number | null; metres?: number | null; from: number; to?: number | null }, speed: number) => s.secs ?? (s.metres ?? 0) / (speed * Math.max(SLOWEST, (s.from + (s.to ?? s.from)) / 2));
/** The same workout with a time on every step. */
export function timed<T extends Pick<Workout, 'steps'> & { sport: string }>(w: T, n: Used): T & Pick<Workout, 'steps'> { const speed = speedOf(w.sport, n), one = <S extends { secs?: number | null; metres?: number | null; from: number; to?: number | null }>(s: S) => ({ ...s, secs: secsOf(s, speed) }); return { ...w, steps: w.steps.map((s) => 'repeat' in s ? { ...s, steps: s.steps.map(one) } : one(s)) }; }
