// Made-up maps, in the format of the real one (../src/engine/cells.ts): a few roads drawn by hand, or a net of lanes over as much of the country as is wanted, the same ones
// every time, with main roads, tracks and hills in it. Nothing in them is anywhere.
import { mkdirSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';
import { LINK, ROUNDABOUT, SHUT, REVERSED, VERSION, cellAt } from '../src/engine/cells.ts'; import { metresBetween, type LonLat } from '../src/lonlat.ts';

export interface Spot { at: LonLat; high?: number; lights?: boolean }
/** `by`: the points between its ends. `one`: only from `a` to `b`. */
export interface Road { a: number; b: number; is: string; by?: LonLat[]; one?: boolean; roundabout?: boolean; link?: boolean }
/** Every file of a map. */
export type Files = Map<string, ArrayBuffer>;
const e6 = (n: number) => Math.round(n * 1e6), bearing = (a: LonLat, b: LonLat) => Math.round(Math.atan2((b[0] - a[0]) * Math.cos(a[1] * Math.PI / 180), b[1] - a[1]) / (2 * Math.PI) * 256) & 255;
const varint = (out: number[], n: number) => { let v = ((n << 1) ^ (n >> 31)) >>> 0; while (v > 127) { out.push(v & 127 | 128); v >>>= 7; } out.push(v); };
/** `bans`: having come by one road, another can't be taken, each by where it is in `roads`. */
export function mapOf(spots: Spot[], roads: Road[], bans: [from: number, onto: number][] = []): Files {
  const high = (p: Spot) => p.high ?? 20, cells = new Map<number, number[]>(), name = spots.map((p, i) => { const id = cellAt(...p.at as [number, number]); if (id < 0) throw new Error('that’s off the map'); let had = cells.get(id); if (!had) cells.set(id, had = []); had.push(i); return ((id << 19) | (had.length - 1)) >>> 0; });
  const outs = spots.map((): [road: number, ahead: boolean][] => []); for (const [i, r] of roads.entries()) { outs[r.a]!.push([i, true]); outs[r.b]!.push([i, false]); }
  const kinds = [...new Set(roads.map((r) => r.is))].sort(), drawn = roads.map((r) => { const line = [spots[r.a]!.at, ...r.by ?? [], spots[r.b]!.at], far = [0]; for (let i = 1; i < line.length; i++) far.push(far[i - 1]! + metresBetween(line[i - 1]!, line[i]!)); const [p, q] = [high(spots[r.a]!), high(spots[r.b]!)], long = far.at(-1)!; return { line, long, rise: q - p, up: far.map((d) => Math.round((p + (q - p) * d / long) * 10)) }; }), files: Files = new Map();
  for (const [id, all] of cells) {
    const first = [0], to: number[] = [], cm: number[] = [], geo: number[] = [], kind: number[] = [], up: number[] = [], down: number[] = [], twin: number[] = [], leave: number[] = [], arrive: number[] = [], flags: number[] = [], lines: number[] = [], put = new Map<number, number>(), no: number[] = [];
    for (const i of all) {
      const start = to.length; for (const [n, ahead] of outs[i]!) {
        const r = roads[n]!, d = drawn[n]!, other = ahead ? r.b : r.a, line = ahead ? d.line : d.line.toReversed(), rise = Math.max(0, ahead ? d.rise : -d.rise) * 10, fall = Math.max(0, ahead ? -d.rise : d.rise) * 10;
        to.push(name[other]!); cm.push(Math.max(1, Math.round(d.long * 100))); kind.push(kinds.indexOf(r.is)); up.push(Math.round(rise)); down.push(Math.round(fall)); twin.push(outs[other]!.findIndex(([x, way]) => x === n && way !== ahead)); leave.push(bearing(line[0]!, line[1]!)); arrive.push(bearing(line.at(-2)!, line.at(-1)!));
        flags.push((r.one && !ahead ? SHUT : 0) | (ahead ? 0 : REVERSED) | (r.roundabout ? ROUNDABOUT : 0) | (r.link ? LINK : 0));
        if (!put.has(n)) { put.set(n, lines.length); const k = d.line.length; varint(lines, k - 2); let was = [e6(d.line[0]![0]), e6(d.line[0]![1]), d.up[0]!]; for (let j = 1; j < k - 1; j++) { const x = [e6(d.line[j]![0]), e6(d.line[j]![1]), d.up[j]!]; for (let q = 0; q < 3; q++) varint(lines, x[q]! - was[q]!); was = x; } } geo.push(put.get(n)!);
      }
      for (const [from, onto] of bans) { const x = outs[i]!.findIndex(([n]) => n === from), y = outs[i]!.findIndex(([n]) => n === onto); if (x >= 0 && y >= 0) no.push(start + x, start + y); } first.push(to.length);
    }
    while (lines.length % 4) lines.push(0);
    const parts = [Uint32Array.of(0x4d525249, VERSION, id, all.length, to.length, lines.length, no.length, 0), Int32Array.from(all, (i) => e6(spots[i]!.at[0])), Int32Array.from(all, (i) => e6(spots[i]!.at[1])), Uint32Array.from(first), Uint32Array.from(to), Uint32Array.from(cm), Uint32Array.from(geo), Uint32Array.from(no),
      Int16Array.from(all, (i) => high(spots[i]!) * 10), Uint16Array.from(kind), Uint16Array.from(up), Uint16Array.from(down), Uint8Array.from(all, (i) => spots[i]!.lights ? 1 : 0), Uint8Array.from(twin), Uint8Array.from(leave), Uint8Array.from(arrive), Uint8Array.from(flags), Uint8Array.from(lines)], whole = (n: number) => Math.ceil(n / 4) * 4;
    const b = new Uint8Array(parts.reduce((sum, x) => sum + whole(x.byteLength), 0)); let at = 0; for (const x of parts) { b.set(new Uint8Array(x.buffer), at); at += whole(x.byteLength); } files.set(`${id}.bin`, b.buffer);
  }
  files.set('kinds.json', new TextEncoder().encode(JSON.stringify(kinds)).buffer); return files;
}
/** As the Worker has it. `asked`: every file it's asked for. */
export function roadsOf(files: Files): { fetch(r: Request): Promise<Response>; asked: string[] } { const asked: string[] = []; return { asked, async fetch(r) { const name = new URL(r.url).pathname.slice(1), b = files.get(name); asked.push(name); return b ? new Response(b.slice(0)) : new Response(null, { status: 404 }); } }; }
export function save(files: Files, to: string): string { mkdirSync(to, { recursive: true }); for (const [name, b] of files) writeFileSync(join(to, name), new Uint8Array(b)); return to; }

/* ---- the net ---- */
// A lane every 350 m or so each way, each a little crooked.
const LON = .005, LAT = .0032;
/** From 0 to 1, and always the same for the same three. */
const chance = (a: number, b: number, c: number) => { let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(c, 0x9e3779b1); h = Math.imul(h ^ h >>> 15, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35); return ((h ^ h >>> 16) >>> 0) / 2 ** 32; };
const crossing = (x: number, y: number): LonLat => [(x + (chance(x, y, 1) - .5) * .3) * LON, (y + (chance(x, y, 2) - .5) * .3) * LAT];
const height = ([lon, lat]: LonLat) => { const n = lat * 111.2, e = lon * 69; return Math.round(4 * (150 + 95 * Math.sin(n / 1.9 + 1.3 * Math.sin(e / 7)) * Math.sin(e / 2.3 + 1) + 25 * Math.sin(n / .8 + e / 1.1))) / 4; };
export const MAIN = 'highway=primary surface=asphalt estimated_traffic_class=6', SECOND = 'highway=secondary surface=asphalt estimated_traffic_class=4', THIRD = 'highway=tertiary surface=asphalt estimated_traffic_class=2';
export const TRACK = 'highway=track surface=gravel tracktype=grade2 bicycle=yes', TRAIL = 'highway=bridleway surface=ground smoothness=bad mtb:scale=1', LANE = 'highway=unclassified surface=asphalt', STREET = 'highway=residential surface=asphalt', NOBODY_SAID = 'highway=unclassified';
/** A lane's the same thing for a mile or so at a time. Only one going north is ever unpaved, so there's a real road near everywhere. */
function isOf(x: number, y: number, up: 0 | 1) { const line = up ? x : y, n = up ? y : x, k = (line % 24 + 24) % 24; if (!k) return MAIN; if (k === 12) return SECOND; if (k % 6 === 0) return THIRD; const is = chance(line, Math.floor(n / 5), 5 + up); return up && is < .3 ? TRACK : up && is < .6 ? TRAIL : up && is < .66 ? NOBODY_SAID : is < .75 ? LANE : STREET; }
/** The net over a part of the country: as far each way from the middle, in degrees. */
export function net([lon, lat]: LonLat, east = .75, north = .45): Files {
  const x0 = Math.ceil((lon - east) / LON), x1 = Math.floor((lon + east) / LON), y0 = Math.ceil((lat - north) / LAT), y1 = Math.floor((lat + north) / LAT), wide = x1 - x0 + 1, spots: Spot[] = [], roads: Road[] = [], at = (x: number, y: number) => (y - y0) * wide + x - x0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const p = crossing(x, y); spots.push({ at: p, high: height(p) }); }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (const up of [0, 1] as const) { if (up ? y === y1 : x === x1) continue; const a = at(x, y), b = up ? at(x, y + 1) : at(x + 1, y), p = spots[a]!.at, q = spots[b]!.at, by = [.25, .5, .75].map((t): LonLat => { const bend = (chance(x, y, 3 + up) - .5) * .24 * Math.sin(Math.PI * t); return [p[0] + (q[0] - p[0]) * t - (q[1] - p[1]) * bend * LON / LAT, p[1] + (q[1] - p[1]) * t + (q[0] - p[0]) * bend * LAT / LON]; }); roads.push({ a, b, is: isOf(x, y, up), by }); }
  return mapOf(spots, roads);
}
