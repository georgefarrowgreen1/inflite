// A way, as it's answered with: its line and heights, what each road along it is, and where to turn.
import type { Way as Turning } from '@inflite/fit/route/route.ts';
import type { LonLat } from '../lonlat.ts';
import { ROUNDABOUT, homeOf, lineOf, type Roads } from './cells.ts';
import type { Costs } from './costs.ts';
import type { Way } from './search.ts';

/** `rows`: metres, and what that much of it is, in the map's words. `turns`: which point of the line, and which way there. */
export interface Drawn { coords: LonLat[]; rows: [metres: number, said: string][]; turns: [point: number, way: Turning][] }
const degrees = (n: number) => { const d = (n & 255) * 360 / 256; return d > 180 ? d - 360 : d; };
/** A turn is one from here, sharp from here, and going back from here. Less than STRAIGHT is only told where another road could be taken for the way on. */
const TURN = 40, SHARP = 125, BACK = 168, STRAIGHT = 18, LIKE = 32;

/** What to be told at the junction between two roads, if anything: a bend isn't a turn, so there's something only where there's another road to take. */
export function turnAt(r: Roads, c: Costs, came: number, onto: number): Turning | null {
  const node = r.to[came]!, by = r.twin[came]!; if (onto === by) return 'back'; const round = degrees(r.leave[onto]! - r.arrive[came]!), much = Math.abs(round), side = round < 0 ? 'left' : 'right', rank = c.rank[r.kind[onto]!]!, others: { round: number; rank: number }[] = [];
  const forks = r.drawn?.forks.get(node), not = forks ? [by, onto].map((x) => x < 0 ? -1 : homeOf(r, x).road) : []; if (forks) for (const f of forks) { if (!not.includes(f.road)) others.push({ round: degrees(f.leave - r.arrive[came]!), rank: c.rank[f.kind]! }); }
  else for (let on = r.first[node]!; on < r.first[node + 1]!; on++) if (on !== by && on !== onto) others.push({ round: degrees(r.leave[on]! - r.arrive[came]!), rank: c.rank[r.kind[on]!]! }); if (!others.length) return null;
  if (much >= BACK) return 'back'; if (much >= SHARP) return `sharp-${side}`; if (much >= TURN) return side;
  // (nearly straight on: said when something else is as straight, or straighter, and isn't only a track off a road)
  const rival = others.filter((x) => Math.abs(x.round) < 75 && x.rank + 2 > rank && Math.abs(Math.abs(x.round) - much) < LIKE && (Math.abs(x.round) < much + 12 || x.rank > rank)); if (!rival.length) return null;
  const nearest = rival.reduce((a, b) => Math.abs(a.round) < Math.abs(b.round) ? a : b); if (much < STRAIGHT && Math.abs(nearest.round) > much + 12 && nearest.rank <= rank) return null; return `slight-${round > nearest.round ? 'right' : 'left'}`;
}

/** `stop`: told which point of the line each way ends at. */
export function draw(r: Roads, c: Costs, kinds: string[], ways: Way[], stop?: (point: number) => void): Drawn {
  const coords: LonLat[] = [], rows: Drawn['rows'] = [], turns: Drawn['turns'] = []; let last = -1, entered = -1;
  const put = (lon: number, lat: number, up: number) => { const p: LonLat = [Math.round(lon) / 1e6, Math.round(lat) / 1e6, Math.round(up) / 10], was = coords.at(-1); if (was && was[0] === p[0] && was[1] === p[1]) return; coords.push(p); };
  for (const way of ways) { for (const [i, road] of way.roads.entries()) {
    const l = lineOf(r, road), from = i ? 0 : way.from, to = i === way.roads.length - 1 ? way.to : 1, same = last === road && !i, metres = r.metres[road]! * Math.max(0, to - from), here = Math.max(0, coords.length - 1);
    if (last >= 0 && !same) {
      if (r.twin[last] === road) turns.push([here, 'back']);
      else { const on = (r.flags[road]! & ROUNDABOUT) !== 0, was = (r.flags[last]! & ROUNDABOUT) !== 0; if (on && !was) entered = here; else if (!on && was) { if (entered >= 0) turns.push([entered, 'roundabout']); entered = -1; } else if (!on) { const t = turnAt(r, c, last, road); if (t) turns.push([here, t]); } }
    }
    last = road; if (metres > 0) { const said = kinds[r.kind[road]!]!, row = rows.at(-1); if (row?.[1] === said) row[0] += metres; else rows.push([metres, said]); }
    // its line, less what's before `from` and after `to`
    const n = l.length / 3, kx = Math.cos(l[1]! * 1e-6 * Math.PI / 180), at = [0]; for (let k = 1; k < n; k++) at.push(at[k - 1]! + Math.hypot((l[k * 3]! - l[k * 3 - 3]!) * kx, l[k * 3 + 1]! - l[k * 3 - 2]!)); const all = at[n - 1]! || 1, a = from * all, b = to * all;
    const point = (d: number) => { let k = 1; while (k < n - 1 && at[k]! < d) k++; const s = at[k]! - at[k - 1]!, f = s ? Math.max(0, Math.min(1, (d - at[k - 1]!) / s)) : 0, of = (j: number) => l[(k - 1) * 3 + j]! + (l[k * 3 + j]! - l[(k - 1) * 3 + j]!) * f; put(of(0), of(1), of(2)); };
    point(a); for (let k = 0; k < n; k++) if (at[k]! > a && at[k]! < b) put(l[k * 3]!, l[k * 3 + 1]!, l[k * 3 + 2]!); point(b);
  } stop?.(Math.max(0, coords.length - 1)); }
  if (entered >= 0 && coords.length) turns.push([entered, 'roundabout']); for (const t of turns) t[0] = Math.min(t[0], coords.length - 1); return { coords, rows, turns };
}
