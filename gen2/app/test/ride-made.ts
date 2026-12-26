// Rides made up for the recorder's tests: a reading a second along a lane, and what happened on the way.
import type { Mark, Reading } from '../src/parts/ride/db.ts';

export const START = Date.parse('2026-12-22T18:05:00Z'), DEGREE = 111_194.9;
/** Readings from `from` to `to`, in seconds after the start, going north at so many metres a second from `metres` along. */
export const along = (from: number, to: number, speed = 7, metres = 0, more: Partial<Reading> = {}): Reading[] => Array.from({ length: to - from + 1 }, (_, i) => ({ ms: START + (from + i) * 1000, lat: 51 + (metres + i * speed) / DEGREE, lon: -.1, acc: 5, spd: speed, ...more }));
export const mark = (secs: number, is: Mark['is']): Mark => ({ at: START + secs * 1000, is });
/** What comes up a hill of 5 in 100, indoors or out: a heart, some watts, and the pedals. */
export const BODY: Partial<Reading> = { hr: 141, pwr: 212, cad: 88 };
