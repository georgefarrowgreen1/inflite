// The sums behind one activity's own page: its samples as lanes to read, a stretch of them in words, the line in colours, and two of them on the
// same road. Each against a ride made up so that the answer is known.
import { test, beforeEach } from 'node:test'; import assert from 'node:assert/strict';
import { perSecond, type Recording } from '@inflite/fit';
import * as x from '../src/screens/fitness/stretch.ts';
import { METRIC, units } from '../src/parts/words.ts';

beforeEach(() => { units.value = METRIC; });
const MILES = { ...METRIC, distance: 'mi', speed: 'mph' } as const;
type Of = (t: number) => number | null;
/** One a second. */
const made = (secs: number, of: { [K in 'pwr' | 'hr' | 'cad' | 'spd' | 'ele' | 'dist' | 'lat' | 'lon']?: Of }): Recording => { const t = Array.from({ length: secs }, (_, i) => i); return { start: 0, s: { t, ...Object.fromEntries(Object.entries(of).map(([k, f]) => [k, t.map(f)])) } } as unknown as Recording; };
/** An hour at 8 m/s: 200 W for the first half and 260 for the second, going up at 2%. */
const HOUR = made(3601, { pwr: (t) => t < 1800 ? 200 : 260, hr: (t) => 120 + Math.floor(t / 60), cad: () => 90, spd: () => 8, dist: (t) => t * 8, ele: (t) => 50 + t * .16, lat: (t) => 51 + t * 8 / 111_195, lon: () => -.5 }), each = perSecond(HOUR);

test('times are said as a clock, and lengths as people say them', () => {
  assert.deepEqual([0, 45, 860, 3600, 3725].map(x.clock), ['0:00', '0:45', '14:20', '1:00:00', '1:02:05']);
  assert.deepEqual([1, 45, 60, 420, 465, 3600, 3725, 7200, 7260].map(x.lasting), ['1 sec', '45 sec', '1 min', '7 min', '7 min 45', '1 hour', '62 min', '2 hours', '2 h 1 min']);
});
test('how fast is a pace on foot and in water, and a speed for the rest, in whichever they read', () => {
  assert.equal(x.fastSaid(8, 'ride'), '28.8 km/h'); assert.equal(x.fastSaid(3.1, 'run'), '5:23 a km'); assert.equal(x.fastSaid(1, 'swim'), '1:40 for 100 m'); assert.equal(x.fastSaid(0, 'run'), 'still'); assert.equal(x.fastSaid(0, 'ride'), '0.0 km/h');
  units.value = MILES; assert.equal(x.fastSaid(8, 'ride'), '17.9 mph'); assert.equal(x.fastSaid(3.1, 'run'), '8:39 a mile'); assert.equal(x.fastSaid(1, 'swim'), '1:40 for 100 m', 'a pool is in metres everywhere');
});

test('the lanes: one for each thing that was measured, all on one clock, and no more places than a screen has room for', () => {
  const l = x.lanesOf(each, 'ride')!; assert.deepEqual(l.lanes.map((a) => [a.name, a.unit]), [['Power', 'W'], ['Heart rate', 'bpm'], ['Cadence', 'rpm'], ['Speed', 'km/h'], ['Height', 'm']]);
  assert.ok(l.clock.length <= x.PLACES && l.clock.length > x.PLACES / 2); for (const a of l.lanes) assert.equal(a.values.length, l.clock.length); assert.equal(l.clock[0], '0:00'); assert.equal(l.lanes[0]!.format(l.lanes[0]!.values[0]!), '200'); assert.equal(l.lanes[3]!.format(8), '28.8'); assert.ok(l.lanes[4]!.ground);
  assert.equal(l.lanes[0]!.values.at(-1), 260);
});
test('a lane that has nothing but noughts, or nothing at all, isn’t there; and with none there’s nothing to draw', () => {
  const some = perSecond(made(600, { pwr: () => 0, hr: (t) => t > 300 && t < 400 ? null : 130 })), l = x.lanesOf(some, 'ride')!; assert.deepEqual(l.lanes.map((a) => a.name), ['Heart rate']); assert.equal(l.clock.length, 600, 'a short one is shown to the second');
  assert.equal(x.lanesOf(perSecond(made(60, {})), 'ride'), null);
});
test('a run’s lane is its pace, and where they stood still there’s a gap', () => {
  const run = perSecond(made(600, { dist: (t) => t < 300 ? t * 3 : t < 400 ? 900 : 900 + (t - 400) * 3 })), l = x.lanesOf(run, 'run')!, pace = l.lanes.find((a) => a.name === 'Pace')!; assert.equal(pace.unit, 'a km'); assert.equal(pace.format(pace.values[100]!), '5:33'); assert.equal(pace.values[350], null); assert.equal(pace.format(0), '–');
});
test('heights are in feet for whoever reads miles', () => { units.value = MILES; const h = x.lanesOf(each, 'ride')!.lanes.at(-1)!; assert.equal(h.unit, 'ft'); assert.equal(h.format(100), '328'); });

test('a stretch goes from places to seconds and back to the same places', () => {
  const l = x.lanesOf(each, 'ride')!, s = x.secondsOf(l, [10, 40]); assert.deepEqual(s, { from: 10 * l.step, to: 41 * l.step }); assert.deepEqual(x.placesOf(l, s), [10, 40]);
  assert.deepEqual(x.placesOf(l, { from: 0, to: 99_999 }), [0, l.clock.length - 1], 'past the end is the end'); assert.equal(x.secondsOf(l, [0, l.clock.length - 1]).to, l.secs, 'and never past it');
});
test('what a stretch came to, in one line', () => {
  const s = { from: 860, to: 1325 }, m = x.stretchOf(each, s)!; assert.equal(m.secs, 465); assert.equal(m.power, 200); assert.equal(m.metres, 3720); assert.ok(Math.abs(m.slope! - 2) < .01); assert.equal(m.heart, 138); assert.equal(m.cad, 90);
  assert.equal(x.stretchSaid(s, m, 'ride'), '14:20 to 22:05, 7 min 45: 200 W, 138 bpm, 3.7 km, 2.0% up');
  assert.equal(x.stretchSaid({ from: 1700, to: 1900 }, x.stretchOf(each, { from: 1700, to: 1900 })!, 'ride'), '28:20 to 31:40, 3 min 20: 230 W, 150 bpm, 1.6 km, 2.0% up');
  units.value = MILES; assert.match(x.stretchSaid(s, m, 'ride'), /, 2\.3 miles, 2\.0% up$/);
});
test('it says only what was measured: how fast when there’s no power, how steep only when it went somewhere', () => {
  const of = (o: Parameters<typeof made>[1], sport = 'ride') => { const e = perSecond(made(601, o)), s = { from: 0, to: 300 }; return x.stretchSaid(s, x.stretchOf(e, s)!, sport as 'ride'); };
  assert.equal(of({ dist: (t) => t * 3 }, 'run'), '0:00 to 5:00, 5 min: 5:33 a km, 900 m'); assert.equal(of({ hr: () => 130 }), '0:00 to 5:00, 5 min: 130 bpm'); assert.equal(of({}), '0:00 to 5:00, 5 min');
  assert.equal(of({ dist: (t) => t * .1, ele: (t) => t }), '0:00 to 5:00, 5 min: 0.4 km/h, 30 m', 'thirty metres is no hill'); assert.match(of({ dist: (t) => t * 8, ele: (t) => 500 - t * .4 }), /, 5\.0% down$/); assert.match(of({ dist: (t) => t * 8, ele: () => 12 }), /, flat$/);
  assert.equal(x.stretchOf(perSecond(made(601, {})), { from: 700, to: 800 }), null, 'past its end there’s nothing');
});

test('the line keeps to a number a map can draw, with the moment of each point, and places nobody was found are left out', () => {
  const w = x.wayOf(HOUR.s)!; assert.ok(w.line.length <= x.POINTS); assert.equal(w.line.length, w.secs.length); assert.equal(w.secs[0], 0); assert.equal(w.secs.at(-1), 3600);
  const [lat, lon] = x.whereAt(w, 1801)!; assert.ok(Math.abs(lat - (51 + 1801 * 8 / 111_195)) < 1e-4); assert.equal(lon, -.5); assert.deepEqual(x.whereAt(w, -5), w.line[0]); assert.deepEqual(x.whereAt(w, 1e6), w.line.at(-1));
  assert.equal(x.wayOf(made(60, { hr: () => 100 }).s), null); assert.equal(x.wayOf(made(60, { lat: () => 0, lon: () => 0 }).s), null, 'nought by nought is a watch that hadn’t found itself'); assert.equal(x.wayOf(made(60, { lat: () => 51, lon: () => 0 }).s), null, 'one spot isn’t a way');
});

const numbers = { ftp: 250, heart: 168 };
test('coloured by power it’s the seven zones, by the FTP it was worked out with; and only those there are any of are in the key', () => {
  const g = x.gradesOf(each, 'power', 'ride', numbers)!; assert.deepEqual(g.map((a) => a.level), [1, 2, 3, 4, 5, 6, 7]); assert.equal(g[3]!.name, 'Threshold'); assert.equal(g[3]!.range, '225 to 263 W'); assert.equal(g[0]!.range, 'under 138 W'); assert.equal(g[6]!.range, '375 W and over');
  const w = x.wayOf(HOUR.s)!, p = x.piecesOf(w, each, 'power', g); assert.deepEqual(p.map((a) => a.tone), ['effort3', 'effort4']); assert.equal(p[0]!.from, 0); assert.equal(p[0]!.to, p[1]!.from, 'they meet'); assert.equal(p[1]!.to, w.line.length - 1); assert.ok(Math.abs(w.secs[p[1]!.from]! - 1800) < 30);
  assert.deepEqual(x.shownOf(g, p).map((a) => a.level), [3, 4]);
});
test('by heart rate it’s five zones, spread over the same colours; by height and speed, fifths of what this one had', () => {
  assert.deepEqual(x.gradesOf(each, 'heart', 'ride', numbers)!.map((a) => a.level), [1, 2, 3, 5, 7]);
  const h = x.gradesOf(each, 'height', 'ride', numbers)!; assert.equal(h.length, 5); assert.match(h[0]!.name, /^Under \d+ m$/); assert.match(h[4]!.name, /^\d+ m and over$/); assert.match(h[2]!.name, /^\d+ to \d+ m$/); for (let i = 1; i < 5; i++) assert.ok(h[i]!.top > h[i - 1]!.top);
  const run = perSecond(made(1200, { dist: (t) => t * 2.5 + t * t / 1200 })), p = x.gradesOf(run, 'speed', 'run', {})!; assert.match(p[0]!.name, /^Slower than \d:\d[05] a km$/); assert.match(p.at(-1)!.name, /^\d:\d[05] a km or faster$/); assert.match(p[1]!.name, /^\d:\d[05] to \d:\d[05]$/);
});
test('what can’t be coloured isn’t offered: no FTP, no heart rate, a flat road, one speed throughout', () => {
  assert.deepEqual(x.coloursOf(each, 'ride', numbers), ['power', 'heart', 'height'], 'it went at one speed'); assert.deepEqual(x.coloursOf(each, 'ride', {}), ['height']);
  assert.deepEqual(x.coloursOf(perSecond(made(600, { ele: () => 10, dist: (t) => t * 8 })), 'ride', numbers), []);
});
test('where nothing was read it goes on in the plain colour', () => {
  const gap = made(1200, { lat: (t) => 51 + t / 1e4, lon: () => 0, pwr: (t) => t > 400 && t < 800 ? null : 200 }), e = perSecond({ ...gap }), w = x.wayOf(gap.s)!, p = x.piecesOf(w, { ...e, pwr: e.pwr!.map((v, i) => i > 400 && i < 800 ? NaN : v) }, 'power', x.gradesOf(e, 'power', 'ride', numbers)!); assert.equal(p.length, 2); assert.ok(p[1]!.from > p[0]!.to);
});

test('two of them side by side, by how far along they were', () => {
  const quick = perSecond(made(1800, { pwr: () => 250, dist: (t) => t * 10 })), slow = perSecond(made(1800, { pwr: () => 180, dist: (t) => t * 6 })), b = x.besideOf(quick, slow, 'power', 'ride')!;
  assert.equal(b.name, 'Power'); assert.equal(b.points[10]!.value, 250); assert.equal(b.points[10]!.second, 180); assert.equal(b.points.at(-1)!.second, null, 'the shorter one ends where it ended'); assert.match(b.points[10]!.said, /^250 W, and 180 W$/); assert.match(b.points[10]!.at, /km$|m$/);
  assert.equal(b.summary, 'Yours was 250 W on average over the first 10.8 km, and the other one 180 W'); assert.deepEqual(x.besideKinds(quick, slow), ['power', 'speed']);
  assert.equal(x.besideOf(quick, perSecond(made(60, { pwr: () => 100 })), 'power', 'ride'), null, 'one that says no distance can’t be put beside another');
});
test('the same stretch of road in another ride, however fast that one went', () => {
  const north = (mps: number, off = 0): Recording => made(Math.floor(9000 / mps), { lat: (t) => 51 + t * mps / 111_195, lon: () => off, dist: (t) => t * mps }), mine = x.wayOf(north(8).s)!, theirs = x.wayOf(north(5).s)!;
  const s = x.sameRoad(mine, { from: 200, to: 500 }, theirs)!; assert.ok(Math.abs(s.from - 320) <= 5 && Math.abs(s.to - 800) <= 5, JSON.stringify(s)); assert.equal(x.sameRoad(mine, { from: 200, to: 500 }, x.wayOf(north(5, .02).s)!), null, 'a road over a kilometre away isn’t it');
});
test('up a hill twice, or round a loop: the stretch it finds is as long as the one that was marked', () => {
  // (out for 3 km, back, and out again)
  const there = (t: number, mps: number) => { const d = t * mps % 6000; return d < 3000 ? d : 6000 - d; }, go = (mps: number) => made(Math.floor(9000 / mps), { lat: (t) => 51 + there(t, mps) / 111_195, lon: () => 0, dist: (t) => t * mps }), s = x.sameRoad(x.wayOf(go(6).s)!, { from: 100, to: 400 }, x.wayOf(go(9).s)!)!; assert.ok(Math.abs(s.from - 67) <= 6 && Math.abs(s.to - 267) <= 6, JSON.stringify(s));
});
test('its best few minutes, and its best few kilometres, are found where they were', () => {
  assert.deepEqual(x.bestOf(each, { secs: 1200 })!.from >= 1800, true); const s = x.bestOf(perSecond(made(600, { pwr: (t) => t >= 200 && t < 260 ? 400 : 100 })), { secs: 60 })!; assert.deepEqual(s, { from: 200, to: 260 });
  const r = x.bestOf(perSecond(made(1200, { dist: (t) => t < 600 ? t * 2 : 1200 + (t - 600) * 4 })), { metres: 1000 })!; assert.ok(r.from >= 599 && Math.abs(r.to - r.from - 250) <= 2, JSON.stringify(r)); assert.equal(x.bestOf(each, { secs: 9999 }), null); assert.equal(x.bestOf(perSecond(made(60, {})), { secs: 10 }), null);
});
test('its best few kilometres are found past a gap in what was read', () => { const e = perSecond(made(1200, { dist: (t) => t > 100 && t < 160 ? null : t < 600 ? t * 2 : 1200 + (t - 600) * 4 })), r = x.bestOf(e, { metres: 1000 })!; e.dist!.fill(NaN, 101, 160); assert.deepEqual(x.bestOf(e, { metres: 1000 }), r); assert.ok(r.from >= 599 && Math.abs(r.to - r.from - 250) <= 2, JSON.stringify(r)); });
test('a recording of hours, and one of a second, are both all right', () => {
  const long = perSecond(made(6 * 3600, { pwr: (t) => 150 + t % 100, dist: (t) => t * 8 })), l = x.lanesOf(long, 'ride')!; assert.ok(l.clock.length <= x.PLACES); assert.equal(l.clock.at(-1)!.split(':').length, 3); const one = perSecond(made(1, { pwr: () => 100 })); assert.equal(x.lanesOf(one, 'ride')!.clock.length, 1); assert.equal(x.stretchOf(one, { from: 0, to: 1 })!.power, 100);
});
