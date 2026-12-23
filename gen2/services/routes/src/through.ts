// A way through places, in order. The router takes ten at a time, so it's asked in legs that share an end, and they're joined. Which place is wrong is always said
// by where it was in what was sent.
import { Refused } from '@inflite/contract';
import { askAgain, drew, failed, profileOf, type Asker } from './ask.ts';
import { inUK } from './coverage.ts';
import { NEAR, metresBetween, six, type LonLat } from './lonlat.ts';
import { noRoad } from './loops.ts';
import { rideable, roadsOf, type Riding } from './roads.ts';
import type { Found, Leg } from './way.ts';

export interface Spot { lat: number; lon: number }
/** `i`: where it was in what was sent. */
export interface Place { p: LonLat; i: number }
const TOGETHER = 10, SAME = 10, FURTHEST = 300e3;
const no = (say: string, i?: number) => new Refused('cannot', say, { field: i === undefined ? 'points' : `points.${i}` });
export const NOT_FOR_THIS = 'Part of that isn’t right for this kind of riding. Move a place, or change the kind of roads.', OUTSIDE = 'Routes can only be planned in the United Kingdom so far.';

/** What can be told without the router. `once`: the same place twice running is one place, where otherwise it's a mistake to be told of. */
export function placesOf(spots: Spot[], once = false): Place[] {
  let all: Place[] = spots.map(({ lat, lon }, i) => ({ p: [six(lon), six(lat)], i })); const outside = all.find(({ p }) => !inUK(p)); if (outside) throw no(OUTSIDE, outside.i);
  if (once) all = all.reduce<Place[]>((kept, x) => { if (!kept.length || metresBetween(kept.at(-1)!.p, x.p) >= SAME) kept.push(x); return kept; }, []);
  let metres = 0; for (const [n, { p, i }] of all.entries()) { if (!n) continue; const d = metresBetween(all[n - 1]!.p, p); if (d < SAME) throw no('That’s the same place as the one before.', i); if ((metres += d) > FURTHEST) throw no('That’s further than 300 km. Choose somewhere closer.', i); }
  return all;
}

/** Which point of the line each place is, so that the least is moved in all. Taking the nearest to each by itself could miss the first time past a place that the way comes back by. */
function match(coords: LonLat[], places: Place[]): number[] {
  const last = coords.length - 1, end = places.length - 1; for (const [x, at] of [[places[0]!, 0], [places[end]!, last]] as const) if (metresBetween(coords[at]!, x.p) > NEAR) throw noRoad(x.i);
  let costs = new Float64Array(coords.length).fill(Infinity), to = 0; costs[0] = 0; const before: Int32Array[] = [];
  for (const { p, i } of places.slice(1, -1)) {
    const next = new Float64Array(coords.length).fill(Infinity), from = new Int32Array(coords.length); let best = 0; to = -1;
    for (let j = 1; j < last; j++) { if (costs[j - 1]! < costs[best]!) best = j - 1; if (costs[best] === Infinity) continue; const off = metresBetween(coords[j]!, p); if (off > NEAR) continue; next[j] = costs[best]! + off; from[j] = best; if (to < 0 || next[j]! < next[to]!) to = j; }
    if (to < 0) throw noRoad(i); before.push(from); costs = next;
  }
  const out = [0]; out[end] = last; for (let i = before.length; i > 0; i--) { out[i] = to; to = before[i - 1]![to]!; } return out;
}

/** The first that can't be reached, when the router only says that one of them can't: by asking for half of them, then half of those. */
async function unreachable(a: Asker, places: Place[], profile: string): Promise<Refused> {
  let lo = 1, hi = places.length;
  while (hi - lo > 1) {
    const size = Math.floor((lo + hi) / 2); let got; try { got = await askAgain(a, places.slice(0, size).map((x) => x.p), profile, true); } catch (e) { if (e instanceof Refused && e.code === 'slow_down') break; throw e; }
    if (drew(got)) lo = size; else if (got.no !== 'road') break; else if (got.index !== undefined) return noRoad(places[got.index]!.i); else hi = size;
  }
  return hi - lo > 1 ? no('There’s no way to ride to one of those from the place before. Move it, or change the kind of roads.') : no('There’s no way to ride there from the place before. Move it, or change the kind of roads.', places[hi - 1]!.i);
}

export async function through(a: Asker, places: Place[], r: Riding): Promise<Found> {
  const profile = profileOf(r), legs: Leg[] = [], points: [leg: number, index: number, off: number][] = [];
  for (let i = 0; i < places.length - 1; i += TOGETHER - 1) {
    const some = places.slice(i, i + TOGETHER), got = await askAgain(a, some.map((x) => x.p), profile, true);
    if (!drew(got)) { const at = got.index === undefined ? undefined : some[got.index]!.i; if (got.no === 'outside') throw no(OUTSIDE, at); if (got.no !== 'road') throw failed(got.no); throw at === undefined ? await unreachable(a, some, profile) : noRoad(at); }
    const { coords, feature } = got, at = match(coords, some), roads = roadsOf(feature, r.by); if (roads && !rideable(roads, r)) throw no(NOT_FOR_THIS);
    for (const [n, index] of at.entries()) if (n || !i) points.push([legs.length, index, Math.round(metresBetween(coords[index]!, some[n]!.p))]); legs.push({ coords, roads, hints: feature.properties?.voicehints });
  }
  return { legs, points };
}
