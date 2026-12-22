// What point.ts gives out of rainmap.js, which is the map's own and has no types.
import type { Codes, Frames, Quarter, Radar, Step } from './point.ts';
export function decode(rgba: ArrayLike<number>): Codes;
export function radarAt(lat: number, lon: number, rv: Frames | null | undefined, get: (url: string) => Promise<Codes | null>, now: number): Promise<Radar | null>;
export function blend<Q extends Quarter>(minutely: Q[], steps: Step[] | null | undefined, at: number, offset?: number): (Q & { radar?: number })[];
