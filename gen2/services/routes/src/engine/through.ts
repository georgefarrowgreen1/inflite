// The best way through places, in order. Each is arrived at both ways along its road, and which to use is settled by all of the way after it, not only by getting there.
import { metresBetween, type LonLat } from '../lonlat.ts';
import type { Riding } from '../roads.ts';
import type { Atlas } from './cells.ts';
import { draw, type Drawn } from './drawn.ts';
import { MOST, around, open, put, type Here } from './ground.ts';
import { Finder, ROUND, about, type On, type Start, type Way } from './search.ts';

/** `road`: there's none near that place. `way`: there's none to it from the one before. */
export interface Lost { lost: 'road' | 'way'; place: number }
export interface Through extends Drawn { /** which point of the line each place is */ stops: number[]; off: number[] }
export const isLost = <T extends object>(x: T | Lost): x is Lost => 'lost' in x;

/** `ways`: one for each place after the first. */
export function best(g: Here, on: On[]): Way[] | { none: number } {
  const find = new Finder(g), legs: { way: Way; from: number }[][] = []; let starts: (Start | null)[] = [{ ...pick(on[0]!), cost: 0 }, { ...about(g.r, on[0]!), cost: 0 }];
  for (let i = 1; i < on.length; i++) {
    // (each start is followed by itself, so that it's known which way of arriving at the place before each way of arriving here came from)
    const got = starts.map((s) => s ? find.find([s], on[i]!) : [null, null]), leg: ({ way: Way; from: number } | null)[] = [0, 1].map((dir) => { const [a, b] = [got[0]![dir] ?? null, got[1]![dir] ?? null]; return !a && !b ? null : a && (!b || a.cost <= b.cost) ? { way: a, from: 0 } : { way: b!, from: 1 }; });
    if (!leg[0] && !leg[1]) return { none: i }; legs.push(leg as { way: Way; from: number }[]);
    const c = leg.map((x) => x?.way.cost ?? Infinity), ahead = [pick(on[i]!), about(g.r, on[i]!)]; starts = ahead.map((s, dir) => { const cost = Math.min(c[dir]!, c[1 - dir]! + ROUND); return Number.isFinite(cost) ? { ...s, cost } : null; });
  }
  const out: Way[] = []; let dir = -1; for (let i = legs.length - 1; i >= 0; i--) {
    const leg = legs[i]!, [a, b] = [leg[0]?.way.cost ?? Infinity, leg[1]?.way.cost ?? Infinity]; if (dir < 0) dir = a <= b ? 0 : 1; else { const mine = leg[dir]?.way.cost ?? Infinity, other = leg[1 - dir]?.way.cost ?? Infinity; if (!(mine <= other + ROUND)) dir = 1 - dir; } out.push(leg[dir]!.way); dir = leg[dir]!.from;
  }
  return out.reverse();
}
const pick = ({ road, along }: On) => ({ road, along });

export function drawThrough(g: Here, ways: Way[], on: On[]): Through {
  const stops = [0], drawn = draw(g.r, g.c, g.kinds, ways, (point) => stops.push(point)); return { ...drawn, stops, off: on.map((o) => o.off) };
}

/** `near`: how far a place may be from a road. */
export async function through(atlas: Atlas, places: LonLat[], r: Riding, near: number): Promise<Through | Lost> {
  const crow = (a: LonLat, b: LonLat) => metresBetween(a, b); let lost: Lost = { lost: 'way', place: places.length - 1 }, before = 0;
  // Wide enough for a way round most things; then, when there's none, wide enough for a way round an estuary.
  for (const wide of [1, 3]) {
    // (as many places at once as there's room for the map of)
    const groups: { from: number; to: number; cells: number[] }[] = [];
    for (let from = 0; from < places.length - 1;) {
      let to = from + 1, cells: number[] = []; for (let next = to; next < places.length; next++) { const line = places.slice(from, next + 1), longest = Math.max(...line.slice(1).map((p, i) => crow(line[i]!, p))), some = around(line, Math.min(32e3, Math.max(5e3, longest * .3)) * wide); if (next > to && some.length > MOST / 2) break; to = next; cells = some; } groups.push({ from, to, cells: cells.length > MOST ? around(places.slice(from, to + 1), 14e3) : cells }); from = to;
    }
    const total = groups.reduce((n, x) => n + x.cells.length, 0); if (total === before) break; before = total; const out: Through = { coords: [], rows: [], turns: [], stops: [], off: [] }; let failed = false;
    for (const { from, to, cells } of groups) {
      const g = await open(atlas, cells, r), some = places.slice(from, to + 1); let on = put(g, some, near), none = on.findIndex((x) => !x); if (none >= 0) return { lost: 'road', place: from + none };
      let ways = best(g, on as On[]); if ('none' in ways) { const again = put(g, some, near, true); none = again.findIndex((x) => !x); if (none < 0) { on = again; const other = best(g, on as On[]); if (!('none' in other)) ways = other; } }
      if ('none' in ways) { lost = { lost: 'way', place: from + ways.none }; failed = true; break; }
      const d = drawThrough(g, ways, on as On[]), same = out.coords.length > 0 && metresBetween(out.coords.at(-1)!, d.coords[0]!) < 1, base = out.coords.length - (same ? 1 : 0);
      out.coords.push(...d.coords.slice(same ? 1 : 0)); out.rows.push(...d.rows); out.turns.push(...d.turns.map(([i, way]): Drawn['turns'][number] => [i + base, way])); out.stops.push(...d.stops.slice(from ? 1 : 0).map((i) => i + base)); out.off.push(...d.off.slice(from ? 1 : 0));
    }
    if (!failed) return out;
  }
  return lost;
}
