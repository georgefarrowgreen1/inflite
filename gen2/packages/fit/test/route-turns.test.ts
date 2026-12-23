// The router's turns, and following a route: the ways it usually goes wrong.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { begin, step, type Fix, type State } from '../src/route/follow.ts'; import { alongs, apart, at, decode, encode, lengthOf, type Line, type Point } from '../src/route/line.ts'; import { routeOf, wayOf, type RouteWay } from '../src/route/route.ts'; import { turnsOf } from '../src/route/turns.ts';

/** A line from steps east and north, in metres. */
const HOME: Point = [51.2, -.4], K = 111194.93, put = (e: number, n: number): Point => [HOME[0] + n / K, HOME[1] + e / (K * Math.cos(HOME[0] * Math.PI / 180))], path = (...p: [number, number][]): Line => p.map(([e, n]) => put(e, n));

test('the router’s turns as they’re kept: how far along, which way, and never an exit', () => {
  const line = path([0, 0], [100, 0], [200, 0], [200, 100], [300, 100], [300, 0], [400, 0]);
  assert.deepEqual(turnsOf(line, [[0, 14, -3, 100, 99], [1, 1, 0, 100, 0], [2, 2, 0, 100, -90], [3, 5, 0, 100, 90], [4, 7, 0, 100, 90], [5, 4, 0, 100, -90]]), [[0, 'roundabout'], [200, 'left'], [300, 'right'], [400, 'sharp-right'], [500, 'sharp-left']]);
  assert.deepEqual(turnsOf(line, [[2, 8, 0, 1, 0], [3, 9, 0, 1, 0], [6, 10, 0, 1, 180]], 5000), [[5200, 'slight-left'], [5300, 'slight-right'], [5600, 'back']], 'a leg that begins further on');
  for (const [n, way] of [[13, 'roundabout'], [11, 'back'], [15, 'back']] as const) assert.deepEqual(turnsOf(line, [[1, n, 0, 0, 271]]), [[100, way]]); for (const n of [0, 12, 16, 19, 99]) assert.deepEqual(turnsOf(line, [[1, n, 0, 0, 0]]), []);
});
test('one the line turns against is left out, and one it hardly turns at isn’t', () => {
  const left = path([0, 0], [100, 0], [100, 100]), straight = path([0, 0], [100, 0], [200, 5]); assert.deepEqual(turnsOf(left, [[1, 5, 0, 0, 90]]), [], 'right, where the road goes left'); assert.deepEqual(turnsOf(left, [[1, 9, 0, 0, 20]]), []); assert.equal(turnsOf(left, [[1, 3, 0, 0, -20]]).length, 1); assert.equal(turnsOf(straight, [[1, 5, 0, 0, 90]]).length, 1); assert.equal(turnsOf(left, [[0, 5, 0, 0, 90], [2, 5, 0, 0, 90]]).length, 2, 'at an end there’s nothing to hold it to');
  // two junctions 4 m apart: 12 m each way sees past the kink between them
  const kink = path([0, 0], [100, 0], [102, -4], [104, 0], [200, 0]); assert.equal(turnsOf(kink, [[1, 2, 0, 0, -90]]).length, 1);
});
test('no turns, or something that isn’t turns, is none', () => { const line = path([0, 0], [100, 0]); for (const x of [undefined, null, 'x', {}, [], [null], [[9, 2]], [[-1, 2]], [[.5, 2]], [['1', 2]], [[1, '2']], [[1]]]) assert.deepEqual(turnsOf(line, x), []); });

/* ---- following ---- */
const START = Date.parse('2026-07-12T08:00:00Z'); interface Ride { state: State; all: State[]; now: number }
const loop = JSON.parse(readFileSync(new URL('./loop.json', import.meta.url), 'utf8')) as { coords: [number, number, number][] }, LOOP = wayOf(routeOf({ title: 'Loop', line: loop.coords.map(([lon, lat]) => [lat, lon]), heights: loop.coords.map((c) => c[2]) }))!;
const wayFor = (line: Line, more: Partial<RouteWay> = {}): RouteWay => ({ title: 'x', line, heights: null, distance: lengthOf(line), climb: null, ...more });
/** The same scatter each time, as a receiver has. */
const shaky = (seed = 7) => () => (seed = seed * 16807 % 2147483647) / 2147483647 - .5;
/** Rides a line from one place on it to another, a fix every two seconds, up to `spread` metres out. */
function ride(r: Ride | State, line: Line, { from = 0, to = lengthOf(line), kmh = 25, near = 6, spread = 8, every = 2, rnd = shaky() } = {}): Ride {
  const was = 'all' in r ? r : { state: r, all: [], now: START }, along = alongs(line), all = [...was.all]; let { state, now } = was; const pace = kmh / 3.6 * every, n = Math.ceil(Math.abs(to - from) / pace);
  for (let i = 0; i <= n; i++) { const [lat, lon] = at(line, from + (to - from) * i / n, along); now += every * 1000; state = step(state, { at: now, lat: lat + rnd() * spread / K, lon: lon + rnd() * spread / K / .63, near }); all.push(state); } return { state, all, now };
}
const ons = (r: Ride) => r.all.map((s) => s.on).filter((o, i, a) => o !== a[i - 1]);

test('round the loop: on it all the way, always further, and done only at the end', () => {
  const r = ride(begin(LOOP), LOOP.line); assert.deepEqual(ons(r), ['on', 'done']); assert.ok(r.all.slice(0, -10).every((s) => s.on === 'on'), 'its start is where it ends, and that isn’t the end');
  for (const [i, s] of r.all.entries()) { assert.ok(Math.abs(s.along + s.left - LOOP.distance) <= 1); if (i) assert.ok(s.along >= r.all[i - 1]!.along - 15 && s.along - r.all[i - 1]!.along < 60, `${i}: ${r.all[i - 1]!.along} to ${s.along}`); } assert.equal(r.state.left, 0); assert.equal(r.state.up, 0); assert.equal(r.all[0]!.up, LOOP.climb); assert.ok(r.all.every((s, i) => !i || s.up! <= r.all[i - 1]!.up! + 2));
  assert.equal(step(r.state, { at: r.now + 5000, lat: 51.3, lon: 0, near: 5 }), r.state, 'and it stays done');
});
test('a figure of eight, straight on at the crossing', () => {
  const eight = path(...Array.from({ length: 201 }, (_, i): [number, number] => { const t = i / 200 * 2 * Math.PI; return [Math.sin(t) * 900, Math.sin(2 * t) * 450]; })), r = ride(begin(wayFor(eight)), eight); assert.deepEqual(ons(r), ['on', 'done']); assert.ok(r.all.every((s, i) => !i || Math.abs(s.along - r.all[i - 1]!.along) < 60));
});
test('there and back on one road, and turning where the route does', () => { const there = path([0, 0], [3000, 0], [3000, 1500], [3000, 0], [0, 0]), r = ride(begin(wayFor(there)), there); assert.deepEqual(ons(r), ['on', 'done']); assert.ok(r.all.every((s, i) => !i || Math.abs(s.along - r.all[i - 1]!.along) < 60)); });
test('joined half way along the way home: on the wrong half until they’ve gone the wrong way on it, then right', () => {
  const there = path([0, 0], [4000, 0], [0, 0]), r = ride(begin(wayFor(there)), there, { from: 6000 }); assert.ok(r.all.findIndex((s) => s.along > 6000) < 40); assert.equal(r.state.on, 'done');
});
test('joined half way: from there on, and the end is still the end', () => {
  const line = path([0, 0], [10_000, 0]); let s = begin(wayFor(line)); s = step(s, { at: START, lat: put(-400, 300)[0], lon: put(-400, 300)[1], near: 5 }); assert.equal(s.on, 'before'); assert.deepEqual(s.back, { bearing: 127, metres: 500 }); assert.deepEqual([s.along, s.left], [0, 10_000]);
  const r = ride(begin(wayFor(line)), path([5000, 600], [5000, 0], [10_000, 0])); assert.deepEqual(ons(r), ['before', 'on', 'done']); assert.ok(r.all.find((x) => x.on === 'on')!.along > 4900);
});
test('near it and then away again, before ever being on it, isn’t leaving it', () => { const r = ride(begin(wayFor(path([0, 0], [5000, 0]))), path([1000, 300], [1000, 80], [1400, 80], [1400, 400])); assert.deepEqual(ons(r), ['before', 'on', 'before']); });
test('ten minutes at a café', () => {
  const r = ride(begin(LOOP), LOOP.line, { to: 12_000 }), was = r.state.along, [lat, lon] = at(LOOP.line, 12_000), rnd = shaky(3); let { state, now } = r; for (let i = 0; i < 600; i++) { state = step(state, { at: now += 1000, lat: lat + rnd() * 30 / K, lon: lon + rnd() * 30 / K, near: 12 }); assert.equal(state.on, 'on'); assert.ok(Math.abs(state.along - was) < 60, `${i}: ${was} to ${state.along}`); assert.ok(!state.against); }
  assert.deepEqual(ons(ride({ state, now, all: [] }, LOOP.line, { from: 12_000 })), ['on', 'done']);
});
test('one fix two kilometres off, or one that says it’s no good, changes nothing', () => {
  const r = ride(begin(LOOP), LOOP.line, { to: 5000 }), far = step(r.state, { at: r.now + 1000, lat: r.state.mind.last!.lat + .018, lon: r.state.mind.last!.lon, near: 5 }); assert.equal(far, r.state);
  // (each where they are, so that nothing but what's wrong with it is why)
  const here = { lat: r.state.mind.last!.lat, lon: r.state.mind.last!.lon }; assert.notEqual(step(r.state, { ...here, at: r.now + 1000, near: 5 }), r.state);
  for (const bad of [{ near: 80 }, { near: NaN }, { near: -1 }, { lat: NaN }, { at: r.now - 5000 }, { at: r.now }] as Partial<Fix>[]) assert.equal(step(r.state, { ...here, at: r.now + 1000, near: 5, ...bad }), r.state, JSON.stringify(bad)); assert.deepEqual(ons(ride({ ...r, all: [] }, LOOP.line, { from: 5000 })), ['on', 'done']);
});
test('off it after three fixes and ten seconds, with the way back, and on again within 25 m', () => {
  const line = path([0, 0], [10_000, 0]), a = ride(begin(wayFor(line)), line, { to: 4000, spread: 0 }); assert.equal(a.state.on, 'on'); const away = path([4000, 0], [4000, 400]), b = ride({ ...a, all: [] }, away, { every: 1, spread: 0, kmh: 18 }), gone = b.all.findIndex((s) => s.on === 'off');
  // 5 m a second: past 43 m at the ninth, and ten seconds from then
  assert.ok(gone >= 18 && gone <= 20, `${gone}`); assert.ok(Math.abs(b.state.along - 4000) <= 45, 'where they left it'); assert.deepEqual(b.state.back, { bearing: 180, metres: 400 }); assert.deepEqual(b.state.left, 10_000 - b.state.along);
  const back = ride({ ...b, all: [] }, path([4000, 400], [4600, 400], [4600, 0]), { every: 1, spread: 0, kmh: 18 }), on = back.all.findIndex((s) => s.on === 'on'); assert.deepEqual(ons(back), ['off', 'on']); assert.ok(back.all[on - 1]!.back!.metres <= 31 && back.all[on - 1]!.back!.metres >= 24); assert.ok(Math.abs(back.state.along - 4600) < 5); assert.ok(!back.state.back);
});
test('a corner cut is caught up with, and a tunnel is only a gap', () => {
  const line = path([0, 0], [2000, 0], [2000, 3000], [4000, 3000], [4000, 6000]), a = ride(begin(wayFor(line)), line, { to: 1000 }), r = ride(a, path([1000, 0], [2000, 1500], [2000, 3000], [4000, 3000], [4000, 6000])); assert.deepEqual(ons(r), ['on', 'off', 'on', 'done']);
  const t = ride({ ...a, now: a.now + 5 * 60e3 }, line, { from: 2900 }); assert.deepEqual(ons(t), ['on', 'done']);
});
test('a loop begun the wrong way round isn’t finished, and is said', () => {
  const back = LOOP.line.toReversed(), r = ride(begin(LOOP), back); assert.ok(!r.all.some((s) => s.on === 'done')); const wrong = r.all.filter((s) => s.against).length; assert.ok(wrong > r.all.length * .9, `${wrong} of ${r.all.length}`);
  // and someone who goes back for a dropped glove hasn't turned round for good
  const a = ride(begin(LOOP), LOOP.line, { to: 9000 }), b = ride({ ...a, all: [] }, LOOP.line, { from: 9000, to: 8940 }); assert.ok(!b.all.some((s) => s.against)); const c = ride({ ...b, all: [] }, LOOP.line, { from: 8940, to: 8500 }); assert.ok(c.state.against); const d = ride({ ...c, all: [] }, LOOP.line, { from: 8500 }); assert.ok(!d.state.against); assert.deepEqual(ons(d), ['on', 'done']);
});
test('a loop given up on, and gone home the way they came, isn’t finished', () => {
  const lap = path([0, 0], [3000, 0], [3000, 3000], [0, 3000], [0, 0]), r = ride(begin(wayFor(lap)), path([0, 0], [1600, 0], [0, 0])); assert.deepEqual(ons(r), ['on']); assert.ok(r.state.against && r.state.along < 30, `${r.state.along}`);
});
test('waiting about at the start isn’t riding it, so the end isn’t near', () => {
  const lap = path([0, 0], [3000, 0], [3000, 3000], [0, 3000], [0, 0]), rnd = shaky(11); let state = begin(wayFor(lap)), now = START; for (let i = 0; i < 1200; i++) state = step(state, { at: now += 1000, lat: put(0, rnd() * 40)[0], lon: put(20 + rnd() * 40, 0)[1], near: 15 });
  assert.equal(state.on, 'on'); assert.ok(state.mind.ridden < 100, `${state.mind.ridden}`); const r = ride({ state, now, all: [] }, path([0, 0], [-400, -100], [0, 0], [600, 0])); assert.ok(!r.all.some((s) => s.on === 'done')); assert.ok(Math.abs(r.state.along - 600) < 30);
});
test('one that ends somewhere else can be joined just before it does, and is still finished', () => {
  const line = path([0, 0], [8000, 0]); assert.deepEqual(ons(ride(begin(wayFor(line)), line, { from: 7700 })), ['on', 'done']); const [lat, lon] = put(7995, 0); let s = begin(wayFor(line)); for (let i = 0; i < 60; i++) s = step(s, { at: START + i * 1000, lat, lon, near: 5 }); assert.equal(s.on, 'on', 'and standing at the end of it isn’t having ridden there');
});
test('what’s next: the turn, the climb and the stop, each counted down to in the route’s own metres', () => {
  const line = path([0, 0], [10_000, 0]), flat = Array.from({ length: 501 }, (_, i) => i < 100 ? 50 : i > 200 ? 150 : 50 + (i - 100)), way = wayFor(line, { heights: flat, climb: 100, distance: 10_200, turns: [[4080, 'right'], [1020, 'left']], stops: [{ lat: 0, lon: 0, kind: 'water', at: 2040 }, { lat: 0, lon: 0, kind: 'cafe', label: 'The Mill', at: 8160 }] });
  const a = begin(way); assert.deepEqual([a.on, a.left, a.up, a.next, a.stop, a.climb], ['before', 10_200, 100, { turn: 'left', in: 1020 }, { label: 'Water', kind: 'water', in: 2040 }, { in: 2040, left: 2040, up: 100, grade: 4.9 }]);
  const s = ride(a, line, { to: 3000, spread: 0 }).state; assert.ok(Math.abs(s.along - 3060) <= 1, `${s.along}`); assert.deepEqual([s.next!.turn, s.next!.in, s.stop!.label], ['right', 1020, 'The Mill']); assert.ok(Math.abs(s.up! - 50) <= 3, 'to one rise'); assert.deepEqual(s.climb, { in: 0, left: 1020, up: 50, grade: 4.9 }); const end = ride(a, line, { spread: 0 }).state; assert.deepEqual([end.on, end.left, end.up, end.next, end.stop, end.climb], ['done', 0, 0, undefined, undefined, undefined]);
  assert.equal(begin(wayFor(line)).up, null); assert.equal(ride(begin(wayFor(line)), line, { to: 500 }).state.climb, undefined);
});
test('a day’s fixes on the longest line there may be are nothing to a phone', () => { const long: Line = Array.from({ length: 12_000 }, (_, i) => put(i * 40, Math.sin(i / 50) * 800)), t = process.cpuUsage(); ride(begin(wayFor(long)), path([0, 300], [9000, 5000]), { every: 1 }); assert.ok(process.cpuUsage(t).user < 1.5e7); });

const FIXTURE = new URL('../../../ios/Fixtures/follow.json', import.meta.url);
interface Case { name: string; line: string; /** seconds from the start, where, how near, and what it is from then until the next that says */ fixes: [secs: number, lat: number, lon: number, near: number, on?: State['on']][] }
test('the iPhone app’s own list of fixes, which it must answer the same', () => {
  const { cases } = JSON.parse(readFileSync(FIXTURE, 'utf8')) as { cases: Case[] }; assert.ok(cases.length >= 5);
  for (const c of cases) { let s = begin(wayFor(decode(c.line))), want: string = 'before'; for (const [i, [secs, lat, lon, near, on]] of c.fixes.entries()) { s = step(s, { at: START + secs * 1000, lat, lon, near }); want = on ?? want; assert.equal(s.on, want, `${c.name}, fix ${i}`); } }
});
