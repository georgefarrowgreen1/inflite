// The part of the map that a search needs, as the rider sees it, and the places on it that they gave.
import type { Riding } from '../roads.ts';
import { DEGREE, across, metresBetween, type LonLat } from '../lonlat.ts';
import { ACROSS, HIGH, SOUTH, WEST, WIDE, cellsIn, fromOf, homeOf, join, prune, roadFrom, type Atlas, type Roads } from './cells.ts';
import { costsFor, passingBy } from './costs.ts';
import { groundFor, nearest, type Ground, type On } from './search.ts';

/** The most squares to search at once, by what fits in a Worker's memory. */
export const MOST = 110;
export interface Here extends Ground { kinds: string[] }
/** How far from a line of places the middle of a square can be and still have a corner within `reach` metres of it. */
const corner = (lat: number) => Math.hypot(WIDE * across(lat), HIGH * DEGREE) / 2;
/** How far it is from a line through some places, in metres. */
export function farFrom(line: LonLat[]): (lon: number, lat: number) => number {
  const k = across(line.reduce((s, p) => s + p[1], 0) / line.length);
  return (lon, y) => { let best = Infinity; for (let i = Math.min(1, line.length - 1); i < line.length; i++) { const a = line[Math.max(0, i - 1)]!, b = line[i]!, ax = (a[0] - lon) * k, ay = (a[1] - y) * DEGREE, ex = (b[0] - a[0]) * k, ey = (b[1] - a[1]) * DEGREE, q = ex * ex + ey * ey, t = q ? Math.max(0, Math.min(1, -(ax * ex + ay * ey) / q)) : 0; best = Math.min(best, Math.hypot(ax + ex * t, ay + ey * t)); } return best; };
}
/** The squares within `reach` metres of a line through some places. */
export function around(line: LonLat[], reach: number): number[] {
  const lat = line.reduce((s, p) => s + p[1], 0) / line.length, k = across(lat), up = (reach + corner(lat)) / DEGREE, out = (reach + corner(lat)) / k, xs = line.map((p) => p[0]), ys = line.map((p) => p[1]), most = reach + corner(lat);
  const far = farFrom(line);
  return cellsIn({ west: Math.min(...xs) - out, east: Math.max(...xs) + out, south: Math.min(...ys) - up, north: Math.max(...ys) + up }, (lon, y) => far(lon, y) <= most);
}
/** The map of some squares, whole. For looking round a place. */
export async function whole(atlas: Atlas, ids: number[], r: Riding): Promise<Here> { const [kinds, cells] = await Promise.all([atlas.kinds(), atlas.cells(ids)]), costs = costsFor(kinds, r); return { ...groundFor(join(cells), costs), kinds }; }
/** The squares that a place is in or near the edge of. A road that leaves one is only known with the other, and the junction where it does can be this much further off. */
const ACROSS_AN_EDGE = 1200, about = ([lon, lat]: LonLat, by: number) => { const x = by / across(lat), y = by / DEGREE; return cellsIn({ west: lon - x, east: lon + x, south: lat - y, north: lat + y }); };
/** The roads near each place, by the numbers their squares have for them. */
export interface Near extends Omit<On, 'road'> { id: number; road: number; ends: [id: number, node: number][] }
export async function nearby(atlas: Atlas, places: LonLat[], r: Riding, within: number): Promise<Near[][]> {
  const out: Near[][] = []; for (const p of places) {
    const g = await whole(atlas, about(p, within + ACROSS_AN_EDGE), r), { r: map } = g, node = (n: number): [number, number] => { let i = 0; while (map.nodeAt[i + 1]! <= n) i++; return [map.cells[i]!.id, n - map.nodeAt[i]!]; };
    out.push(nearest(g, p[0], p[1], within, within).slice(0, 24).map((o) => { const h = homeOf(map, o.road); return { ...o, id: h.id, road: h.road, ends: [node(map.to[o.road]!), node(fromOf(map, o.road))] }; }));
  } return out;
}
/** Too many roads for a Worker's memory. Of the 128 MB, each takes about 100 bytes while loops are being made, and half of that while a way's looked for. */
export class TooMany extends Error { constructor() { super('too many roads'); this.name = 'TooMany'; } }
export const LOOPS = 620e3, WAYS = 850e3, MANY = 100e3;
/** Squares with any of them this near one of the places keep every road, whatever. */
const HOME = { 1: 7e3, 2: 2.5e3 };
/** For a map that's too big to have every road in it: away from all of `places`, it's without `less` of them. 1: streets that go nowhere much. 2: all but the main roads, B roads and cycle routes. */
export interface Passing { places: LonLat[]; less: 0 | 1 | 2 }
/** The map of some squares, less what can't be part of a way between these places (engine/cells.ts, `prune`). */
export async function open(atlas: Atlas, ids: number[], r: Riding, places: Near[][], near: (lon: number, lat: number) => boolean = () => true, keen = false, passing?: Passing, most = LOOPS): Promise<Here> {
  const kinds = await atlas.kinds(), costs = costsFor(kinds, r, keen), all = new Set([...ids, ...places.flat().flatMap((p) => p.ends.map((e) => e[0]))]), keep = new Map<number, Set<number>>(); let roads = 0;
  for (const p of places.flat()) for (const [id, node] of p.ends) { let k = keep.get(id); if (!k) keep.set(id, k = new Set()); k.add(node); }
  const without = passing?.less ? passingBy(kinds)[passing.less] : null, only = (id: number) => { if (!without) return false; const west = WEST + id % ACROSS * WIDE, south = SOUTH + Math.floor(id / ACROSS) * HIGH; return passing!.places.every((p) => metresBetween(p, [Math.max(west, Math.min(west + WIDE, p[0])), Math.max(south, Math.min(south + HIGH, p[1]))]) > HOME[passing!.less as 1 | 2]); };
  const cells = await atlas.each([...all].sort((a, b) => a - b), (c) => { if (roads > most) throw new TooMany(); const less = only(c.id), x = prune(c, (k) => costs.of[k] === Infinity || less && without![k] === 1, all, keep.get(c.id), near); roads += x.roads; return x; }); if (roads > most) throw new TooMany(); if (roads > MANY) atlas.forget(); return { ...groundFor(join(cells), costs), kinds };
}
/** Which piece of the map each junction is on, where a piece is all that joins up. */
function pieces(r: Roads, cost: Float32Array): Int32Array {
  const root = new Int32Array(r.nodes); for (let i = 0; i < r.nodes; i++) root[i] = i; const find = (x: number) => { while (root[x] !== x) { root[x] = root[root[x]!]!; x = root[x]!; } return x; };
  for (let n = 0; n < r.nodes; n++) for (let e = r.first[n]!; e < r.first[n + 1]!; e++) { const to = r.to[e]!; if (to < 0 || cost[e] === Infinity) continue; const a = find(n), b = find(to); if (a !== b) root[a] = b; } for (let i = 0; i < r.nodes; i++) root[i] = find(i); return root;
}
/** Where on the roads each place is: the nearest road to each, or null where there's none. `joined`: on the one piece of the map that they're all nearest to, taking them together. */
export function put(g: Here, places: Near[][], joined = false): (On | null)[] {
  const all = places.map((x) => x.map((o): On => ({ ...o, road: roadFrom(g.r, o.id, o.road) })).filter((o) => o.road >= 0)); if (!joined) return all.map((x) => x[0] ?? null);
  const piece = pieces(g.r, g.cost), of = (o: On) => piece[g.r.to[o.road]!]!, total = new Map<number, { n: number; off: number }>();
  for (const x of all) { const seen = new Map<number, number>(); for (const o of x) if (!seen.has(of(o))) seen.set(of(o), o.off); for (const [p, off] of seen) { const t = total.get(p) ?? { n: 0, off: 0 }; t.n++; t.off += off; total.set(p, t); } }
  const best = [...total].sort(([, a], [, b]) => b.n - a.n || a.off - b.off)[0]?.[0]; return all.map((x) => x.find((o) => of(o) === best) ?? null);
}
