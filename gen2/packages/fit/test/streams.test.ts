// Samples as they're kept: small, whole, and the same again however often they're read and written.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { gzipSync } from 'node:zlib';
import { better, fromStreams, toStreams, type Sampled, type Streams } from '../src/streams.ts'; import { rideOf } from './golden/made.ts';

const START = Date.UTC(2026, 5, 17, 8), none = { lat: null, lon: null, ele: null, hr: null, cad: null, pwr: null, spd: null, dist: null };
const DAMAGED = /This is damaged, or part of it is missing\./;

test('whole numbers, and differences where it only creeps along', () => {
  const s = toStreams({ start: START, s: { t: [0, 1, 2, 5], lat: [51.5, 51.50001, null, 51.50004], lon: [-.12, -.12001, null, -.12], ele: [10, 10.1, 10.04, 9.8], hr: [120, 121, null, 130], cad: null, pwr: [0, 200, 210, 220], spd: [null, 8.123, 8, 8], dist: [0, 8.1, 16.2, 40] }, temp: [18, 18, 18.4, null] });
  assert.deepEqual(s, { v: 1, start: '2026-06-17T08:00:00.000Z', n: 4, t: [0, 1, 1, 3], lat: [51500000, 10, null, 30], lon: [-120000, -10, null, 10], alt: [100, 1, -1, -2], dist: [0, 8, 8, 24], power: [0, 200, 210, 220], heart: [120, 121, null, 130], speed: [null, 812, 800, 800], temp: [180, 180, 184, null] });
  // the difference after a gap is from the last there was
  const back = fromStreams(s); assert.deepEqual(back.s.lat, [51.5, 51.50001, null, 51.50004]); assert.deepEqual(back.s.ele, [10, 10.1, 10, 9.8]); assert.deepEqual(back.s.t, [0, 1, 2, 5]); assert.equal(back.start, START); assert.equal(back.s.cad, null); assert.deepEqual(back.temp, [18, 18, 18.4, null]);
});
test('written, read and written again is the same, for each of the rides made up for the golden answers', () => {
  for (let i = 0; i < 40; i++) { const r = rideOf(i), a = toStreams({ start: r.start, s: r.s }), b = fromStreams(a), again = toStreams(b); assert.deepEqual(again, a, `${i}`); assert.deepEqual(toStreams(fromStreams(JSON.parse(JSON.stringify(a)))), a);
    // and nothing's further off than its own rounding
    const near = (x: Sampled['s']['lat'], y: Sampled['s']['lat'], by: number, what: string) => { assert.equal(!x, !y, what); if (x && y && x.length === y.length) x.forEach((v, j) => assert.ok(v === null ? y[j] === null : Math.abs(v - y[j]!) <= by / 2 + 1e-9, `${what} ${i} ${j}: ${v}, ${y[j]}`)); };
    near(r.s.lat, b.s.lat, 1e-6, 'lat'); near(r.s.lon, b.s.lon, 1e-6, 'lon'); near(r.s.ele, b.s.ele, .1, 'height'); near(r.s.dist, b.s.dist, 1, 'metres'); near(r.s.spd, b.s.spd, .01, 'speed'); near(r.s.pwr, b.s.pwr, 1, 'power'); near(r.s.hr, b.s.hr, 1, 'heart'); }
});
test('three hours come to under 100 KB', () => {
  const n = 10_800, s = toStreams({ start: START, s: rideOf(0, { secs: n, every: 1 }).s }); assert.equal(s.n, n + 1); const size = gzipSync(JSON.stringify(s)).length; assert.ok(size < 100_000, `${size}`);
});
test('two in one second are one, with what either said; and a column with nothing in it isn’t kept', () => {
  const s = toStreams({ start: START, s: { ...none, t: [0, .4, 1, 1.2, 1.4, 2], hr: [100, null, null, 140, 142, 150], pwr: [null, null, null, null, null, null], cad: [80, 81, 82, null, null, null] } });
  assert.deepEqual(s, { v: 1, start: '2026-06-17T08:00:00.000Z', n: 3, t: [0, 1, 1], heart: [100, 142, 150], cadence: [81, 82, null] });
  // one that goes back in time is left out, as 1.0 leaves it, and half a place isn't one
  assert.deepEqual(toStreams({ start: START, s: { ...none, t: [0, 5, 3, 6], hr: [1, 2, 3, 4], lat: [51, null, 51, 51], lon: [null, 1, 1, 1] } }), { v: 1, start: '2026-06-17T08:00:00.000Z', n: 3, t: [0, 5, 1], lat: [null, null, 51e6], lon: [null, null, 1e6], heart: [1, 2, 4] });
  assert.equal(toStreams({ start: START, s: { ...none, t: [] } }).n, 0);
});
test('nothing that isn’t a number gets in, and there’s no nought below nought', () => {
  const s = toStreams({ start: START, s: { ...none, t: [0, 1, 2], hr: [NaN, Infinity, 90], ele: [-.04, 0, .04], lat: [51, 999, 51], lon: [0, 0, 0] } }); assert.deepEqual(s.heart, [null, null, 90]); assert.ok(s.alt!.every((v) => Object.is(v, 0))); assert.deepEqual(s.lat, [51e6, null, 0]);
});
test('one that isn’t whole is refused', () => {
  const good: Streams = { v: 1, start: '2026-06-17T08:00:00Z', n: 2, t: [0, 1], heart: [100, 101] }; assert.equal(fromStreams(good).start, START);
  const bad: unknown[] = [null, undefined, 'x', [], {}, { ...good, v: 2 }, { ...good, start: 'then' }, { ...good, start: 5 }, { ...good, n: 3 }, { ...good, n: -1 }, { ...good, n: 1.5 }, { ...good, t: [0] }, { ...good, t: [0, null] }, { ...good, t: [0, '1'] }, { ...good, t: undefined }, { ...good, heart: [100] }, { ...good, heart: [100, NaN] }, { ...good, heart: [100, '7'] }, { ...good, heart: {} }, { ...good, lat: [1, 1] }];
  for (const b of bad) assert.throws(() => fromStreams(b as Streams), DAMAGED, JSON.stringify(b));
});
test('of two recordings, the one with power, then heart rate, then a place, then the most', () => {
  const of = (n: number, ...has: ('power' | 'heart' | 'lat')[]) => ({ n, ...Object.fromEntries(has.map((h) => [h, [1, 2]])) });
  assert.ok(better(of(10, 'power'), of(9000, 'heart', 'lat'))); assert.ok(!better(of(9000, 'heart', 'lat'), of(10, 'power'))); assert.ok(better(of(10, 'heart'), of(9000, 'lat'))); assert.ok(better(of(10, 'lat'), of(9000))); assert.ok(better(of(11, 'power'), of(10, 'power'))); assert.ok(better(of(10, 'power', 'heart'), of(90, 'power')));
  assert.ok(!better(of(10, 'power'), of(10, 'power'))); assert.ok(!better(of(9, 'power'), of(10, 'power')));
  // a sensor that was never there isn't one
  assert.ok(better(of(10, 'heart'), { n: 20, power: [0, 0, null] })); assert.ok(!better({ n: 10, power: [] }, of(10)));
});
