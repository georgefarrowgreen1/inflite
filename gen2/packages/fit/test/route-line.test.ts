// A line: kept, measured, thinned and refused.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import * as fit from '../src/index.ts'; import { NotARoute, clean, sure } from '../src/route/check.ts'; import { climbOf } from '../src/route/climb.ts'; import { mainRoads, shares, tidyBusy, tidyGround } from '../src/route/ground.ts';
import { alongs, apart, at, bearing, decode, encode, evenly, fewer, flat, keepable, lengthOf, simpler, type Line, type Point } from '../src/route/line.ts'; import { otherWay, routeOf, wayOf, type Ground, type RouteWay } from '../src/route/route.ts';

const loop = JSON.parse(readFileSync(new URL('./loop.json', import.meta.url), 'utf8')) as { metres: number; ascent: number; coords: [number, number, number][] }, LOOP: Line = loop.coords.map(([lon, lat]) => [lat, lon]), HEIGHTS = loop.coords.map((c) => c[2]);
/** North from here, a point each `every` metres. */
const north = (metres: number, every = 100, from: Point = [51, -1]): Line => Array.from({ length: Math.round(metres / every) + 1 }, (_, i) => [from[0] + i * every / 111194.93, from[1]]);
/** How far a point is from the nearest part of a line. */
const off = (line: Line, p: Point) => { let best = Infinity; for (let i = 1; i < line.length; i++) { const [x, y] = flat(p, line[i - 1]!), [u, v] = flat(p, line[i]!), l = (u - x) ** 2 + (v - y) ** 2, t = l ? Math.min(1, Math.max(0, -(x * (u - x) + y * (v - y)) / l)) : 0; best = Math.min(best, Math.hypot(x + t * (u - x), y + t * (v - y))); } return best; };
const why = (f: () => unknown) => { try { f(); } catch (e) { assert.ok(e instanceof NotARoute); return [e.is, e.message, e.metres === undefined ? undefined : Math.round(e.metres)]; } return assert.fail('it was let through'); };

test('there and back at five places, to about a metre', () => {
  assert.equal(encode([[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]), '_p~iF~ps|U_ulLnnqC_mqNvxq`@', 'the one in Google’s own words');
  for (const line of [LOOP, north(500), [[-33.9, 18.4], [-33.8, 18.5]], [[0, 0], [0, .001]]] as Line[]) { const back = decode(encode(line)); assert.equal(back.length, line.length); for (const [i, p] of back.entries()) assert.ok(apart(p, line[i]!) < 1); assert.equal(encode(back), encode(line)); }
  assert.deepEqual(decode(encode([[51.5, -.1]])), [[51.5, -.1]]); assert.equal(encode([]), ''); assert.deepEqual(decode(''), []);
});
test('across the date line and the meridian it’s the short way', () => {
  const far: Line = [[-17, 179.999], [-17, -179.999]]; assert.ok(Math.abs(lengthOf(far) - 212.7) < 1); assert.deepEqual(decode(encode(far)), far); const mid = at(far, lengthOf(far) / 2); assert.ok(Math.abs(Math.abs(mid[1]) - 180) < 1e-6); assert.ok(Math.abs(bearing(far[0]!, far[1]!) - 90) < .1); assert.ok(Math.abs(at(far, 150)[1]) > 179.9);
  const home: Line = [[51.48, -.001], [51.48, .001]]; assert.ok(Math.abs(at(home, lengthOf(home) / 2)[1]) < 1e-9);
});
test('broken text is no line at all, never half of one', () => {
  for (const s of ['not a line \u0001', encode(LOOP).slice(0, -1), '~'.repeat(1000), '_p~iF', 'é', `${encode(LOOP)} `]) assert.deepEqual(decode(s), [], JSON.stringify(s.slice(0, 20)));
});
test('a line is as long as the first generation says, and a place along it is where it says', () => {
  assert.equal(Math.round(lengthOf(LOOP)), loop.metres); for (const i of [1, 400, 900]) assert.ok(Math.abs(apart(LOOP[i - 1]!, LOOP[i]!) - fit.metresBetween(loop.coords[i - 1]!, loop.coords[i]!)) < 1e-6);
  const along = alongs(LOOP); assert.equal(along.length, LOOP.length); for (const i of [0, 1, 700, LOOP.length - 1]) assert.ok(apart(at(LOOP, along[i]!), LOOP[i]!) < .01); assert.deepEqual(at(LOOP, -5), LOOP[0]); assert.deepEqual(at(LOOP, 1e9), LOOP.at(-1)); assert.deepEqual(at([[1, 2]], 5), [1, 2]); assert.equal(lengthOf([]), 0);
  assert.deepEqual([[52, -1], [51, 0], [50, -1], [51, -2]].map((p) => Math.round(bearing([51, -1], p as Point))), [0, 90, 180, 270]);
  // the same place twice running is no distance, and nowhere is divided by it
  const still: Line = [[51, -1], [51, -1], [51.001, -1]]; assert.deepEqual(at(still, 0), [51, -1]); assert.ok(Math.abs(at(still, 50)[0] - 51.00045) < 1e-5);
});
test('heights are evened along it, whatever the points are like', () => {
  assert.deepEqual(evenly(north(1000, 500), [0, 50, 100], 5), [0, 25, 50, 75, 100]); assert.deepEqual(evenly([[51, -1], [51, -1]], [7, 7], 5), [7]); assert.deepEqual(evenly(north(200), [1, 2], 5), [1, 2], 'not one for each: as they are');
});
test('thinned, nothing’s further from where it was than was said, and no straight is left looking like a hole', () => {
  for (const m of [1, 5, 25]) { const few = simpler(LOOP, m); assert.ok(few.length < LOOP.length); assert.deepEqual([few[0], few.at(-1)], [LOOP[0], LOOP.at(-1)]); for (let i = 0; i < LOOP.length; i += 7) assert.ok(off(few, LOOP[i]!) <= m + 1, `${m}`); }
  const straight = simpler(north(20_000, 10), 5), along = alongs(straight); assert.ok(straight.length < 60); for (let i = 1; i < along.length; i++) assert.ok(along[i]! - along[i - 1]! <= 1100);
  // a hill on a straight road is kept, when there are heights
  const road = north(4000, 10), hill = road.map((_, i) => i === 217 ? 80 : 20); assert.ok(fewer(road, 60, hill).includes(217)); assert.equal(fewer(LOOP, 100).length <= 100, true); assert.equal(fewer(LOOP, 5000).length, LOOP.length);
});
test('a line made to be slow to thin is no slower', () => {
  const comb: Line = Array.from({ length: 200_000 }, (_, i) => [51 + i * 1e-6, -1 + (i % 2 ? 1 : -1) * i * 1e-7]), t = process.cpuUsage(); fewer(comb, 12_000); assert.ok(process.cpuUsage(t).user < 8e6);
});
test('what’s kept is under the most it may be, and the same line', () => {
  const wild: Line = Array.from({ length: 60_000 }, (_, i) => [51 + Math.sin(i / 900) * .5 + (i * 7919 % 13) * 2e-5, -1 + i * 4e-5]), s = keepable(wild); assert.ok(s.length <= 190_000 && s.length > 60_000, `${s.length}`); const back = decode(s); for (let i = 0; i < wild.length; i += 4999) assert.ok(off(back, wild[i]!) < 40); assert.equal(keepable(LOOP), encode(LOOP));
});

test('what can’t be ridden is refused, in words, and says by how much', () => {
  assert.deepEqual(why(() => sure([[51, -1]])).slice(0, 2), ['few', 'There’s no line to follow in this.']);
  assert.deepEqual(why(() => sure([...north(5000), [51.17, -1], [51.171, -1]])), ['gap', 'There’s a gap of 14 km in the middle of this.', 13903]);
  assert.deepEqual(why(() => sure(north(40, 10))), ['short', 'This is 40 m long. A route is at least 100 m.', 40]); assert.ok(clean(north(99.8, 99.8)) && clean(north(500_300, 500.3)), 'never “100 m long, at least 100 m”'); assert.match(why(() => sure(north(612_000, 2000)))[1] as string, /^This is 612 km long\. 500 km is the most/);
  for (const bad of [[91, 0], [51, 181], [NaN, 0], [51, Infinity]] as Line) assert.equal(why(() => sure([[51, -1], bad]))[0], 'place'); assert.equal(clean(north(40, 10)), null); assert.equal(clean(north(2400, 2400))!.line.length, 2);
});
test('a few heights missing are filled in, and many are nobody’s guess', () => {
  const line = north(3000), all = line.map((_, i) => i); assert.deepEqual(clean(line, all.map((h) => h === 0 || h === 14 || h === 30 ? null : h))!.heights!.filter((_, i) => i === 0 || i === 14 || i === 30), [1, 14, 29]); assert.equal(clean(line, all.map((h) => h % 4 ? h : null))!.heights, null);
  assert.equal(clean(line, all.map(() => null))!.climb, null); assert.equal(clean(line, [1, 2])!.heights, null); assert.equal(clean(line)!.climb, null); assert.equal(clean(line, all.map((h) => h === 9 ? 30_000 : h))!.heights![9], 9, 'nowhere’s that high');
});
test('one with too many points is measured whole, then thinned to what can be kept', () => {
  const line: Line = Array.from({ length: 30_000 }, (_, i) => [51 + i * 2e-5, -1 + Math.sin(i / 200) * .01]), up = line.map((_, i) => 50 + Math.sin(i / 1000) * 30), s = sure(line, up); assert.ok(s.line.length <= 12_000); assert.equal(s.heights!.length, s.line.length); assert.equal(s.distance, lengthOf(line)); assert.equal(s.climb, climbOf(up)); assert.ok(Math.abs(Math.max(...s.heights!) - 80) < 1);
});

test('surfaces and main roads fit what’s kept, and lose the shortest first', () => {
  assert.deepEqual(tidyGround([[900, 'gravel'], [0, 'paved'], [500, 'paved'], [2000, 'rough']], 1500), [[0, 'paved'], [900, 'gravel']]); assert.deepEqual(tidyGround([[300, 'gravel']], 1000), [[0, 'unknown'], [300, 'gravel']]); assert.deepEqual(tidyGround([], 1000), []);
  const many: Ground = Array.from({ length: 1200 }, (_, i) => [i * 50 + (i % 2 ? 20 : 0), i % 2 ? 'gravel' : 'paved']), few = tidyGround(many, 60_000); assert.ok(few.length <= 400 && few.length); assert.equal(few[0]![0], 0); assert.deepEqual(tidyGround(few, 60_000), few);
  assert.deepEqual(tidyBusy([[500, 900], [100, 300], [300, 400], [850, 5000]], 1000), [[100, 400], [500, 1000]]); assert.ok(tidyBusy(Array.from({ length: 500 }, (_, i) => [i * 100, i * 100 + 30]), 60_000).length <= 100); assert.deepEqual(mainRoads([[100, 400], [500, 1000]]), { all: 800, longest: 500 }); assert.deepEqual(mainRoads([]), { all: 0, longest: 0 });
  assert.deepEqual(shares([[0, 'paved'], [820, 'gravel'], [930, 'unknown']], 1000), { paved: 82, gravel: 11, rough: 0, unknown: 7 }); assert.equal(Object.values(shares([[0, 'paved'], [1, 'gravel'], [2, 'rough']], 3)).reduce((a, b) => a + b), 100); assert.equal(shares([], 1000).unknown, 100);
});

const PARTS = { title: ' Loop\u202e from\nMaya’s ', line: LOOP, heights: HEIGHTS, by: 'quiet' as const, made: 'planned' as const };
test('a route is made, kept and read the same', () => {
  const made = routeOf({ ...PARTS, through: [{ lat: 51.45, lon: -.3, label: 'Maya’s', at: 0 }, { lat: 51.36, lon: -.33, at: 14_338.4 }], ground: [[0, 'paved'], [12_000.6, 'gravel']], busy: [[300, 1400]], turns: [[900, 'left'], [120.4, 'roundabout'], [1e6, 'right']], stops: [{ lat: 51.4, lon: -.28, kind: 'cafe', label: '', at: 8000 }, { lat: 51.4, lon: -.28, kind: 'water', at: 40 }] });
  assert.equal(made.title, 'Loop from Maya’s'); const d = made.data; assert.equal(d.kind, 'route'); assert.equal(d.distance, loop.metres); assert.equal(d.climb, loop.ascent); assert.equal(d.heights!.length, 500); assert.deepEqual(d.ground, [[0, 'paved'], [12_001, 'gravel']]); assert.deepEqual(d.turns, [[120, 'roundabout'], [900, 'left']]); assert.deepEqual(d.stops, [{ lat: 51.4, lon: -.28, kind: 'water', at: 40 }, { lat: 51.4, lon: -.28, kind: 'cafe', at: 8000 }]); assert.equal(d.through![1]!.at, 14_338);
  const way = wayOf({ ...made })!; const { kind: _, ...kept } = d; assert.deepEqual({ ...way, line: encode(way.line) }, { ...kept, title: made.title }, 'all of it, and nothing else');
});
test('what isn’t known isn’t made up', () => {
  const bare = routeOf({ title: '', line: LOOP }); assert.equal(bare.title, 'Route'); assert.ok(!('climb' in bare.data) && !('heights' in bare.data) && !('by' in bare.data)); assert.deepEqual([wayOf(bare)!.climb, wayOf(bare)!.heights], [null, null]);
  const outing = routeOf({ title: 'Sunday', line: LOOP, distance: 34_000, climb: 400 }); assert.deepEqual([outing.data.distance, outing.data.climb], [34_000, 400]); assert.equal(routeOf({ title: 'x', line: LOOP, even: [10, 60, 10], distance: 32_773 }).data.climb, 50); assert.equal(routeOf({ title: 'x', line: north(300), heights: north(300).map(() => 5) }).data.heights!.length, 16); assert.equal(routeOf({ title: 'x', line: LOOP, even: [1, NaN] }).data.heights, undefined);
  const steep = routeOf({ title: 'x', line: LOOP, even: Array.from({ length: 1001 }, (_, i) => i) }).data; assert.deepEqual([steep.heights!.length, steep.heights!.at(-1), steep.climb], [500, 1000, 999], 'more than are kept: fewer of them, and to the end still');
  assert.throws(() => routeOf({ title: 'x', line: north(40, 10) }), NotARoute);
});
test('what isn’t a route, or can’t be read, is null, and one kept long ago with less is still one', () => {
  const line = encode(LOOP), of = (data: object, more: object = {}) => wayOf({ type: 'document', title: 'x', data, ...more }); for (const bad of [{ kind: 'note', line }, { kind: 'route' }, { kind: 'route', line: '' }, { kind: 'route', line: '~~~' }, { kind: 'route', line: encode([[1, 1]]) }, { kind: 'route', line: encode([[1, 1], [1, 1]]) }, { kind: 'route', line, sealed: 'x' }]) assert.equal(of(bad), null); assert.equal(of({ kind: 'route', line }, { sealed: true }), null); assert.equal(wayOf({ type: 'activity', title: 'x', data: { kind: 'route', line } }), null);
  assert.equal(of({ kind: 'route', line })!.distance, Math.round(lengthOf(decode(line)))); assert.equal(of({ kind: 'route', line, heights: [10, 80, 10] })!.climb, 70); assert.equal(of({ kind: 'route', line, heights: [10], stops: null, turns: [] })!.heights, null); assert.deepEqual(Object.keys(of({ kind: 'route', line, turns: [] })!), ['title', 'line', 'heights', 'distance', 'climb']);
});
test('the other way round, everything on it is where it was, and it has no turns', () => {
  const way: RouteWay = { title: 'Up', line: north(10_000), heights: [0, 100, 60, 200], distance: 10_000, climb: 240, ground: [[0, 'paved'], [2000, 'gravel'], [7000, 'rough']], busy: [[100, 300], [9000, 10_000]], through: [{ lat: 51, lon: -1, at: 0 }, { lat: 51.05, lon: -1 }, { lat: 51.09, lon: -1, at: 10_000 }], stops: [{ lat: 51.01, lon: -1, kind: 'pub', at: 1000 }], turns: [[500, 'left']] }, back = otherWay(way);
  assert.deepEqual(back.ground, [[0, 'rough'], [3000, 'gravel'], [8000, 'paved']]); assert.deepEqual(back.busy, [[0, 1000], [9700, 9900]]); assert.equal(back.stops![0]!.at, 9000); assert.deepEqual(back.through!.map((t) => t.at), [0, undefined, 10_000]); assert.ok(!('turns' in back)); assert.equal(back.climb, 40); assert.deepEqual(back.line[0], way.line.at(-1)); const again = otherWay(back); delete way.turns; assert.deepEqual(again, way);
  assert.equal(otherWay({ ...way, heights: null }).climb, null); assert.equal(otherWay({ title: '', line: LOOP, heights: null, distance: 1, climb: 90 }).climb, 90, 'a loop climbs as much either way');
});
