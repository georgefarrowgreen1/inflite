// Climbing, climbs and time, and the weather along the way.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { climbOf, climbs, heightAt, minutesOf } from '../src/route/climb.ts'; import { apart, at, evenly, lengthOf, type Line, type Point } from '../src/route/line.ts'; import { hourAt, places, spots, wind, type HourThen } from '../src/route/sample.ts';

const loop = JSON.parse(readFileSync(new URL('./loop.json', import.meta.url), 'utf8')) as { metres: number; ascent: number; coords: [number, number, number][] }, LOOP: Line = loop.coords.map(([lon, lat]) => [lat, lon]), HEIGHTS = loop.coords.map((c) => c[2]);
/** Heights every 20 m from stretches of metres and per cent, as many as are kept. */
const hill = (...parts: [metres: number, grade: number][]) => { const h = [100]; for (const [m, g] of parts) for (let i = 0; i < m / 20; i++) h.push(h.at(-1)! + g / 5); return [h, (h.length - 1) * 20] as const; };

test('one rule for climbing, and it’s the first generation’s', () => {
  assert.equal(climbOf(HEIGHTS), loop.ascent); assert.equal(climbOf([10, 12, 9, 11, 10, 12, 10]), 0, 'the ground’s own noise'); assert.equal(climbOf([10, 60, 58, 100, 20, 50]), 120); assert.equal(climbOf([10, 11, 12, 13, 14, 15, 16]), 6, 'a slow rise is still one'); assert.equal(climbOf([]), 0); assert.equal(climbOf([5]), 0);
  assert.ok(Math.abs(climbOf(evenly(LOOP, HEIGHTS, 500)) - loop.ascent) <= 6, 'and nearly the same from what’s kept');
});
test('how high it is, anywhere along it', () => { assert.deepEqual([0, 25, 50, 100, -5, 500].map((m) => heightAt([10, 20, 60], 100, m)), [10, 15, 20, 60, 10, 60]); assert.equal(heightAt([], 100, 5), 0); });
test('a climb begins at its foot and ends at its top, with no flat road at either end', () => {
  const [c, ...more] = climbs(...hill([1000, 0], [2000, 6], [1500, 0])); assert.deepEqual(more, []); assert.deepEqual(c, { from: 1000, to: 3000, up: 120, grade: 6, steepest: 6 });
  assert.equal(climbs(...hill([800, 5], [100, 11], [800, 5]))[0]!.steepest, 11); assert.deepEqual(climbs(...hill([500, 1], [1500, 7], [2000, 1])).map((k) => [k.from, k.to]), [[500, 2000]]);
});
test('climbs join over a dip, and not over a valley', () => {
  assert.deepEqual(climbs(...hill([1000, 6], [200, -5], [1000, 6])).map((c) => [c.from, c.to, c.up]), [[0, 2200, 110]], '10 m down over 200 m is one climb still'); assert.equal(climbs(...hill([1000, 6], [300, 0], [1000, 6])).length, 1, 'and so is a flat bit');
  assert.deepEqual(climbs(...hill([1000, 6], [600, -4], [1000, 6])).map((c) => [c.from, c.to]), [[0, 1000], [1600, 2600]]);
});
test('what isn’t worth calling a climb isn’t one', () => { for (const [what, parts] of Object.entries({ low: [[480, 5]], short: [[300, 12]], gentle: [[5000, 2]], flat: [[5000, 0]], down: [[3000, -6]] } as { [k: string]: [number, number][] })) assert.deepEqual(climbs(...hill(...parts)), [], what); assert.deepEqual(climbs([], 1000), []); assert.deepEqual(climbs([5], 1000), []); assert.deepEqual(climbs([5, 90], 0), []); });
test('the twelve longest, in the order they come', () => {
  const all = Array.from({ length: 15 }, (_, i): [number, number][] => [[600 + i * 40, 6], [1500, -3]]).flat(), got = climbs(...hill(...all)); assert.equal(got.length, 12); assert.ok(got.every((c, i) => !i || c.from > got[i - 1]!.to)); assert.ok(got.every((c) => c.to - c.from >= 700));
});
test('and it finds the one hill on a real loop', () => { const [c, ...more] = climbs(evenly(LOOP, HEIGHTS, 500), loop.metres); assert.deepEqual(more, []); assert.ok(c && c.from > 31_300 && c.to < 32_400 && c.up >= 30 && c.up <= 40 && c.steepest >= c.grade); });
test('how long it takes: the first generation’s rule, and their own speeds', () => {
  assert.equal(minutesOf(loop.metres, loop.ascent, 'road'), Math.round(loop.metres / 1000 / 22 * 60 + loop.ascent / 30 + 5)); assert.equal(minutesOf(22_000, 0, 'quiet'), 65); assert.equal(minutesOf(22_000, 0, 'gravel'), 80); assert.equal(minutesOf(22_000, 0, 'mtb'), 101); assert.equal(minutesOf(30_000, 300, 'road', { road: 30 }), 75);
  assert.equal(minutesOf(30_000, 0, 'gravel', { road: 30, offroad: 20 }), 95, 'a speed from rides off road is already slower'); assert.equal(minutesOf(30_000, 0, 'gravel', { road: 30 }), 80); assert.equal(minutesOf(30_000, 0, 'road', { offroad: 10 }), minutesOf(30_000, 0)); for (const road of [0, NaN, -4, 900]) assert.ok(minutesOf(30_000, null, 'road', { road }) >= 50); assert.equal(minutesOf(0, 0), 5);
});

test('where to ask for the weather: six at most, both ends, and to no nearer than a kilometre', () => {
  const s = spots(LOOP); assert.ok(s.length > 3 && s.length <= 6); assert.equal(s[0]!.at, 0); assert.equal(s.at(-1)!.at, loop.metres); assert.ok(s.every((p, i) => !i || p.at > s[i - 1]!.at)); assert.ok(s.every((p) => /^-?\d+(\.\d{1,2})?$/.test(`${p.lat}`) && /^-?\d+(\.\d{1,2})?$/.test(`${p.lon}`)));
  assert.equal(spots([[51, -1], [51.002, -1]]).length, 3); assert.deepEqual(spots([[51, -1]]), []); assert.equal(spots(Array.from({ length: 200 }, (_, i): Point => [51 + i * .02, -1])).length, 6);
});
test('places for a line that came with none are on it, and say how it goes', () => { const p = places(LOOP); assert.ok(p.length > 4 && p.length <= 10); assert.equal(p[0]!.at, 0); assert.ok(p.every((q) => apart([q.lat, q.lon], at(LOOP, q.at)) < 1)); assert.equal(places(LOOP, 2).length, 4); });

const NOON = Date.parse('2026-07-12T12:00:00Z'), hours = (dir: number, w = 20, n = 6): HourThen[] => Array.from({ length: n }, (_, i) => ({ at: new Date(NOON + i * 36e5).toISOString(), wind: w, dir, gust: w + 9 })), leg = (lat: number, lon: number): Line => Array.from({ length: 101 }, (_, i) => [51 + lat * i / 100, -1 + lon * i / 100]);
test('the wind is where it comes from: north into a north wind is against, and south is behind', () => {
  const is = (line: Line, dir: number) => [...new Set(wind(line, [{ at: 0, hours: hours(dir) }], NOON, 60).map((w) => w.is))]; assert.deepEqual(is(leg(.1, 0), 0), ['against']); assert.deepEqual(is(leg(-.1, 0), 0), ['behind']); assert.deepEqual(is(leg(0, .1), 0), ['across']); assert.deepEqual(is(leg(.1, 0), 350), ['against']);
  const [w] = wind(leg(.1, 0), [{ at: 0, hours: hours(0) }], NOON, 60); assert.deepEqual([w!.from, w!.against, w!.across, w!.wind, w!.gust], [0, 20, 0, 20, 29]); assert.equal(wind(leg(.1, 0), [{ at: 0, hours: hours(90) }], NOON, 60)[0]!.across, 20, 'from the right'); assert.equal(wind(leg(.1, 0), [{ at: 0, hours: hours(270) }], NOON, 60)[0]!.across, -20);
});
test('round a loop in a steady wind there’s as much of it against as behind', () => {
  for (const dir of [0, 77, 200]) { const all = wind(LOOP, [{ at: 0, hours: hours(dir) }], NOON, 90), sum = all.reduce((n, w) => n + w.against * (w.to - w.from), 0) / loop.metres; assert.equal(all.length, 33); assert.ok(Math.abs(sum) < .1, `${sum}`); assert.equal(all.at(-1)!.to, loop.metres); assert.ok(all.some((w) => w.is === 'against') && all.some((w) => w.is === 'behind')); }
});
test('it’s the wind when they get there, from the nearest place that has a forecast', () => {
  const turns = [{ at: new Date(NOON).toISOString(), wind: 20, dir: 0 }, { at: new Date(NOON + 36e5).toISOString(), wind: 20, dir: 180 }], got = wind(leg(.36, 0), [{ at: 0, hours: turns }], NOON, 120); assert.deepEqual([got[0]!.is, got.at(-1)!.is], ['against', 'behind']);
  const near = [{ at: 0, hours: hours(0, 10) }, { at: 20_000, hours: [] }, { at: 40_000, hours: hours(0, 30) }]; assert.equal(hourAt(near, 19_000, NOON)!.wind, 10); assert.equal(hourAt(near, 21_000, NOON)!.wind, 30); assert.equal(hourAt(near, 0, NOON - 1), null); assert.equal(hourAt(near, 0, NOON + 6 * 36e5), null);
  assert.deepEqual(wind(LOOP, [], NOON, 60), []); assert.deepEqual(wind(LOOP, [{ at: 0, hours: hours(0) }], NOON + 864e5, 60), []); assert.equal(lengthOf(LOOP) > 0, true);
});
