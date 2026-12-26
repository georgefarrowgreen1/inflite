// The older Fitness's part of the stand-in, in types.
import type { Area, State } from './index.mjs';
import type { Made } from './rides.mjs';
export const answers: Area['answers'], seed: Area['seed'], later: Area['later'], holds: NonNullable<Area['holds']>, ways: Record<string, string>;
/** What a ride's row is there. */
export interface Act { id: string; start: number; sport: string; indoor: boolean; name: string; device: string; file: string; type: 'fit' | 'gpx' | 'tcx'; size: number; sum: Record<string, unknown>; gz: boolean }
type Who = 'maya' | 'tom' | 'ada' | (string & {});
/** For a test that fills it itself: one ride, everything but the rides, and the outings. */
export function add(state: State, who: Who, ride: Made & { id: string }, numbers?: { ftp?: number; lthr?: number; runPace?: number; css?: number }): Promise<Act>;
export function alter(state: State, who: Who, id: string, change: Partial<Act>): Act | undefined; export function remove(state: State, who: Who, id: string): void; export function settle(state: State, who: Who): void; export function outings(state: State): void;
/** One that Garmin (`g123`) or Strava (`s123`) has given it, and that nobody has opened its page to read yet. */
export function wait(state: State, who: Who, ride: Made & { id: string }): void;
export function zipped(name: string, file: Uint8Array): Uint8Array<ArrayBuffer>;
