// Where things fall on a map: the same sums the engine does, so that a line is drawn in its place before the engine's here, and a button stays
// on its spot without asking it. Pure. North is up unless it's `turn`ed, in degrees clockwise; a zoom counts the world as 512 pixels at nought.
import type { At } from './map.tsx';

export interface Camera { at: At; zoom: number; turn?: number }
export interface Box { w: number; h: number }
export interface Room { top: number; right: number; bottom: number; left: number }
export type Spot = [x: number, y: number];
const rad = Math.PI / 180, X = (lon: number) => (lon + 180) / 360, Y = (lat: number) => (1 - Math.asinh(Math.tan(Math.max(-85, Math.min(85, lat)) * rad)) / Math.PI) / 2, backY = (y: number) => Math.atan(Math.sinh((1 - 2 * y) * Math.PI)) / rad;
/** Great Britain and Northern Ireland, for a map with nothing on it yet. */
export const HOME: At[] = [[49.9, -7.9], [58.7, 1.8]];
export const good = (a: At | undefined): a is At => !!a && Number.isFinite(a[0]) && Number.isFinite(a[1]) && Math.abs(a[0]) <= 85 && Math.abs(a[1]) <= 180;

/** As near as it can be with all of these in view and `room` left at each side, and never past the edge of the world: the engine wouldn't go there, and
 *  what's put on the map would be beside its place. One place alone is seen from `alone`. Null when there's nothing to see. */
export function fit(all: readonly At[], { w, h }: Box, room: Room, most = 16, alone = 14): Camera | null {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const a of all) if (good(a)) { const x = X(a[1]), y = Y(a[0]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x0 === Infinity) return null;
  // (what's left has to be something: on a short map with a panel over it, the room gives way before the line does)
  const give = (a: number, b: number, all: number): [number, number] => { const k = Math.min(1, all * .7 / Math.max(1, a + b)); return [a * k, b * k]; }, [l, r] = give(room.left, room.right, w), [t, b] = give(room.top, room.bottom, h);
  const dx = x1 - x0, dy = y1 - y0, near = Math.min(dx ? (w - l - r) / dx : Infinity, dy ? (h - t - b) / dy : Infinity), zoom = Math.max(0, Math.log2(Math.max(w, h) / 512), near === Infinity ? alone : Math.min(most, Math.log2(near / 512))), world = 512 * 2 ** zoom, on = (n: number, side: number) => { const half = side / 2 / world; return Math.max(half, Math.min(1 - half, n)); };
  return { at: [backY(on((y0 + y1) / 2 - (t - b) / 2 / world, h)), on((x0 + x1) / 2 - (l - r) / 2 / world, w) * 360 - 180], zoom };
}
/** Something that finds where each place is on the screen, from the top left. */
export function placer({ at, zoom, turn = 0 }: Camera, { w, h }: Box): (a: At) => Spot {
  const world = 512 * 2 ** zoom, cx = X(at[1]), cy = Y(at[0]), c = Math.cos(-turn * rad), s = Math.sin(-turn * rad);
  return (a) => { const x = (X(a[1]) - cx) * world, y = (Y(a[0]) - cy) * world; return [w / 2 + x * c - y * s, h / 2 + x * s + y * c]; };
}
/** And the other way: what place is under a spot on the screen. To six decimals, which is under a hand's width. */
export function finder({ at, zoom, turn = 0 }: Camera, { w, h }: Box): (s: Spot) => At {
  const world = 512 * 2 ** zoom, cx = X(at[1]), cy = Y(at[0]), c = Math.cos(turn * rad), s = Math.sin(turn * rad), six = (n: number) => Math.round(n * 1e6) / 1e6;
  return ([px, py]) => { const x = px - w / 2, y = py - h / 2; return [six(backY(cy + (x * s + y * c) / world)), six((cx + (x * c - y * s) / world) * 360 - 180)]; };
}
/** How many pixels a metre is there. */
export const perMetre = ({ at, zoom }: Camera): number => 512 * 2 ** zoom / (40_075_017 * Math.cos(at[0] * rad));
/** The place that many metres north and east of one. */
export const moved = ([lat, lon]: At, north: number, east: number): At => [Math.max(-85, Math.min(85, lat + north / 111_195)), lon + east / (111_195 * Math.cos(lat * rad))];
/** The point of a line nearest to a spot on the screen, and how many pixels off the line itself passes; null when it's farther than `most`. */
export function nearest(line: readonly At[], spot: Spot, where: (a: At) => Spot, most: number): { index: number; off: number } | null {
  let best = -1, off = most, a: Spot | undefined;
  for (let i = 0; i < line.length; i++) {
    const b = where(line[i]!); if (!a) { a = b; if (line.length > 1) continue; }
    const dx = b[0] - a[0], dy = b[1] - a[1], long = dx * dx + dy * dy, f = long ? Math.max(0, Math.min(1, ((spot[0] - a[0]) * dx + (spot[1] - a[1]) * dy) / long)) : 0, d = Math.hypot(a[0] + dx * f - spot[0], a[1] + dy * f - spot[1]);
    if (d < off) { off = d; best = f < .5 ? Math.max(0, i - 1) : i; } a = b;
  }
  return best < 0 ? null : { index: best, off };
}
/** A line as a path, leaving out what's under a pixel from the last of it. */
export function path(line: readonly At[], where: (a: At) => Spot): string { let d = '', last: Spot | undefined; line.forEach((a, i) => { if (!good(a)) return; const s = where(a); if (last && i < line.length - 1 && Math.hypot(s[0] - last[0], s[1] - last[1]) < 1) return; d += `${d ? 'L' : 'M'}${s[0].toFixed(1)} ${s[1].toFixed(1)}`; last = s; }); return d; }
