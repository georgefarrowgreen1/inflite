// The race as it was planned beside the ride of it, from 1.0's pacing/comparison.js.
import type { LonLat, Recording } from '../gen1.js';
import type { Segment } from './model.js';
export interface RaceSplit { endM: number; targetWatts: number; plannedSpeed: number; planned: number; /** seconds since the start; null where the place was lost */ actual: number | null; delta: number | null; /** km/h */ speed: number | null; watts: number | null }
/** Throws an Error in words when the ride isn't of that course, start to finish. `recorded` is null unless there's power for all of it. */
export function compareRace(planned: { coords: LonLat[]; segments: Pick<Segment, 'startM' | 'endM' | 'targetWatts' | 'speedKph' | 'elapsedS'>[] }, ride: Recording & { start: number }): { splits: RaceSplit[]; recorded: { endM: number; watts: number; secs: number }[] | null; activityStart: number; raceStart: number; /** seconds */ actual: number; distanceM: number };
