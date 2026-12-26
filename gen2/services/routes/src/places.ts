// A way through places, in order. Which place is wrong is always said by where it was in what was sent.
import { Refused } from '@inflite/contract';
import { inUK } from './coverage.ts';
import type { Atlas } from './engine/cells.ts';
import { isLost, through } from './engine/ways.ts';
import { NEAR, metresBetween, six, type LonLat } from './lonlat.ts';
import { noRoad } from './loops.ts';
import { rideable, roadsOf, type Riding } from './roads.ts';
import type { Found } from './way.ts';

export interface Spot { lat: number; lon: number }
/** `i`: where it was in what was sent. */
export interface Place { p: LonLat; i: number }
const SAME = 10, FURTHEST = 300e3, no = (say: string, i?: number) => new Refused('cannot', say, { field: i === undefined ? 'points' : `points.${i}` });
export const NOT_FOR_THIS = 'Part of that isn’t right for this kind of riding. Move a place, or change the kind of roads.', OUTSIDE = 'Routes can only be planned in the United Kingdom so far.';

/** What can be told without the map. `once`: the same place twice running is one place, where otherwise it's a mistake to be told of. */
export function placesOf(spots: Spot[], once = false): Place[] {
  let all: Place[] = spots.map(({ lat, lon }, i) => ({ p: [six(lon), six(lat)], i })); const outside = all.find(({ p }) => !inUK(p)); if (outside) throw no(OUTSIDE, outside.i);
  if (once) all = all.reduce<Place[]>((kept, x) => { if (!kept.length || metresBetween(kept.at(-1)!.p, x.p) >= SAME) kept.push(x); return kept; }, []);
  let metres = 0; for (const [n, { p, i }] of all.entries()) { if (!n) continue; const d = metresBetween(all[n - 1]!.p, p); if (d < SAME) throw no('That’s the same place as the one before.', i); if ((metres += d) > FURTHEST) throw no('That’s further than 300 km. Choose somewhere closer.', i); }
  return all;
}
export async function wayThrough(atlas: Atlas, places: Place[], r: Riding): Promise<Found> {
  const got = await through(atlas, places.map((x) => x.p), r, NEAR); if (isLost(got)) { const { i } = places[got.place]!; throw got.lost === 'road' ? noRoad(i) : no('There’s no way to ride there from the place before. Move it, or change the kind of roads.', i); }
  const roads = roadsOf(got.rows, r.by); if (!rideable(roads, r)) throw no(NOT_FOR_THIS); return { coords: got.coords, roads, turns: got.turns, points: got.stops.map((at, i) => [at, Math.round(got.off[i]!)]) };
}
