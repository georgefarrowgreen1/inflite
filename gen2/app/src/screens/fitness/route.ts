// Routes: keeping where one goes in a few characters, and drawing it. Pure.
import { distance, height, longWay } from '../../parts/words.ts';

export type Line = [number, number][];
/** Google's encoded polyline, to five places (about a metre): what every other program reads too. */
export function encode(line: Line): string {
  let out = '', lat = 0, lon = 0; const put = (n: number) => { let v = n < 0 ? ~(n << 1) : n << 1; while (v >= 32) { out += String.fromCharCode((32 | v & 31) + 63); v >>= 5; } out += String.fromCharCode(v + 63); };
  for (const [a, b] of line) { const y = Math.round(a * 1e5), x = Math.round(b * 1e5); put(y - lat); put(x - lon); lat = y; lon = x; } return out;
}
export function decode(s: string): Line {
  const out: Line = []; let i = 0, lat = 0, lon = 0; const take = () => { let v = 0, by = 0, c: number; do { c = s.charCodeAt(i++) - 63; if (!(c >= 0 && c < 64)) return NaN; v |= (c & 31) << by; by += 5; } while (c >= 32); return v & 1 ? ~(v >> 1) : v >> 1; };
  while (i < s.length) { lat += take(); lon += take(); if (Number.isNaN(lat + lon) || Math.abs(lat) > 9e6 || Math.abs(lon) > 18e6) return []; out.push([lat / 1e5, lon / 1e5]); } return out;
}
const rad = Math.PI / 180, apart = (a: [number, number], b: [number, number]) => Math.hypot((b[0] - a[0]) * 111195, (b[1] - a[1]) * 111195 * Math.cos((a[0] + b[0]) / 2 * rad));
/** Heights evenly along it, at most `n`, from one for each point of the line. */
export function evenly(line: Line, heights: number[], n = 200): number[] {
  if (line.length < 2 || heights.length !== line.length) return heights.slice(0, n); const at = [0]; for (let i = 1; i < line.length; i++) at.push(at[i - 1]! + apart(line[i - 1]!, line[i]!)); const all = at[at.length - 1]!; if (!all) return [heights[0]!]; let j = 0;
  return Array.from({ length: n }, (_, k) => { const d = all * k / (n - 1); while (j < at.length - 2 && at[j + 1]! < d) j++; const span = at[j + 1]! - at[j]!, f = span ? Math.min(1, Math.max(0, (d - at[j]!) / span)) : 0; return Math.round((heights[j]! + (heights[j + 1]! - heights[j]!) * f) * 10) / 10; });
}
/** As short as it's allowed to be kept, by leaving out every other point until it is. */
export function keepable(line: Line, most = 190_000): string { let l = line, s = encode(l); while (s.length > most) { l = l.filter((_, i) => i % 2 === 0 || i === l.length - 1); s = encode(l); } return s; }

export interface Drawn { d: string; w: number; h: number; from: [number, number]; to?: [number, number] }
/** The line in a box, north up and to scale. `to` is left out when it ends where it began. */
export function drawn(line: Line): Drawn | null {
  if (line.length < 2) return null; const W = 600, PAD = 24, k = Math.cos((line[0]![0] + line[line.length - 1]![0]) / 2 * rad), xs = line.map((p) => p[1] * k), ys = line.map((p) => -p[0]); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const x of xs) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); } for (const y of ys) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const w = x1 - x0 || 1e-9, h = y1 - y0 || 1e-9, H = Math.min(420, Math.max(220, (W - 2 * PAD) * h / w + 2 * PAD)), s = Math.min((W - 2 * PAD) / w, (H - 2 * PAD) / h), dx = (W - w * s) / 2, dy = (H - h * s) / 2;
  const pts = line.map((_, i): [number, number] => [+((xs[i]! - x0) * s + dx).toFixed(1), +((ys[i]! - y0) * s + dy).toFixed(1)]), kept = pts.filter((p, i) => !i || i === pts.length - 1 || Math.hypot(p[0] - pts[i - 1]![0], p[1] - pts[i - 1]![1]) > .4), a = pts[0]!, z = pts[pts.length - 1]!;
  return { d: kept.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(''), w: W, h: Math.round(H), from: a, ...(apart(line[0]!, line[line.length - 1]!) > 150 ? { to: z } : {}) };
}
/** Which way it goes, for someone who can't see it: "A loop of 48 km with 610 m of climbing, mostly to the south" */
export function lineSaid(line: Line, metres: number, climb: number): string {
  const a = line[0], z = line[line.length - 1]; if (!a || !z) return ''; const loop = apart(a, z) <= 150, far = loop ? line.reduce((m, p) => apart(a, p) > apart(a, m) ? p : m, a) : z, turn = (Math.atan2((far[1] - a[1]) * Math.cos(a[0] * rad), far[0] - a[0]) / rad + 360) % 360, way = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(turn / 45) % 8]!;
  return `${loop ? 'A loop' : 'A ride'} of ${distance(metres)} with ${height(climb)} of climbing, ${loop ? `out to the ${way}` : `to the ${way}`}`;
}
/** Minutes, for a saved route that doesn't say: level riding at 24 km/h, and a minute more for each ten metres up. */
export const guessMinutes = (metres: number, climb: number) => Math.round(metres / 400 + climb / 10);
/** The longest route there can be, in whichever they read. */
export const longest = () => Math.floor(300_000 / longWay().metres);
/** What's typed for how far, as metres: in what they read, unless it says which. Null when it isn't a distance a route can be. */
export const metresFrom = (s: string): number | null => { const m = /^\s*(\d{1,3})(?:\.(\d))?\s*(?:(km|kilomet(?:re|er)s?)|(mi|miles?))?\s*$/i.exec(s), n = m ? Math.round(Number(`${m[1]}.${m[2] ?? 0}`) * (m[3] ? 1000 : m[4] ? 1609.344 : longWay().metres)) : NaN; return n >= 1000 && n <= 300_000 ? n : null; };
