// What's asked for next, from what's been drawn (1.0's own checks: fitroutechoices, fitroutequality, and the one for one of 1.0's planner and the next).
import test from 'node:test'; import assert from 'node:assert/strict';
import { qualityOf } from '../src/choose.ts'; import { DEGREE, across, destination, loopOf, measured, type LonLat } from '../src/lonlat.ts'; import { connectorPoints, excursionPoints, junctionPoints, lanePoints, networkPoints, terrainPoints, type Drawn } from '../src/network.ts'; import { roadsOf, type Feature } from '../src/roads.ts';
import { TRACK, drawn, home, loop, type Rows } from './stand.ts';

const want = { start: home, metres: 33000, by: 'gravel' as const, rough: false, seed: 1 }, roads = (rows: Rows) => roadsOf(drawn([], rows) as unknown as Feature, 'gravel')!, bigger = (n: number) => loop.coords.map(([x, y, z]): LonLat => [home[0] + (x - home[0]) * n, home[1] + (y - home[1]) * n, z]);
const near: Drawn[] = [1.2, 1.3].map((n) => ({ track: loopOf(home, bigger(n))!, roads: roads([[loop.metres, TRACK]]) }));
const ready = (points: LonLat[], start = home) => { assert.deepEqual(points[0], start); assert.deepEqual(points.at(-1), start); assert.ok(points.length >= 5 && points.length <= 10, `${points.length}`); for (const [i, p] of points.entries()) { assert.equal(p.length, 2); if (i) assert.notDeepEqual(p, points[i - 1]); } };

test('the way out of one and the way back of another, all of it on roads that were drawn', () => {
  const on = new Set(near.flatMap(({ track }) => track.coords.map((p) => `${p[0]},${p[1]}`))), got = networkPoints(near, want); assert.ok(got.length && got.length <= 3); for (const p of got) { ready(p); assert.ok(p.slice(1, -1).every((x) => on.has(x.join(',')))); }
  assert.deepEqual(networkPoints([], want), []); assert.deepEqual(terrainPoints({ track: near[0]!.track, roads: roads([[loop.metres, 'highway=track']]) }, want), []);
});
test('a long stretch of gravel is kept, with the rest round one side or the other', () => { const got = terrainPoints({ track: near[0]!.track, roads: roads([[18000, 'highway=residential surface=asphalt'], [4000, TRACK], [loop.metres - 22000, 'highway=residential surface=asphalt']]) }, want); assert.ok(got.length); for (const x of got) { ready(x.points); assert.ok(Number.isFinite(x.priority)); } });
test('one that’s too long has one part of it made shorter', () => { const p = connectorPoints(near, near, want); assert.ok(p); ready(p); assert.equal(connectorPoints([], near, want), null); });
test('a trip out and back is left out, and the rest held where it was', () => {
  const start: LonLat = [.847, 52.682], at = (x: number, y: number): LonLat => [start[0] + x / across(start[1]), start[1] + y / DEGREE, 25], corners: [number, number][] = [[0, 0], [10000, 0], [10000, 10000], [0, 10000], [0, 0]], box: LonLat[] = []; for (let i = 1; i < 5; i++) for (let n = 0; n < 20; n++) box.push(at(corners[i - 1]![0] + (corners[i]![0] - corners[i - 1]![0]) * n / 20, corners[i - 1]![1] + (corners[i]![1] - corners[i - 1]![1]) * n / 20)); box.push(at(0, 0));
  const coords = [...box.slice(0, 21), ...([[10200, 0], [10340, 0], [10366, 20], [10350, 45], [10327, 20], [10200, 0], [10000, 0]] as const).map(([x, y]) => at(x, y)), ...box.slice(21)], q = qualityOf(coords).excursion!, points = excursionPoints({ start, coords, ...measured(coords) }, q, { ...want, start, metres: 40000, by: 'road' }); assert.ok(points); ready(points, start); assert.ok(points.slice(1, -1).every(([lon]) => lon <= at(10000, 0)[0] + 1e-6));
  assert.equal(excursionPoints({ start, coords, ...measured(coords) }, q, { ...want, start, metres: 80000 }), null, 'it wouldn’t be the right length without it');
});
test('a lane the router knows of is gone along whole, the way that’s allowed', () => {
  const points = [destination(home, 8400, 112), destination(home, 8600, 119), destination(home, 8900, 126)], go = (directions: number) => lanePoints([{ points, metres: 2400, directions }], want, 137.508); const back = go(2)!; ready(back); assert.deepEqual(back.slice(2, 5), points.toReversed()); assert.deepEqual(go(1)!.slice(2, 5), points);
  for (const bad of [null, {}, 7, { points, metres: 2400, directions: 4 }, { points: points.slice(1), metres: 2400, directions: 1 }, { points, metres: 90, directions: 1 }, { points, metres: 20000, directions: 1 }, { points: [['a', 1], ...points.slice(1)], metres: 2400, directions: 1 }]) assert.equal(lanePoints([bad], want, 0), null);
});
test('one loop’s part is swapped for another’s between two places they share, and never for one that’s closed', () => {
  const start: LonLat = [.847, 52.682], w = { ...want, start, metres: 20700 }, at = (x: number, y: number): LonLat => [Number((start[0] + x / across(start[1])).toFixed(6)), Number((start[1] + y / DEGREE).toFixed(6))];
  const line = (...c: [number, number][]): LonLat[] => [at(...c[0]!), ...c.slice(1).flatMap(([x, y], i) => { const [px, py] = c[i]!; return [.25, .5, .75, 1].map((t) => at(px + (x - px) * t, py + (y - py) * t)); })], left: [number, number] = [4000, 0], right: [number, number] = [4000, 5500], out = line([0, 0], [0, -1000], left), back = line(right, [0, 6000], [0, 0]), other = line(left, [4800, 1500], [4800, 4000], right), paved = 'highway=unclassified surface=asphalt';
  const of = (...parts: [LonLat[], string][]): Drawn => { const coords = parts.flatMap(([c], i) => i ? c.slice(1) : c); return { track: loopOf(start, coords)!, roads: roads(parts.map(([c, tags]) => [measured(c).metres, tags])) }; }, a = of([out, paved], [line(left, right), paved], [back, paved]), b = of([line([0, 0], left), paved], [other, TRACK], [line(right, [0, 0]), paved]);
  const points = junctionPoints([a, b], w); assert.ok(points); ready(points, start); assert.ok(points.some((p) => other.slice(1, -1).some((c) => String(c) === String(p)))); assert.equal(junctionPoints([a, { ...b, roads: { ...b.roads!, blocked: 1 } }], w), null);
});
