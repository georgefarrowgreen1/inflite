// The rain at one point, as the radar has it: the sums the map does, for core to do without one. It's all that's used of
// this package by name; the map finds its own files by where they are.
export { decode, radarAt, blend } from './rainmap.js';
export { isWetCode, isSnowCode, heaviness } from './codes.js';

/** A tile read back: for each pixel 0 where it's dry, else how hard it rains (11 and up) or snows (above 100). */
export type Codes = Uint8Array<ArrayBuffer>;
/** RainViewer's list of frames; `time` in seconds, oldest first. */
export interface Frames { host?: string; radar?: { past?: { time: number; path: string }[] } }
/** `lead`: minutes after the frame. `mmh`: an hour's rain, at that rate. `seen`: how much of what's about it the radar sees, 0 to 1. */
export interface Step { lead: number; mmh: number; snow: boolean; seen: number }
/** `at`: when the latest frame was, in ms. */
export interface Radar { at: number; steps: Step[] }
/** A quarter of an hour of a forecast. `t`: its start on the clocks there, in ms as if they were UTC. `precip`: mm in it. */
export interface Quarter { t: number; precip?: number | null; code?: number | null }
