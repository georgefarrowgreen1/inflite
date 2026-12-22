// What an activity took out of them, on one scale for every sport: an hour as hard as they can hold is 100. (1.0's sums for it are in load.js.)
import type { Sum } from './gen1.js';
import type { Used } from './numbers.ts';

export type Sport = 'ride' | 'run' | 'swim' | 'walk' | 'row' | 'strength' | 'other';
/** What it was found from, best first. `given`: the service it came from said so. `time`: there was only its length, taken as an easy one. */
export type How = 'power' | 'heart' | 'pace' | 'given' | 'time';
/** What's known of it: a recording's figures, or the few a service's list has. `given` is a training stress worth having, so never Garmin's. */
export type Known = Partial<Pick<Sum, 'secs' | 'moving' | 'dist' | 'avgPwr' | 'np' | 'avgHr' | 'hrZones' | 'tss'>> & { kind?: Sum['kind']; given?: number };

/** The first that fits, by the numbers of its day. A whole number, and never less than 0. */
export function loadOf(_known: Known, _sport: Sport, _numbers: Used): { load: number; how: How } { throw new Error('not yet'); }
