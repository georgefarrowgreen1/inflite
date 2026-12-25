// The best way through places, in order. Each is arrived at both ways along its road, and which to use is settled by all of the way after it, not only by getting there.
import { metresBetween, type LonLat } from '../lonlat.ts';
import type { Riding } from '../roads.ts';
import { look, type Atlas } from './cells.ts';
import { draw, type Drawn } from './drawn.ts';
import { LOOPS, MOST, TooMany, WAYS, around, farFrom, nearby, open, put, type Here, type Near } from './ground.ts';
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

export async function drawThrough(atlas: Atlas, g: Here, ways: Way[], on: On[]): Promise<Through> {
  await look(atlas, g.r, ways.flatMap((w) => w.roads)); const stops = [0], drawn = draw(g.r, g.c, g.kinds, ways, (point) => stops.push(point)); return { ...drawn, stops, off: on.map((o) => o.off) };
}

/** `near`: how far a place may be from a road. */
export async function through(atlas: Atlas, places: LonLat[], r: Riding, near: number): Promise<Through | Lost> {
  const by = await nearby(atlas, places, r, near), none = by.findIndex((x) => !x.length); if (none >= 0) return { lost: 'road', place: none }; let lost: Lost = { lost: 'way', place: places.length - 1 }, before = 0;
  // Wide enough for a way round most things; then, when there's none, wide enough for a way round an estuary, and then a long one.
  for (const wide of [1, 3, 10]) {
    // (as many places at once as there's room for the map of)
    const groups: { from: number; to: number; reach: number }[] = []; let size = 0;
    for (let from = 0; from < places.length - 1;) {
      let to = from + 1, reach = 0, n = 0; for (let next = to; next < places.length; next++) { const line = places.slice(from, next + 1), longest = Math.max(...line.slice(1).map((p, i) => metresBetween(line[i]!, p))), wants = Math.min(32e3, Math.max(5e3, longest * .3)) * wide, some = around(line, wants).length; if (next > to && some > MOST / 2) break; to = next; reach = wants; n = some; } groups.push({ from, to, reach }); size += n; from = to;
    }
    if (size === before) break; before = size; const out: Through = { coords: [], rows: [], turns: [], stops: [], off: [] }; let failed = false;
    for (const { from, to, reach } of groups) {
      const d = await stretch(atlas, places.slice(from, to + 1), by.slice(from, to + 1), r, reach, wide > 1 ? ROUND_IT : THROUGH); if ('none' in d) { lost = { lost: 'way', place: from + d.none }; failed = true; break; }
      const same = out.coords.length > 0 && metresBetween(out.coords.at(-1)!, d.coords[0]!) < 1, base = out.coords.length - (same ? 1 : 0);
      out.coords.push(...d.coords.slice(same ? 1 : 0)); out.rows.push(...d.rows); out.turns.push(...d.turns.map(([i, way]): Drawn['turns'][number] => [i + base, way])); out.stops.push(...d.stops.slice(from ? 1 : 0).map((i) => i + base)); out.off.push(...d.off.slice(from ? 1 : 0));
    }
    if (!failed) return out;
  }
  return lost;
}
/** One of those groups. (by itself, so that its map's let go of before the next one's opened) */
async function stretch(atlas: Atlas, places: LonLat[], by: Near[][], r: Riding, reach: number, steps: typeof THROUGH): Promise<Through | { none: number }> {
  const g = await room(atlas, places, by, r, reach, steps), on = put(g, by) as On[], ways = best(g, on); if (!('none' in ways)) return drawThrough(atlas, g, ways, on);
  const again = put(g, by, true); if (!again.every((x) => x)) return ways; const other = best(g, again as On[]); return 'none' in other ? ways : drawThrough(atlas, g, other, again as On[]);
}
/** The map between some places, as wide as asked for, or as wide as there's room for. The first to go is the streets of the towns on the way, then what's furthest off, and then the lanes. */
const THROUGH: (readonly [part: number, less: 0 | 1 | 2])[] = [[1, 0], [1, 1], [.5, 1], [1, 2], [.5, 2], [.12, 1]], /** …when there was no way: an estuary to go round matters more than the lanes */ ROUND_IT: typeof THROUGH = [[1, 0], [1, 1], [1, 2], [.5, 2], [1 / 3, 2], [.2, 2], [.12, 1]];
async function room(atlas: Atlas, places: LonLat[], by: Near[][], r: Riding, reach: number, steps: typeof THROUGH): Promise<Here> {
  const far = farFrom(places); for (const [part, less] of steps) { const most = Math.max(2.5e3, reach * part), cells = around(places, most); if (part > .15 && cells.length > MOST * (less + 1) / 2) continue; try { return await open(atlas, cells, r, by, part === 1 ? undefined : (lon, lat) => far(lon, lat) < most, false, { places, less }, less === 2 ? WAYS : LOOPS); } catch (e) { if (!(e instanceof TooMany)) throw e; } } throw new TooMany();
}
