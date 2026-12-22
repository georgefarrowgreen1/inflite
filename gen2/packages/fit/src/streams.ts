// A recording's samples as they're kept and sent: whole numbers, and those that only creep along as differences, so that three hours gzip to
// under 100 KB. The contract has this type too, since a connector makes one without the sums and this package imports nothing.
import type { Samples } from './gen1.js';

type Run = (number | null)[];
/** `t`, `lat`, `lon`, `alt` and `dist` are each the first value and then differences. A gap is null, and the next difference is from the last there was. */
export interface Streams { v: 1; /** an instant, ISO 8601 */ start: string; n: number; /** seconds */ t: number[]; /** millionths of a degree */ lat?: Run; lon?: Run; /** tenths of a metre */ alt?: Run; /** metres */ dist?: Run; power?: Run; heart?: Run; cadence?: Run; /** centimetres a second */ speed?: Run; /** tenths of a degree */ temp?: Run }
/** The same as the sums take it. `temp` is degrees, which 1.0's samples have no column for. */
export interface Sampled { start: number; s: Samples; temp?: (number | null)[] | null }

export function toStreams(_a: Sampled): Streams { throw new Error('not yet'); }
/** Throws when it isn't one, or its columns aren't of a length. */
export function fromStreams(_s: Streams): Sampled { throw new Error('not yet'); }
/** Whether `a` is the one to use of two recordings of one outing: the one with power, then heart rate, then a place, then the most samples. No when there's nothing in it. */
export function better(_a: Pick<Streams, 'n' | 'power' | 'heart' | 'lat'>, _b: Pick<Streams, 'n' | 'power' | 'heart' | 'lat'>): boolean { throw new Error('not yet'); }
