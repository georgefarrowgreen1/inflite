// Points as the router has them, longitude first, and the sums on them. The loops are found by 1.0's own rules, moved here as they were, and those
// were made and measured this way round. What leaves this service is [lat, lon], as everywhere in InFlite 2.
export type LonLat = [lon: number, lat: number, height?: number | null];
const rad = Math.PI / 180;
/** The most metres from a road that a place can be, and still be somewhere to ride to. */
export const NEAR = 250;

/** Metres in a degree of latitude, and how many of those a degree of longitude is at this one. */
export const DEGREE = 111320;
export const across = (lat: number) => DEGREE * Math.cos(lat * rad);
export const six = (n: number) => Number(n.toFixed(6));

export function metresBetween(a: LonLat, b: LonLat): number {
  const up = (b[1] - a[1]) * rad, along = (b[0] - a[0]) * rad, q = Math.sin(up / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(along / 2) ** 2;
  return 12742e3 * Math.atan2(Math.sqrt(q), Math.sqrt(Math.max(0, 1 - q)));
}
/** Where you'd be after going so many metres, so many degrees from north. */
export function destination(p: LonLat, metres: number, bearing: number): LonLat {
  const a = metres / 6371e3, b = bearing * rad, lat = p[1] * rad, lon = p[0] * rad, y = Math.asin(Math.sin(lat) * Math.cos(a) + Math.cos(lat) * Math.sin(a) * Math.cos(b)), x = lon + Math.atan2(Math.sin(b) * Math.sin(a) * Math.cos(lat), Math.cos(a) - Math.sin(lat) * Math.sin(y));
  return [six((x / rad + 540) % 360 - 180), six(y / rad)];
}
export const isPoint = (p: unknown): p is LonLat => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0] as number) <= 180 && Math.abs(p[1] as number) < 85;

/** A way that's been measured. `ascent` is null when the heights aren't all known. */
export interface Track { start: LonLat; coords: LonLat[]; metres: number; ascent: number | null }
/** How long it is, and how much climbing: a rise counts once it's 3 m. */
export function measured(coords: LonLat[]): Pick<Track, 'metres' | 'ascent'> {
  let metres = 0, ascent = 0, from = coords[0]?.[2], known = Number.isFinite(from);
  for (let i = 1; i < coords.length; i++) {
    metres += metresBetween(coords[i - 1]!, coords[i]!); const h = coords[i]![2]; if (h === null || h === undefined || !Number.isFinite(h)) { known = false; continue; }
    if (from !== null && from !== undefined && Number.isFinite(from) && Math.abs(h - from) >= 3) { if (h > from) ascent += h - from; from = h; }
  }
  return { metres: Math.round(metres), ascent: known ? Math.round(ascent) : null };
}
/** A loop that goes from `start` and comes back, or null when what the router drew isn't one. `least`: the shortest it can be, in metres. */
export function loopOf(start: LonLat, coords: LonLat[], least = 1000): Track | null {
  if (coords.length < (least < 1000 ? 4 : 10) || coords.some((p) => p.length > 3 || typeof p[2] === 'number' && !(p[2] >= -500 && p[2] <= 1e4))) return null;
  for (let i = 1; i < coords.length; i++) if (metresBetween(coords[i - 1]!, coords[i]!) > 2500) return null; const { metres, ascent } = measured(coords);
  return metres < least || metres > 5e5 || metresBetween(coords[0]!, coords.at(-1)!) > 25 || metresBetween(start, coords[0]!) > NEAR ? null : { start, coords, metres, ascent };
}
