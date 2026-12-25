// Finding the way. What's searched is roads, not junctions: a road is reached with the way it was come by known, so a banned turn, a sharp one and turning round can each be told.
import { fromOf, lineOf, SHUT, ROUNDABOUT, type Roads } from './cells.ts';
import { hillOf, type Costs } from './costs.ts';

/** Metres of riding that these are worth: turning right round (less for less of a turn), waiting at lights, crossing or joining a busy road to the right, and going back the way you came. */
const TURN = 120, LIGHTS = 30, ACROSS = 45, BUSY = 5; export const ROUND = 400;
/** A least-first queue of numbers by cost. */
export class Queue {
  #cost = new Float64Array(1024); #what = new Int32Array(1024); size = 0;
  clear() { this.size = 0; }
  push(cost: number, what: number): void {
    if (this.size === this.#cost.length) { const c = new Float64Array(this.size * 2), w = new Int32Array(this.size * 2); c.set(this.#cost); w.set(this.#what); this.#cost = c; this.#what = w; } const cs = this.#cost, ws = this.#what;
    let i = this.size++; while (i > 0) { const up = (i - 1) >> 1; if (cs[up]! <= cost) break; cs[i] = cs[up]!; ws[i] = ws[up]!; i = up; } cs[i] = cost; ws[i] = what;
  }
  least = 0;
  pop(): number {
    const cs = this.#cost, ws = this.#what, out = ws[0]!; this.least = cs[0]!; const n = --this.size, cost = cs[n]!, what = ws[n]!; let i = 0;
    for (;;) { let k = 2 * i + 1; if (k >= n) break; if (k + 1 < n && cs[k + 1]! < cs[k]!) k++; if (cs[k]! >= cost) break; cs[i] = cs[k]!; ws[i] = ws[k]!; i = k; } cs[i] = cost; ws[i] = what; return out;
  }
}

/** The map as one kind of rider sees it: what it costs to go along each road, whole. */
export interface Ground { r: Roads; c: Costs; cost: Float32Array }
export function groundFor(r: Roads, c: Costs): Ground {
  const cost = new Float32Array(r.roads); for (let i = 0; i < r.roads; i++) { const k = r.kind[i]!; cost[i] = r.flags[i]! & SHUT ? Infinity : r.metres[i]! * c.of[k]! + hillOf(r.metres[i]!, r.up[i]! / 10, r.down[i]! / 10, c.hill); } return { r, c, cost };
}
/** What it costs to go from one road on to another at the junction between them. `by` is the way back along the first. */
export function turnCost(g: Ground, came: number, by: number, onto: number, node: number): number {
  const { r, c } = g; let more = r.lights[node] ? LIGHTS : 0; if (r.first[node + 1]! - r.first[node]! <= 2) return more; const here = r.flags[onto]!, was = r.flags[came]!; if (here & ROUNDABOUT || was & ROUNDABOUT) return more;
  const round = (r.leave[onto]! - r.arrive[came]!) & 255; more += TURN * (1 - Math.cos(round * Math.PI / 128)) / 2; if (by >= 0 && round > 28 && round < 120 && Math.max(c.busy[r.kind[onto]!]!, c.busy[r.kind[came]!]!) >= BUSY) more += ACROSS; return more;
}
const banned = (r: Roads, by: number, onto: number) => { const no = r.bans.get(by); return !!no && no.includes(onto); };

/** Somewhere on a road: `road` is the one drawn that way, and `along` is how far along it, 0 to 1. */
export interface On { road: number; along: number; metres: number; at: [lon: number, lat: number]; off: number }
const K = .1112;
/** The nearest roads to a place that this rider would be on: the nearest, then the nearest of any others within `more` metres of being as near. */
export function nearest(g: Ground, lon: number, lat: number, within: number, more = 0): On[] {
  const { r, cost } = g, x = Math.round(lon * 1e6), y = Math.round(lat * 1e6), kx = Math.cos(lat * Math.PI / 180) * K, all: On[] = []; let best = within;
  for (let node = 0; node < r.nodes; node++) {
    const dx = (r.lon[node]! - x) * kx, dy = (r.lat[node]! - y) * K, far = dx * dx + dy * dy;
    for (let road = r.first[node]!; road < r.first[node + 1]!; road++) {
      const t = r.twin[road]!; if (t < 0 || t < road) continue; if (cost[road] === Infinity && cost[t] === Infinity) continue; const reach = r.metres[road]! + best + more; if (far > reach * reach) continue;
      const l = lineOf(r, road); let off = Infinity, at = 0, u = 0, px = 0, py = 0, total = 0, before = 0;
      for (let i = 3; i < l.length; i += 3) {
        const ax = (l[i - 3]! - x) * kx, ay = (l[i - 2]! - y) * K, bx = (l[i]! - x) * kx, by = (l[i + 1]! - y) * K, ex = bx - ax, ey = by - ay, q = ex * ex + ey * ey, s = q ? Math.max(0, Math.min(1, -(ax * ex + ay * ey) / q)) : 0, nx = ax + ex * s, ny = ay + ey * s, d = Math.hypot(nx, ny), len = Math.sqrt(q);
        if (d < off) { off = d; at = total; u = s * len; px = nx; py = ny; } total += len;
      }
      before = at + u; if (off > best + more) continue; best = Math.min(best, off); all.push({ road, along: total ? before / total : 0, metres: before, at: [x + px / kx, y + py / K], off });
    }
  }
  return all.filter((o) => o.off <= best + more).sort((a, b) => a.off - b.off);
}

/** A way, as the roads it takes in order. The first may be begun part of the way along, and the last left before its end. */
export interface Way { roads: number[]; from: number; to: number; cost: number }
/** Where a way begins, or carries on from: going along a road from somewhere on it, having cost so much. */
export interface Start { road: number; along: number; cost: number }
/** The other way along, from the same place. */
export const about = (r: Roads, o: { road: number; along: number }) => ({ road: r.twin[o.road]!, along: 1 - o.along });

/** Reused from one search to the next, as making them afresh takes longer than looking. */
export class Finder {
  g: Ground; cost: Float64Array; before: Int32Array; #q = new Queue(); #touched: number[] = []; looked = 0;
  constructor(g: Ground) { this.g = g; this.cost = new Float64Array(g.r.roads).fill(Infinity); this.before = new Int32Array(g.r.roads).fill(-1); }
  #clear() { for (const i of this.#touched) { this.cost[i] = Infinity; this.before[i] = -1; } this.#touched.length = 0; this.#q.clear(); }

  /** The best way from any of `starts` to `to`, arriving each way along its road (as it's drawn, then the other way). Null where there's no way.
   * A second way of arriving is only looked for until it would cost `ROUND` more than the first: it'd be as good to turn round. `extra`: what a road costs besides, for one that's to be kept off. */
  find(starts: Start[], to: On, extra?: (road: number) => number): (Way | null)[] {
    this.#clear(); const { r, cost } = this.g, q = this.#q, dist = this.cost, before = this.before, ends = [{ road: to.road, along: to.along }, about(r, to)], got: { cost: number; last: number; from: number }[] = [{ cost: Infinity, last: -1, from: 0 }, { cost: Infinity, last: -1, from: 0 }];
    const goal = to.at, kx = Math.cos(goal[1] * 1e-6 * Math.PI / 180) * K * .998, least = (node: number) => { const x = (r.lon[node]! - goal[0]) * kx, y = (r.lat[node]! - goal[1]) * K * .998; return Math.sqrt(x * x + y * y) * .95; }, of = (road: number) => cost[road]! + (extra ? extra(road) : 0);
    const begun = new Map<number, { from: number; cost: number }>();
    for (const s of starts) {
      if (s.road < 0 || cost[s.road] === Infinity) continue; const c = of(s.road);
      for (const [i, e] of ends.entries()) if (e.road === s.road && e.along >= s.along && s.cost + c * (e.along - s.along) < got[i]!.cost) got[i] = { cost: s.cost + c * (e.along - s.along), last: -1, from: s.along };
      const d = s.cost + c * (1 - s.along); if (d >= dist[s.road]! || r.to[s.road]! < 0) continue; dist[s.road] = d; before[s.road] = -2; begun.set(s.road, { from: s.along, cost: s.cost }); this.#touched.push(s.road); q.push(d + least(r.to[s.road]!), s.road);
    }
    this.looked = 0; const enough = () => { const [a, b] = got; const lo = Math.min(a!.cost, b!.cost); return Math.max(Math.min(a!.cost, lo + ROUND), Math.min(b!.cost, lo + ROUND)); };
    while (q.size) {
      const road = q.pop(); if (q.least >= enough()) break; const node = r.to[road]!, d = dist[road]!; if (q.least > d + least(node) + 1e-3) continue; this.looked++; const by = r.twin[road]!;
      for (let on = r.first[node]!, end = r.first[node + 1]!; on < end; on++) {
        if (on === by || cost[on] === Infinity || r.bans.size && banned(r, by, on)) continue; const c = of(on), t = d + turnCost(this.g, road, by, on, node);
        for (let i = 0; i < 2; i++) { const e = ends[i]!; if (e.road === on && t + c * e.along < got[i]!.cost) got[i] = { cost: t + c * e.along, last: road, from: 0 }; }
        const n = t + c; if (n >= dist[on]!) continue; const next = r.to[on]!; if (next < 0) continue; if (dist[on] === Infinity) this.#touched.push(on); dist[on] = n; before[on] = road; begun.delete(on); q.push(n + least(next), on);
      }
    }
    return got.map((x, i): Way | null => {
      if (x.cost === Infinity) return null; const roads = [ends[i]!.road]; let from = x.from; for (let p = x.last; p >= 0; p = before[p]!) { roads.push(p); if (before[p] === -2) { from = begun.get(p)?.from ?? 0; break; } } return { roads: roads.reverse(), from, to: ends[i]!.along, cost: x.cost };
    });
  }
}

/** Every road that can be reached from a place (or, `home`, that a place can be reached from), as far as `most` metres: what it costs, how long the way is, how it's reached,
 * and `sum`, of anything else that's added up along it. */
export interface Tree { cost: Float32Array; metres: Float32Array; before: Int32Array; order: Int32Array; count: number }
export function treeFrom(g: Ground, starts: Start[], most: number, o: { home?: boolean; extra?: (road: number) => number; keep?: Tree } = {}): Tree {
  const { r, cost } = g, { home = false, extra } = o, n = r.roads, t: Tree = o.keep ?? { cost: new Float32Array(n), metres: new Float32Array(n), before: new Int32Array(n), order: new Int32Array(n), count: 0 }; t.cost.fill(Infinity); t.before.fill(-1); t.count = 0; const q = new Queue(), done = new Uint8Array(n);
  // (home, everything's the other way about: a road is known by the way back along it, and it's the way back that's to be ridden)
  const ride = (road: number) => home ? r.twin[road]! : road, of = (road: number) => { const x = ride(road); return x < 0 ? Infinity : cost[x]! + (extra ? extra(x) : 0); };
  for (const s of starts) { const d = s.cost + of(s.road) * (1 - s.along); if (!(d < t.cost[s.road]!) || r.to[s.road]! < 0) continue; t.cost[s.road] = d; t.metres[s.road] = r.metres[s.road]! * (1 - s.along); t.before[s.road] = -2; q.push(d, s.road); }
  while (q.size) {
    const road = q.pop(); if (done[road]) continue; done[road] = 1; t.order[t.count++] = road; const node = r.to[road]!, d = t.cost[road]!, m = t.metres[road]!, by = r.twin[road]!;
    for (let on = r.first[node]!, end = r.first[node + 1]!; on < end; on++) {
      if (on === by || done[on]) continue; const c = of(on); if (c === Infinity) continue; const back = r.twin[on]!; if (r.bans.size && (home ? banned(r, on, by) : banned(r, by, on))) continue; const metres = m + r.metres[on]!; if (metres > most || r.to[on]! < 0) continue;
      const next = d + c + (home ? turnCost(g, back, on, by, node) : turnCost(g, road, by, on, node)); if (next < t.cost[on]!) { t.cost[on] = next; t.metres[on] = metres; t.before[on] = road; q.push(next, on); }
    }
  }
  return t;
}
/** The roads a tree takes to get to one, in the order they'd be ridden. */
export function pathTo(r: Roads, t: Tree, road: number, home = false): number[] { const out: number[] = []; for (let p = road; p >= 0; p = t.before[p]!) out.push(home ? r.twin[p]! : p); return home ? out : out.reverse(); }
export { fromOf };
