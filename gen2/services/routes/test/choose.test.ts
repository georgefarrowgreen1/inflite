// 1.0's own checks of how loops are judged (fitroutechoices, fitroutequality), with nothing about them changed.
import test from 'node:test'; import assert from 'node:assert/strict';
import { choose, qualityOf, scoreOf, sharedBy, type Loop } from '../src/choose.ts'; import { DEGREE, across, destination, type LonLat } from '../src/lonlat.ts'; import { groundOf, busyOf, roadsOf, rideable, suits, type By, type Feature } from '../src/roads.ts'; import { builtUp, density } from '../src/settlements.ts';
import { NAMES, drawn, home, loop, type Rows } from './stand.ts';

const roads = (rows: Rows, by: By = 'road') => roadsOf(drawn([], rows) as unknown as Feature, by)!, all = (tags: string, by: By = 'road') => roads([[loop.metres, tags]], by);
const start: LonLat = [.847, 52.682], point = (x: number, y: number): LonLat => [start[0] + x / across(start[1]), start[1] + y / DEGREE, 25], points = (...p: [number, number][]) => p.map(([x, y]) => point(x, y));
const square = (x: number, y: number, ascent: number | null = 100): Loop => ({ start: [-.3, 51.4], coords: [[0, 0], [x, 0], [x, y], [0, y], [0, 0]].map(([dx, dy]): LonLat => [-.3 + dx! / 70000, 51.4 + dy! / DEGREE]), metres: 10000, ascent, roads: null });
const corners: [number, number][] = [[0, 0], [10000, 0], [10000, 10000], [0, 10000], [0, 0]], box: LonLat[] = [];
for (let i = 1; i < corners.length; i++) for (let n = 0; n < 20; n++) box.push(point(corners[i - 1]![0] + (corners[i]![0] - corners[i - 1]![0]) * n / 20, corners[i - 1]![1] + (corners[i]![1] - corners[i - 1]![1]) * n / 20)); box.push(point(0, 0));

test('nothing said of its roads, and nothing that can be read, is not knowing', () => { for (const p of [{}, { messages: null }, { messages: [] }, { messages: ['x'] }, { messages: [['Distance']] }, { messages: [NAMES] }, { messages: [NAMES, null, ['x']] }, null]) assert.equal(roadsOf({ properties: p }, 'road'), null); assert.equal(roadsOf({}, 'road'), null); });
test('unpaved roads are known for what they are; one that doesn’t say stays unknown', () => {
  const x = all('highway=track surface=compacted tracktype=grade2'); assert.equal(x.unpaved, loop.metres); assert.equal(x.path, loop.metres); assert.equal(all('highway=secondary').unknown, loop.metres);
  assert.ok(!rideable(x, { by: 'road', rough: false })); assert.ok(rideable(x, { by: 'road', rough: true })); assert.ok(!rideable(x, { by: 'quiet', rough: false })); assert.ok(rideable(null, { by: 'road', rough: false })); assert.ok(!rideable(null, { by: 'gravel', rough: true }));
});
test('ground and main roads, put to the length the line is', () => {
  const x = roads([[100, 'highway=primary surface=asphalt'], [100, 'highway=track surface=gravel'], [100, 'highway=path surface=mud'], [100, 'highway=residential'], [100, 'highway=residential surface=asphalt estimated_traffic_class=6']]);
  assert.deepEqual(groundOf(x, 1000, 50), [[50, 'paved'], [250, 'gravel'], [450, 'rough'], [650, 'unknown'], [850, 'paved']]); assert.deepEqual(busyOf(x, 1000, 50), [[50, 250], [850, 1050]]); assert.deepEqual(groundOf(null, 1000, 50), [[50, 'unknown']]); assert.deepEqual(busyOf(null, 1000), []);
});
test('where a bike may go, and which way, counts before what it’s like there', () => {
  const x = (tags: string) => all(tags, 'mtb'), back = x('reversedirection=yes highway=cycleway surface=gravel bicycle:backward=no');
  assert.equal(x('highway=cycleway surface=gravel bicycle:backward=no').trail, loop.metres); assert.equal(x('highway=cycleway surface=gravel bicycle:backward=no').blocked, 0); assert.equal(back.blocked, loop.metres); assert.deepEqual(back.sections, []);
  assert.equal(x('highway=footway surface=asphalt').blocked, loop.metres); assert.equal(x('highway=footway surface=asphalt bicycle=designated').blocked, 0); assert.equal(x('highway=cycleway surface=asphalt').trail, 0); assert.equal(x('highway=track surface=gravel smoothness=impassable').blocked, loop.metres);
  for (const [by, tags] of [['gravel', 'highway=track surface=gravel bicycle=no'], ['gravel', 'highway=track surface=gravel smoothness=impassable'], ['mtb', 'highway=path surface=ground bicycle=yes mtb:scale=4'], ['mtb', 'highway=track surface=earth access=private'], ['road', 'route=ferry'], ['road', 'highway=steps'], ['road', 'highway=path surface=asphalt bicycle=mtb']] as const) assert.ok(!suits(all(tags, by), loop.metres, { by, rough: true }), tags);
});
test('a long stretch of gravel is better than the same in pieces, and the road between them isn’t gravel', () => {
  const road = 'highway=residential surface=asphalt', gravel = 'highway=track surface=compacted', one = roads([[500, gravel], [100, road], [500, gravel], [1400, road]], 'gravel'), two = roads([[500, gravel], [300, road], [500, gravel], [1200, road]], 'gravel');
  assert.equal(one.gravel, two.gravel); assert.equal(one.longest, 1000); assert.equal(two.longest, 500); const score = (r: typeof one) => scoreOf({ start, coords: [start], metres: 2500, ascent: null, roads: r }, { metres: 2500, by: 'gravel' }); assert.ok(score(one) < score(two));
});
test('quiet lanes like a path of their own, and shorter stretches of busy road', () => {
  const score = (tags: string) => scoreOf({ start: home, coords: loop.coords, metres: loop.metres, ascent: 129, roads: all(tags) }, { metres: 33000, by: 'quiet' }); assert.ok(score('highway=path bicycle=designated surface=asphalt estimated_traffic_class=6') < score('highway=primary surface=asphalt estimated_traffic_class=6'));
  const busy = 'highway=primary surface=asphalt', quiet = 'highway=residential surface=asphalt'; assert.equal(roads([[400, busy], [400, busy], [200, quiet]]).longestBusy, 800); assert.equal(roads([[400, busy], [200, quiet], [400, busy]]).longestBusy, 400);
});
test('the same roads are known backwards, and with other points along them', () => {
  const a = square(2500, 2500), back = { ...a, coords: a.coords.toReversed() }, dense = { ...a, coords: a.coords.flatMap((p, i): LonLat[] => { const next = a.coords[i + 1]; return next ? [p, [(p[0] + next[0]) / 2, (p[1] + next[1]) / 2]] : [p]; }) };
  assert.ok(sharedBy(a, back) > .98); assert.ok(sharedBy(a, dense) > .95); assert.ok(sharedBy(a, square(-2500, -2500)) < .02);
});
test('what’s offered is really different, and climbing is only named when it’s known', () => {
  const a = square(2500, 2500, 150), again = { ...a, coords: a.coords.toReversed() }, flat = square(-2500, 2500, 60), hill = square(-2500, -2500, 250), want = { metres: 10000, by: 'road' as const }, got = choose([a, again, flat, hill], want);
  assert.equal(got[0]!.name, 'Recommended'); assert.deepEqual(new Set(got.slice(1).map((x) => x.name)), new Set(['Flatter loop', 'More climbing'])); assert.ok(!got.includes(again)); for (const [i, x] of got.entries()) for (const y of got.slice(i + 1)) assert.ok(sharedBy(x, y) <= .65);
  assert.ok(choose([square(2500, 2500, null), square(-2500, 2500, null), square(-2500, -2500, null)], want).every((x) => !/Flatter|climbing/.test(x.name!))); assert.deepEqual(choose([], want), []);
  const main = { ...a, roads: { ...all('highway=primary surface=asphalt'), total: 100, main: 90, traffic: 80, longestBusy: 0 } }, quiet = { ...a, roads: { ...all('highway=residential surface=asphalt'), total: 100, main: 10 } }; assert.ok(scoreOf(main, want) < scoreOf(quiet, want)); assert.ok(scoreOf(quiet, { ...want, by: 'quiet' }) < scoreOf(main, { ...want, by: 'quiet' }));
});
test('off the road, one in the country comes before one through a city; on it, there’s nothing in it', () => {
  const from: LonLat = [1.18, 52.633], ring = (way: number): LonLat[] => [from, [from[0] + .13 * way, from[1]], [from[0] + .13 * way, 52.658], [from[0], 52.658], from], city = ring(1), country = ring(-1); assert.equal(density(from[0], from[1]), 0); assert.ok(builtUp(city) > 5000); assert.ok(builtUp(country) < 900);
  const as = (coords: LonLat[], ascent: number): Loop => ({ start: from, coords, metres: loop.metres, ascent, roads: all('highway=track surface=compacted') }); for (const by of ['gravel', 'mtb'] as const) { const got = choose([as(city, 300), as(country, 100)], { metres: loop.metres, by }); assert.equal(got[0]!.coords, country); assert.equal(got.length, 1); }
  assert.equal(scoreOf(as(city, 1), { metres: 33000, by: 'road' }), scoreOf(as(country, 1), { metres: 33000, by: 'road' }));
});
test('two that are different from each other, when the nearest to the best is like them both', () => {
  const lobe = (b: number) => [destination(start, 1400, b - 13), destination(start, 1400, b + 13), start], of = (lobes: number[], metres = 10000): Loop => ({ start, coords: [start, ...lobes.flatMap(lobe)], metres, ascent: null, roads: null }), best = of([25, 65, 105]), between = of([145, 185, 225]), north = of([145, 185, 265], 10200), south = of([185, 225, 305], 10300);
  assert.ok(sharedBy(between, north) > .65); assert.ok(sharedBy(between, south) > .65); assert.ok(sharedBy(north, south) < .65); assert.deepEqual(choose([best, between, north, south], { by: 'road', metres: 10000 }), [best, north, south]);
});
test('turning round anywhere is seen, however little of the ride it is; hairpins, and the same road home, are all right', () => {
  const spur = points([10200, 0], [10300, 150], [10500, 300]), q = qualityOf([...box.slice(0, 21), ...spur, spur.at(-1)!, ...spur.slice(0, -1).reverse(), box[20]!, ...box.slice(21)]); assert.ok(q.overlap < .05); assert.ok(q.back > 500); assert.ok(q.inside > 0); assert.equal(qualityOf(box).back, 0);
  assert.equal(qualityOf(points([0, 0], [2000, 0], [2500, 50], [2500, 100], [2000, 200], [0, 200], [-200, 100], [0, 0])).back, 0); const stem = qualityOf([point(-500, 0), ...box, point(-500, 0)]); assert.equal(stem.back, 0); assert.ok(stem.overlap > 0); assert.equal(stem.inside, 0); assert.equal(stem.excursion, null);
  for (const [n, detour] of [[21, points([10200, 0], [10340, 0], [10366, 20], [10350, 45], [10327, 20], [10200, 0], [10000, 0])], [25, points([10200, 2000], [10340, 2000], [10366, 2005], [10372, 2012], [10347, 2020], [10200, 2020], [10000, 2020])]] as const) { const x = qualityOf([...box.slice(0, n), ...detour, ...box.slice(n)]); assert.equal(x.back, 0); assert.ok(x.overlap < .05); assert.ok(x.excursion!.to - x.excursion!.from > 500); }
  assert.equal(qualityOf(points([-400, 0], [0, 0], [400, 0], [430, 10], [400, 20], [0, 20], [-400, 20], [-800, 100], [-800, 2500], [2000, 2500], [2000, -2500], [-400, -2500], [-400, 0])).excursion, null);
  assert.equal(qualityOf([...box.slice(0, 20), ...points([10000, 0], [10003, 8], [10010, 12], [10018, 8], [10020, 0], [10018, -8], [10010, -12], [10003, -8], [10005, -150], [10250, -800], [12000, -800], [12000, 1000]), ...box.slice(24)]).excursion, null); assert.equal(qualityOf([]).overlap, 1);
});
