// Whether a line is one somebody could ride, and why not, in words. Everything that makes a route comes through here first.
import { climbOf } from './climb.ts';
import { alongs, fewer, type Line } from './line.ts';

/** `few`: no line in it. `place`: not on the map. `gap`, `short` and `long` say how many metres. `file`: it can't be read at all. */
export type Wrong = 'few' | 'place' | 'gap' | 'short' | 'long' | 'file';
/** Its words are for the person, in kilometres. A screen that knows they use miles has `is` and `metres` to say it by. */
export class NotARoute extends Error { is: Wrong; metres?: number; constructor(is: Wrong, say: string, metres?: number) { super(say); this.name = 'NotARoute'; this.is = is; if (metres !== undefined) this.metres = metres; } }

export const POINTS = 12_000, GAP = 2500, LEAST = 100, MOST = 500_000;
const km = (m: number) => m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0).replace(/\.0$/, '')} km`;
export interface Sure { line: Line; /** one for each point, or null when they aren't known */ heights: number[] | null; distance: number; climb: number | null }

/** One for each point. A few missing are filled in from each side; when it's more than one in ten, nobody knows. */
function filled(heights: readonly (number | null | undefined)[] | null | undefined, n: number): number[] | null {
  if (heights?.length !== n) return null; const ok = (h: number | null | undefined): h is number => typeof h === 'number' && h >= -500 && h <= 10_000, has = heights.flatMap((h, i) => ok(h) ? [i] : []); if (!has.length || n - has.length > n / 10) return null; let k = 0;
  return Array.from({ length: n }, (_, i) => { while (k < has.length - 1 && has[k + 1]! <= i) k++; const a = has[k]!, b = has[k + 1]; return i <= a || b === undefined ? heights[a]! : heights[a]! + (heights[b]! - heights[a]!) * (i - a) / (b - a); });
}
/** Measured whole, then thinned to at most 12,000 points if it has more. Throws a `NotARoute` when it isn't one. */
export function sure(line: Line, heights?: readonly (number | null | undefined)[] | null): Sure {
  if (line.length < 2) throw new NotARoute('few', 'There’s no line to follow in this.');
  if (!line.every(([a, b]) => Math.abs(a) < 85 && Math.abs(b) <= 180)) throw new NotARoute('place', 'Part of this isn’t anywhere on the map.');
  const along = alongs(line), distance = along.at(-1)!; let gap = 0; for (let i = 1; i < along.length; i++) gap = Math.max(gap, along[i]! - along[i - 1]!);
  if (gap > GAP) throw new NotARoute('gap', `There’s a gap of ${km(gap)} in the middle of this.`, gap);
  // (by the figure they're told, or one of 99.8 m would be "100 m long" and too short)
  if (Math.round(distance) < LEAST) throw new NotARoute('short', `This is ${km(distance)} long. A route is at least ${LEAST} m.`, distance); if (Math.round(distance / 1000) * 1000 > MOST) throw new NotARoute('long', `This is ${km(distance)} long. ${km(MOST)} is the most for a route.`, distance);
  const up = filled(heights, line.length), climb = up && climbOf(up), keep = line.length > POINTS ? fewer(line, POINTS, up) : null; return { line: keep ? keep.map((i) => line[i]!) : line, heights: keep && up ? keep.map((i) => up[i]!) : up, distance, climb };
}
/** The same, or null. */
export function clean(line: Line, heights?: readonly (number | null | undefined)[] | null): Sure | null { try { return sure(line, heights); } catch (e) { if (e instanceof NotARoute) return null; throw e; } }
