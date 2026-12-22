// A recording worked out, whole: everything kept of an activity but the file itself. Core's one way to 1.0's sums, and the same in a test.
import type { Sum } from './gen1.js';
import type { How, Sport } from './load.ts';
import type { Used } from './numbers.ts';
import { soundFit, soundText } from './sound.ts';
import type { Streams } from './streams.ts';

/** Which version of the sums these are. One more, and core works every activity out again from its streams, a few at a time. */
export const FIGURES = 1;
/** A recording, unpacked. A GPX or TCX is given as its text, so that whoever read it can have let the bytes go. */
export type RideFile = { name?: string } & ({ kind: 'fit'; bytes: Uint8Array } | { kind: 'gpx' | 'tcx'; text: string } | { kind: 'streams'; streams: Streams });
/** 1.0's `sum`, name for name, without what isn't known: `kind` isn't there when there was only its time to go by. */
export type Sums = { [K in keyof Omit<Sum, 'kind' | 'curve'>]?: NonNullable<Sum[K]> } & { kind?: 'power' | 'hr' | 'pace'; /** best watts, by seconds */ curve?: { [secs: string]: number }; /** best seconds, by metres */ fast?: { [metres: string]: number }; /** its outline, x and y in turn, in a box of 100 */ route?: number[]; by?: Used };
export interface Lap { /** seconds from the start */ at: number; secs: number; metres?: number; avgPwr?: number; np?: number; avgHr?: number; avgCad?: number; ascent?: number; kind?: string }
/** `power`: watts, by seconds. `distance`: seconds, by metres. */
export interface BestAt { kind: 'power' | 'distance'; at: number; value: number }
export interface Worked { /** ms */ start: number; sport: Sport; /** the file didn't say its sport, and nor did anyone */ guessed: boolean; indoor: boolean; /** what the file calls it; null when that's only something a machine made up */ name: string | null; device: string | null;
  seconds: number; metres: number | null; climb: number | null; load: number; how: How; sums: Sums; laps: Lap[]; /** where it went, as an encoded polyline to five places */ line: string | null; /** its outline as an SVG path in a box of 100 */ shape: string | null; bests: BestAt[]; streams: Streams;
  /** how many samples were left out, after a jump of more than a day */ cut?: number }

/** One for each activity in it: a triathlon's file has several. `sport` when it's known already, and `numbers` those in force when it began. Throws an Error in words for the person when it can't be read. */
export function work(file: RideFile, _sport: Sport | null, _numbers: (start: number) => Used): Worked[] {
  // (before any of 1.0's readers, always: they've no limits of their own, and this is where anyone's file comes in)
  if (file.kind === 'fit') soundFit(file.bytes); else if (file.kind !== 'streams') soundText(file.text);
  throw new Error('not yet');
}
