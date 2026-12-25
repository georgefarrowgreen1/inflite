// Loops of about a length, made from the roads themselves. Everywhere that can be reached from the start is found once, and everywhere that the start can be reached from.
// Then from each of some good places a third of the way round (`turn`), everywhere that can be reached from there: and so for every junction in reach it's known
// at once how long and how good the loop is that goes to it by there and then home. The best of those are drawn, and measured as anybody's would be.
import { DEGREE, across } from '../lonlat.ts';
import { Finder, about, pathTo, treeFrom, turnCost, type On, type Start, type Tree, type Way } from './search.ts';
import type { Here } from './ground.ts';

export interface Round { way: Way; metres: number; twice: number; score: number; bearing: number }
/** How many ways out to try, how near the length asked for to look first, and how far off is the furthest that's any use. */
const SIDES = 9, CLOSE = .03, FURTHEST = .095, /** a metre that's ridden twice costs this many more */ TWICE = 3;
const wander = (seed: number, x: number, y: number) => { let h = Math.imul(seed ^ 0x9e3779b1, 0x85ebca6b) ^ Math.imul(x, 0xc2b2ae35) ^ Math.imul(y, 0x27d4eb2f); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); return ((h ^ (h >>> 12)) >>> 0) / 2 ** 32; };

/** `seed`: 0 for the best there are, and any other number for others. */
export function rounds(g: Here, at: On, target: number, seed: number): Round[] {
  const { r, cost } = g, k = across(at.at[1] / 1e6) / 1e6, up = DEGREE / 1e6, xs = new Float32Array(r.nodes), ys = new Float32Array(r.nodes); for (let i = 0; i < r.nodes; i++) { xs[i] = (r.lon[i]! - at.at[0]) * k; ys[i] = (r.lat[i]! - at.at[1]) * up; }
  const same = (road: number) => { const t = r.twin[road]!; return t >= 0 && t < road ? t : road; };
  // (asked again, each stretch of country is a little better or worse than it was, by chance, so that other loops come out best)
  const luck = seed ? new Float32Array(r.roads) : null; if (luck) for (let n = 0; n < r.nodes; n++) { const w = wander(seed, Math.round(r.lon[n]! / 9000), Math.round(r.lat[n]! / 6000)) * 1.1; for (let e = r.first[n]!; e < r.first[n + 1]!; e++) luck[e] = cost[e] === Infinity ? 0 : cost[e]! * w; } const chance = luck ? (road: number) => luck[road]! : undefined;
  const starts: Start[] = [{ road: at.road, along: at.along, cost: 0 }, { ...about(r, at), cost: 0 }].filter((s) => s.road >= 0), out = treeFrom(g, starts, target * .46, { extra: chance }), home = treeFrom(g, starts, target * .56, { home: true, extra: chance });

  // Places to turn at: the best in each direction, about a third of the way round.
  const picks: { road: number; score: number; bearing: number }[] = []; const twist = seed * 137.508 % 360;
  for (let i = 0; i < out.count; i++) {
    const road = out.order[i]!, m = out.metres[road]!; if (m < target * .2 || m > target * .42) continue; const node = r.to[road]!, x = xs[node]!, y = ys[node]!, crow = Math.hypot(x, y); if (crow < m * .45) continue;
    const bearing = (Math.atan2(x, y) * 180 / Math.PI + 720 - twist) % 360, side = Math.floor(bearing / 360 * SIDES), score = out.cost[road]! / m + Math.abs(m / target - .32) * 1.2 - .35 * crow / m, had = picks[side]; if (!had || score < had.score) picks[side] = { road, score, bearing };
  }
  // (asked again, it's mostly those one way: another way each time)
  const some = picks.filter((x) => x), those = seed ? some.filter((x) => x.bearing < 100 || x.bearing > 260) : some;
  const marks = new Uint8Array(r.roads), shared = new Float32Array(r.roads), found: Round[] = [], finder = new Finder(g), whole = r.metres[at.road]!; let keep: Tree | undefined, stamp = 0;
  for (const pick of those.length > 1 ? those : some) {
    stamp++; const first = pathTo(r, out, pick.road), long = out.metres[pick.road]!, paid = out.cost[pick.road]!; for (const road of first) marks[same(road)] = stamp; const used = (road: number) => marks[same(road)] === stamp;
    const t: Tree = keep = treeFrom(g, [{ road: pick.road, along: 1, cost: 0 }], target * .56, { extra: (road) => (used(road) ? cost[road]! * TWICE : 0) + (luck ? luck[road]! : 0), ...(keep && { keep }) });
    // how much of the way home from each place is along the way out
    for (let i = 0; i < home.count; i++) { const road = home.order[i]!, b = home.before[road]!; shared[road] = (b >= 0 ? shared[b]! : 0) + (used(road) ? r.metres[road]! : 0); }
    const ax = xs[r.to[pick.road]!]!, ay = ys[r.to[pick.road]!]!, tops = new Map<number, { score: number; road: number; on: number; metres: number }>(), block = target / 14;
    for (const within of [CLOSE, FURTHEST]) {
      for (let i = 0; i < t.count; i++) {
        const road = t.order[i]!, m = long + t.metres[road]!; if (m < target * .5) continue; const node = r.to[road]!, x = xs[node]!, y = ys[node]!, area = Math.abs(ax * y - ay * x) / 2 / (target * target);
        for (let on = r.first[node]!; on < r.first[node + 1]!; on++) {
          if (on === r.twin[road]) continue; const back = r.twin[on]!; if (back < 0) continue; const h = home.cost[back]!; if (h === Infinity) continue; const metres = m + home.metres[back]!, error = Math.abs(metres - target) / target; if (error > within) continue;
          const score = (paid + t.cost[road]! + h + turnCost(g, road, r.twin[road]!, on, node)) / metres + 4 * shared[back]! / metres + 1.5 * error + .9 * Math.max(0, 1 - area / .025), key = Math.round(x / block) * 4096 + Math.round(y / block), had = tops.get(key); if (!had || score < had.score) tops.set(key, { score, road, on, metres });
        }
      }
      if (tops.size >= 3) break;
    }
    // The best few are put together, and what they really ride twice is counted. The way home is then looked for again, keeping off the rest.
    const made: Round[] = []; for (const one of [...tops.values()].sort((a, b) => a.score - b.score).slice(0, 10)) {
      const middle = pathTo(r, t, one.road).slice(1), last = pathTo(r, home, r.twin[one.on]!, true), round = finish([...first, ...middle, ...last], pick.bearing); if (round) made.push(round);
    }
    made.sort((a, b) => a.score - b.score); for (const one of made.slice(0, 3)) {
      found.push(one); const roads = one.way.roads, meet = roads.length - 1 - Math.floor(roads.length * .33), ridden = new Set(roads.slice(0, meet + 1).map(same)), again = finder.find([{ road: roads[meet]!, along: 1, cost: 0 }], at, (road) => ridden.has(same(road)) ? cost[road]! * TWICE : 0).filter((x): x is Way => !!x).sort((a, b) => a.cost - b.cost)[0];
      if (again) { const round = finish([...roads.slice(0, meet + 1), ...again.roads.slice(again.roads[0] === roads[meet] ? 1 : 0)], pick.bearing); if (round && round.score < one.score) found.push(round); }
    }
  }
  return found.sort((a, b) => a.score - b.score);

  /** Roads as one way round, measured. Null for one that isn't: too far from the length, or that goes back on itself in the middle. */
  function finish(roads: number[], bearing: number): Round | null {
    if (roads.length < 3) return null; const begin = roads[0] === at.road ? at.along : 1 - at.along, last = roads.at(-1)!, end = last === at.road ? at.along : 1 - at.along; if (same(last) !== same(at.road) || same(roads[0]!) !== same(at.road)) return null;
    let metres = 0, paid = 0, twice = 0; const seen = new Set<number>(); for (const [i, road] of roads.entries()) { if (i && road === r.twin[roads[i - 1]!]) return null; const part = i === 0 ? 1 - begin : i === roads.length - 1 ? end : 1, m = r.metres[road]! * part, id = same(road); metres += m; paid += (cost[road]! + (luck ? luck[road]! : 0)) * part; if (i && i < roads.length - 1 && seen.has(id)) twice += m; seen.add(id); }
    if (roads[0] === r.twin[last]) twice += Math.min(1 - begin, end) * whole; const error = Math.abs(metres - target) / target; if (error > FURTHEST || paid === Infinity) return null;
    return { way: { roads, from: begin, to: end, cost: paid }, metres, twice, score: paid / metres + 5 * twice / metres + 1.5 * error, bearing };
  }
}
