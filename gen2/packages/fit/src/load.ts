// What an activity took out of them, on one scale for every sport: an hour as hard as they can hold is 100. (1.0's sums for it are in load.js.)
import { HR_ZONES, couldBe, tssOf, type Sum } from './gen1.js';
import type { Used } from './numbers.ts';

export type Sport = 'ride' | 'run' | 'swim' | 'walk' | 'row' | 'strength' | 'other';
/** What it was found from, best first. `given`: the service it came from said so. `time`: there was only its length, taken as an easy one. */
export type How = 'power' | 'heart' | 'pace' | 'given' | 'time';
/** What's known of it: a recording's figures, or the few a service's list has. `given` is a training stress worth having, so never Garmin's. */
export type Known = Partial<Pick<Sum, 'secs' | 'moving' | 'dist' | 'avgPwr' | 'np' | 'avgHr' | 'hrZones' | 'tss'>> & { kind?: Sum['kind']; given?: number };

const real = (v: number | null | undefined): number => v != null && Number.isFinite(v) && v > 0 ? v : 0;
/** The middle of each heart zone, as a share of threshold. The first and last have no middle, so where time in them is mostly spent. */
const MIDDLES = HR_ZONES.map((z, i, all) => i === 0 ? .74 : z.top === Infinity ? 1.03 : (all[i - 1]!.top + z.top) / 2);

/** The first that fits, by the numbers of its day. A whole number, and never less than 0. */
export function loadOf(known: Known, sport: Sport, numbers: Used): { load: number; how: How } {
  const secs = real(known.moving) || real(known.secs), hours = secs / 3600, at = (share: number, power = 2) => hours * share ** power * 100, said = (kind: Sum['kind']) => known.kind === kind ? real(known.tss) : 0;
  const { ftp, heart, run, swim } = { ftp: real(numbers.ftp), heart: real(numbers.heart), run: real(numbers.run), swim: real(numbers.swim) };
  // (a run's power is another scale from a bike's, and an FTP is a bike's)
  const watts = real(known.np) || real(known.avgPwr); if (watts && ftp && (sport === 'ride' || sport === 'row')) { const load = said('power') || at(watts / ftp); if (load) return { load: Math.round(load), how: 'power' }; }
  const beats = real(known.avgHr), zones = known.hrZones, heard = zones ? zones.reduce((n, x) => n + real(x), 0) : 0;
  if (heart && (said('hr') || (beats || heard) && (!zones || heard * 2 > secs))) { const load = said('hr') || (beats ? at(beats / heart) : hours * zones!.reduce((n, x, i) => n + real(x) * MIDDLES[i]! ** 2, 0) / heard * 100); if (load) return { load: Math.round(load), how: 'heart' }; }
  const speed = secs ? real(known.dist) / secs : 0, best = sport === 'run' && run ? 1000 / run : sport === 'swim' && swim ? 100 / swim : 0;
  // (the drag of water goes with the cube of how fast you swim)
  if (speed && best) return { load: Math.round(at(speed / best, sport === 'swim' ? 3 : 2)), how: 'pace' };
  if (real(known.given)) return { load: Math.round(known.given!), how: 'given' };
  return { load: tssOf({ moving: secs }, sport), how: 'time' };
}

/** What there is to judge a moving time by: seconds, seconds from start to finish, and metres. */
type Timed = Partial<Pick<Sum, 'moving' | 'secs' | 'dist'>>;
/** Whether a moving time can't be right, for a recording that far and that long. It can't when it makes the average faster than anyone goes from start to finish (`couldBe`: 90 km/h for a ride, and for anything that isn't named there; 28.8 for a run or a walk, 9 for a swim, 25.2 for a row), or when it's next to nothing: under a hundredth of ten minutes or more. One that's only unlikely can be. */
export function timeCant({ moving, secs, dist }: Timed, sport: string | null | undefined): boolean {
  if (moving == null || !Number.isFinite(moving)) return false;
  return real(dist) > 0 && !couldBe(real(dist) / Math.max(0, moving), sport, true) || real(secs) >= 600 && moving < real(secs) / 100;
}
/** Whether it can't have gone so far in the time from start to finish: a satellite jumped, or a clock or a wheel was wrong. Under ten minutes it may all have been at the most anyone goes. (What's none of the sports may be a train, or a flight) */
export function farCant({ secs, dist }: Timed, sport: Sport): boolean { const s = real(secs), mps = s ? real(dist) / s : 0; return sport === 'other' ? mps > 300 : !couldBe(mps, sport, s >= 600); }
/** Whether `ours` is to be used in place of the moving time 1.0 had for it: only where that one can't be right, and ours can. (1.0 has a stop wherever there's nothing read for over ten seconds, so a recording with a reading every half a minute hardly moved.) */
export const timeOurs = (older: Timed, sport: string | null | undefined, ours: number | null | undefined): boolean => ours != null && timeCant(older, sport) && !timeCant({ ...older, moving: ours }, sport);
