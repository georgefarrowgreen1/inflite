// What an activity took out of them, on one scale for every sport: an hour as hard as they can hold is 100. (1.0's sums for it are in load.js.)
import { HR_ZONES, tssOf, type Sum } from './gen1.js';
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
