// How much of it's hard: what a session asks, and what was done, by one sum, so that a session done as it was asked comes out as it was asked. What's asked is a target
// and what's done is counted second by second, and a sweet spot is asked at .90, the very edge of zone 4: ridden just right, half its seconds fall under. Minutes, and not
// rounded, so that they can be added up first.
import { flatten, type Workout } from './gen1.js';
import type { Used } from './numbers.ts';
import { timed } from './timed.ts';

/** Where hard begins, as a share of threshold: a ride's zone 4, and a little higher for a pace, as an easy run is asked at .78 of it already. A ride's target under `NEAR` has its seconds
 *  on both sides of the line. (`HAIR`: the middle of .85 and .95 is .9, whatever a computer makes of it) */
const LINE = .9, PACED = .95, NEAR = .95, HAIR = 1e-9, paced = (sport: string) => sport === 'run' || sport === 'swim';
/** Whether what's asked at that share of threshold is hard. A ramp goes by its middle. */
export const isHard = (sport: string, share: number): boolean => share >= (paced(sport) ? PACED : LINE) - HAIR;
/** `near`: those of the hard that are asked so near a ride's line that they're hard to keep over it. `plain`: strength and free riding, which don't say how hard. The other three add up to all of it. */
export interface HardAsked { easy: number; hard: number; near: number; plain: number }
/** The minutes a session asks for. One that's so far takes as long as it would take them. */
export function askedIn(w: Pick<Workout, 'sport' | 'steps'>, n: Used): HardAsked {
  const sum: HardAsked = { easy: 0, hard: 0, near: 0, plain: 0 };
  for (const s of flatten(timed(w, n))) {
    const minutes = s.secs / 60, share = (s.from + s.to) / 2; if (w.sport === 'strength' || s.kind === 'free') { sum.plain += minutes; continue; }
    if (!isHard(w.sport, share)) { sum.easy += minutes; continue; } sum.hard += minutes; if (w.sport === 'ride' && share < NEAR - HAIR) sum.near += minutes;
  }
  return sum;
}
/** The minutes of an activity that say how hard they were (`known`), and those of them that were hard, from the seconds it had in each zone: a ride's by power, and by heart where it
 *  has none, as every other sport's are. Null: nothing says, and it isn't guessed. By itself it's zone 4 and up. For a session, `asked`, what's in the zone just below counts too, as far
 *  as was asked of it near the line and never past all that was asked: by heart that's all its hard minutes, as a heart takes a while to get there. */
export function hardIn(sport: string, sums: { zones?: readonly number[] | null | undefined; hrZones?: readonly number[] | null | undefined }, asked?: HardAsked): { hard: number; known: number } | null {
  if (sport === 'strength') return null; const some = (z: readonly number[] | null | undefined, long: number) => z?.length === long && z.some((x) => x > 0) ? z.map((x) => x / 60) : null, watts = sport === 'ride' ? some(sums.zones, 7) : null, z = watts ?? some(sums.hrZones, 5); if (!z) return null;
  const known = z.reduce((n, x) => n + x, 0), over = z.slice(3).reduce((n, x) => n + x, 0), under = z[2]!; if (!asked) return { hard: over, known };
  return { hard: Math.max(over, Math.min(over + Math.min(under, watts ? asked.near : asked.hard), asked.hard)), known };
}
