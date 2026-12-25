// The part of the map that a search needs, as the rider sees it, and the places on it that they gave.
import type { Riding } from '../roads.ts';
import { DEGREE, across, type LonLat } from '../lonlat.ts';
import { HIGH, WIDE, cellsIn, join, type Atlas, type Roads } from './cells.ts';
import { costsFor, type Costs } from './costs.ts';
import { groundFor, nearest, type Ground, type On } from './search.ts';

/** The most squares to search at once, by what fits in a Worker's memory. */
export const MOST = 110;
export interface Here extends Ground { kinds: string[] }
/** How far from a line of places the middle of a square can be and still have a corner within `reach` metres of it. */
const corner = (lat: number) => Math.hypot(WIDE * across(lat), HIGH * DEGREE) / 2;
/** The squares within `reach` metres of a line through some places. */
export function around(line: LonLat[], reach: number): number[] {
  const lat = line.reduce((s, p) => s + p[1], 0) / line.length, k = across(lat), up = (reach + corner(lat)) / DEGREE, out = (reach + corner(lat)) / k, xs = line.map((p) => p[0]), ys = line.map((p) => p[1]), most = reach + corner(lat);
  const far = (lon: number, y: number) => { let best = Infinity; for (let i = Math.min(1, line.length - 1); i < line.length; i++) { const a = line[Math.max(0, i - 1)]!, b = line[i]!, ax = (a[0] - lon) * k, ay = (a[1] - y) * DEGREE, ex = (b[0] - a[0]) * k, ey = (b[1] - a[1]) * DEGREE, q = ex * ex + ey * ey, t = q ? Math.max(0, Math.min(1, -(ax * ex + ay * ey) / q)) : 0; best = Math.min(best, Math.hypot(ax + ex * t, ay + ey * t)); } return best; };
  return cellsIn({ west: Math.min(...xs) - out, east: Math.max(...xs) + out, south: Math.min(...ys) - up, north: Math.max(...ys) + up }, (lon, y) => far(lon, y) <= most);
}
export async function open(atlas: Atlas, ids: number[], r: Riding): Promise<Here> { const [kinds, cells] = await Promise.all([atlas.kinds(), atlas.cells(ids)]), costs: Costs = costsFor(kinds, r); return { ...groundFor(join(cells), costs), kinds }; }

/** Which piece of the map each junction is on, where a piece is all that joins up. */
function pieces(r: Roads, cost: Float32Array): Int32Array {
  const root = new Int32Array(r.nodes); for (let i = 0; i < r.nodes; i++) root[i] = i; const find = (x: number) => { while (root[x] !== x) { root[x] = root[root[x]!]!; x = root[x]!; } return x; };
  for (let n = 0; n < r.nodes; n++) for (let e = r.first[n]!; e < r.first[n + 1]!; e++) { const to = r.to[e]!; if (to < 0 || cost[e] === Infinity) continue; const a = find(n), b = find(to); if (a !== b) root[a] = b; } for (let i = 0; i < r.nodes; i++) root[i] = find(i); return root;
}
/** Where on the roads each place is: the nearest road to each, or null where there's none within `within`. `joined`: on the one piece of the map that they're all nearest to, taking them together. */
export function put(g: Here, places: LonLat[], within: number, joined = false): (On | null)[] {
  const all = places.map(([lon, lat]) => nearest(g, lon, lat, within, joined ? within : 0)); if (!joined) return all.map((x) => x[0] ?? null);
  const piece = pieces(g.r, g.cost), of = (o: On) => piece[g.r.to[o.road]!]!, total = new Map<number, { n: number; off: number }>();
  for (const x of all) { const seen = new Map<number, number>(); for (const o of x) if (!seen.has(of(o))) seen.set(of(o), o.off); for (const [p, off] of seen) { const t = total.get(p) ?? { n: 0, off: 0 }; t.n++; t.off += off; total.set(p, t); } }
  const best = [...total].sort(([, a], [, b]) => b.n - a.n || a.off - b.off)[0]?.[0]; return all.map((x) => x.find((o) => of(o) === best) ?? null);
}
