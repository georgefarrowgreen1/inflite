// Following a route, as it's said and counted: from a list of places, one a second or so, to a line of words, three figures and what there's to
// hear. Where someone is on it is @inflite/fit/route/follow.ts's, tried in route-turns.test.ts; here it's what's made of that.
import { afterEach, test } from 'node:test'; import assert from 'node:assert/strict';
import { alongs, apart, at, bearing, lengthOf, type Line, type Point } from '@inflite/fit/route/line.ts'; import { begin, type Fix, type State } from '@inflite/fit/route/follow.ts'; import type { RouteWay, Way } from '@inflite/fit/route/route.ts';
import { away, figuresOf, follower, joinsAt, minutesLeft, newsSaid, parted, pathBack, saidOf, sideOf, wayFrom } from '../src/screens/fitness/routes/follow-say.ts'; import { METRIC, units } from '../src/parts/words.ts';

afterEach(() => { units.value = METRIC; }); const miles = () => { units.value = { ...METRIC, distance: 'mi' }; };
/* A road on a moor: 6 km north, then 4 km east. There's a hill in the middle of the first part, a turn at its end, and a café on the second */
const K = 111_195, START: Point = [54.4, -.9], CORNER: Point = [54.4 + 6000 / K, -.9], END: Point = [CORNER[0], -.9 + 4000 / K / Math.cos(CORNER[0] * Math.PI / 180)], LINE: Line = [START, [54.4 + 3000 / K, -.9], CORNER, END], ALL = Math.round(lengthOf(LINE));
const heights = Array.from({ length: 101 }, (_, i) => { const m = i / 100 * ALL; return m < 2000 ? 100 : m < 3500 ? 100 + (m - 2000) * .06 : 190; }), WAY: RouteWay = { title: 'Over the moor', line: LINE, heights, distance: ALL, climb: 90, by: 'road', turns: [[6000, 'right']], stops: [{ ...{ lat: END[0], lon: -.88 }, kind: 'cafe', label: 'The Fenwick Kitchen', at: 8500 }] };
const T = Date.UTC(2026, 5, 2, 9), east = (p: Point, m: number): Point => [p[0], p[1] + m / K / Math.cos(p[0] * Math.PI / 180)];
/** Places along it, one every other second at 25 km/h. */
const ridden = (from: number, to: number, start = T, off = 0, line = LINE): Fix[] => { const along = alongs(line), n = Math.round(Math.abs(to - from) / 14); return Array.from({ length: n + 1 }, (_, i) => { const p = east(at(line, from + (to - from) * i / n, along), off); return { at: start + i * 2000, lat: p[0], lon: p[1], near: 6, speed: 7 }; }); };
const after = (all: Fix[]) => all.at(-1)!.at + 2000, state = (fixes: Fix[], way = WAY): State => { const f = follower(way); f.take(fixes, after(fixes)); return f.state; }, words = (s: State) => { const x = saidOf(s); return [x.over, x.main, x.under].filter(Boolean).join(' '); };

test('how far, as it’s read at a glance: in tens when it’s near, fifties further off, and in what they use', () => {
  assert.deepEqual([3, 17, 124, 249, 312, 780, 990, 1400, 12_300].map((m) => away(m)), ['10 m', '20 m', '120 m', '250 m', '300 m', '800 m', '1 km', '1.4 km', '12 km']);
  miles(); assert.deepEqual([12, 110, 300, 500, 1609, 3000].map((m) => away(m)), ['10 yards', '120 yards', '350 yards', '0.3 miles', '1 mile', '1.9 miles']);
});
test('which side it’s on goes by the way they’re facing, and by the compass while nobody knows', () => {
  assert.deepEqual([0, 45, 90, 170, 250, 330].map((b) => sideOf(b, 0)), ['straight ahead', 'to your right', 'to your right', 'behind you', 'to your left', 'straight ahead']); assert.equal(sideOf(10, 100), 'to your left'); assert.equal(sideOf(350, 260), 'to your right');
  assert.deepEqual([0, 44, 90, 200, 359].map((b) => sideOf(b, null)), ['north', 'north-east', 'east', 'south', 'north']);
});
test('before it: how far off its start is and which way, and it can be joined anywhere', () => {
  const s = state([{ at: T, lat: START[0] - 212 / K, lon: east(START, -212)[1], near: 6 }]); assert.equal(s.on, 'before'); assert.equal(words(s), 'The route starts 300 m north-east. You can join it anywhere.'); assert.equal(words(begin(WAY)), 'Finding you This is the whole route, until InFlite knows where you are.');
  assert.equal(state(ridden(3000, 3400)).on, 'on', 'half way along will do');
});
test('on it, the nearest of what’s ahead: a climb, the one they’re on, a turn and a stop', () => {
  assert.equal(words(state(ridden(0, 1200))), 'Climb in 800 m: 1.5 km at 6%'); assert.match(words(state(ridden(0, 2300))), /^Climb: 1\.2 km at 6%$/);
  // (a turn that's close is told of on a climb as well, and only one that is)
  const s = state(ridden(0, 5700)); assert.equal(words(s), 'Right in 300 m'); assert.equal(saidOf(s).turn, 'right'); assert.equal(words(state(ridden(0, 5990))), 'Right here'); const two = { ...WAY, turns: [[2500, 'slight-left'], [6000, 'right']] as [number, Way][] }; assert.equal(words(state(ridden(0, 2300), two)), 'Bear left in 200 m'); assert.match(words(state(ridden(0, 2100), two)), /^Climb: 1\.4 km/);
  assert.equal(words(state(ridden(0, 7000))), 'The Fenwick Kitchen in 1.5 km'); assert.equal(saidOf(state(ridden(0, 7000))).turn, undefined);
});
test('each turn in its own words, a roundabout with no exit, and with none known it’s the line that’s followed', () => {
  const say = (way: Way) => words(state(ridden(5000, 5800), { ...WAY, turns: [[6000, way]] })); assert.deepEqual((['left', 'slight-right', 'sharp-left', 'back', 'roundabout'] as Way[]).map(say), ['Left in 200 m', 'Bear right in 200 m', 'Sharp left in 200 m', 'Turn round in 200 m', 'Roundabout in 200 m']);
  const bare: RouteWay = { title: 'x', line: LINE, heights: null, distance: ALL, climb: null }; assert.equal(words(state(ridden(5000, 5800), bare)), 'Follow the line on the map.'); assert.equal(words(state(ridden(9000, 9600), WAY)), 'The end in 400 m');
});
test('going the other way along it, it says so', () => { assert.equal(words(state(ridden(4000, 3000))), 'You’re on the route. You’re going the other way.'); });
test('off it: on which side it is, then on again, and done at its end. Each is told of once', () => {
  const f = follower(WAY), heard: (string | null)[] = [], first = ridden(0, 3000), away_ = ridden(3000, 3400, after(first), 120), back = ridden(3400, 5000, after(away_)), rest = ridden(5000, ALL, after(back)), all: Fix[] = [];
  for (const fix of [...first, ...away_]) { all.push(fix); heard.push(f.take([...all], fix.at)); } assert.equal(f.state.on, 'off'); assert.equal(words(f.state), 'You’re off the route. It’s 120 m to your left.'); assert.deepEqual(heard.filter(Boolean), ['met', 'off']); assert.ok(Math.abs(f.state.along - 3000) < 60, 'where they left it');
  for (const fix of [...back, ...rest]) { all.push(fix); heard.push(f.take([...all], fix.at)); } assert.deepEqual(heard.filter(Boolean), ['met', 'off', 'on', 'done']); assert.equal(words(f.state), 'That’s the whole route. Your recording goes on until you finish it.');
  assert.deepEqual((['met', 'off', 'on', 'done'] as const).map((n) => newsSaid(n, state([...first, ...away_]))), ['You’re on the route.', 'You’re off the route. It’s 120 m to your left.', 'You’re back on the route.', 'That’s the whole route.']);
});
test('what’s read back after a reload is caught up with in silence, and so is a list that’s begun again', () => {
  const first = ridden(0, 3000), off = ridden(3000, 3400, after(first), 120), all = [...first, ...off], f = follower(WAY); assert.equal(f.take(all, after(all) + 60e3), null); assert.equal(f.state.on, 'off');
  assert.equal(f.take([...all], after(all)), null, 'the same again is nothing new'); const other = ridden(1000, 2000, T + 1); f.take(other, after(other) + 60e3); assert.equal(f.state.on, 'on'); assert.ok(Math.abs(f.state.along - 2000) < 30);
  // (hours of it, a second apart, are thinned: it's in the same place, and soon)
  const day = ridden(0, 9000).flatMap((x, i, a) => { const y = a[i + 1]; return y ? Array.from({ length: 24 }, (_, k) => ({ ...x, at: T + (i * 24 + k) * 1000, lat: x.lat + (y.lat - x.lat) * k / 24, lon: x.lon + (y.lon - x.lon) * k / 24, speed: .6 })) : []; }), g = follower(WAY); assert.ok(day.length > 15_000); g.take(day, after(day)); assert.ok(Math.abs(g.state.along - 9000) < 60, `${g.state.along}`);
});
test('hours nowhere near it are caught up with quickly, and where they are by now is still right', () => {
  // (away from it, every bit of the line has to be looked at for each place, so it's the places looked at that have to be few)
  let looks = 0; const far = ridden(0, 3000, T, 6000), hours = Array.from({ length: 15_000 }, (_, i) => { const x = far[i % far.length]!; return { at: T + i * 1000, get lat() { looks++; return x.lat; }, lon: x.lon, near: 6, speed: 7 } as Fix; }), f = follower(WAY);
  f.take(hours, after(hours)); assert.equal(f.state.on, 'before'); assert.ok(looks > 0 && looks < 2000, `${looks}`);
  const day = [...ridden(0, 3000), ...hours.map((x) => ({ ...x, at: x.at + 36e5 }))], g = follower(WAY); g.take(day, after(day)); assert.equal(g.state.on, 'off'); assert.ok(Math.abs(g.state.along - 3000) < 60, 'where they left it');
  const all = [...day, ...ridden(4000, 4700, after(day) + 6e5)]; const h = follower(WAY); h.take(all, after(all)); assert.equal(h.state.on, 'on'); assert.ok(Math.abs(h.state.along - 4700) < 30, `${h.state.along}`);
});
test('three figures: to go, to climb and about when it’ll be done; and what isn’t known isn’t guessed', () => {
  const read = (s: State, by: string | null) => figuresOf(s, by).map((r) => `${r.value} ${r.unit}`), s = state(ridden(0, 2300)); assert.deepEqual(read(s, '10:20'), ['7.7 km to go', '72 m to climb', '10:20 finish, about']); assert.deepEqual(figuresOf(s, '10:20').map((r) => r.said), ['7.7 km to go', '72 m left to climb', 'You’ll finish at about 10:20']);
  const bare = state(ridden(0, 2300), { ...WAY, heights: null, climb: null }); assert.deepEqual(figuresOf(bare, null).map((r) => [r.value, r.said]), [['7.7', '7.7 km to go'], ['–', 'How much climbing is left isn’t known'], ['–', 'When you’ll finish isn’t known yet']]); miles(); assert.deepEqual(read(s, '10:20').slice(0, 2), ['4.8 miles to go', '236 ft to climb']);
});
test('about how long is left goes by their usual speed, then by how it’s going today, standing still left out', () => {
  const whole = minutesLeft(begin(WAY), WAY, { ms: 0, metres: 0, up: 0 }, 'ride', { road: 30 }); assert.equal(whole, 28, '20 on the flat, three for the hill and five for junctions'); assert.ok(minutesLeft(begin(WAY), WAY, { ms: 0, metres: 0, up: 0 }, 'ride') > whole); assert.ok(minutesLeft(begin(WAY), WAY, { ms: 0, metres: 0, up: 0 }, 'walk') > 100);
  const off = state([{ at: T, lat: START[0] - 5000 / K, lon: START[1], near: 6 }]); assert.equal(off.on, 'before'); assert.equal(minutesLeft(off, WAY, { ms: 0, metres: 0, up: 0 }, 'ride', { road: 30 }), whole + 10, 'and there’s getting to it first');
  const f = follower(WAY), half = ridden(0, 5000), wait = Array.from({ length: 300 }, (_, i) => ({ ...half.at(-1)!, at: after(half) + i * 2000, speed: 0 })); f.take(half, after(half)); const so = { ...f.so }; assert.ok(Math.abs(so.metres - 5000) < 40 && Math.abs(so.ms - 5000 / 7 * 1000) < 40e3 && Math.abs(so.up - 90) <= 5, JSON.stringify(so)); f.take([...half, ...wait], after(wait)); assert.equal(f.so.ms, so.ms, 'ten minutes at a gate');
  const at_ = (ms: number) => minutesLeft(f.state, WAY, { ...so, ms }, 'ride'); assert.ok(at_(so.ms * 1.6) > at_(so.ms) && at_(so.ms) > at_(so.ms * .7)); assert.equal(minutesLeft({ ...f.state, on: 'done', left: 0, up: 0 }, WAY, so, 'ride'), 0);
});
test('the way ahead and the way behind part where they are, and meet there', () => {
  const s = state(ridden(0, 4000)), { behind, ahead } = parted(s, 4000); assert.equal(behind.length, 3); assert.deepEqual(behind.at(-1), ahead[0]); assert.ok(apart(ahead[0]!, at(LINE, 4000)) < 5); assert.deepEqual(ahead.slice(1), [CORNER, END]); assert.deepEqual(parted(s, 0), { behind: [], ahead: LINE }); assert.deepEqual(parted(s, ALL), { behind: LINE, ahead: [] });
});
test('what’s left of a way back is to where it meets the route, not to its end', () => {
  const from = east(at(LINE, 3400), 400), back: RouteWay = { title: 'x', line: [from, at(LINE, 3400), at(LINE, 4000)], heights: null, distance: 1000, climb: null }, m = joinsAt(back, LINE); assert.ok(m >= 360 && m <= 400, `${m}`); assert.equal(joinsAt({ ...back, line: [from, east(at(LINE, 4400), 400)] }, LINE), 1000, 'or to its end, if it never does');
});
test('the way back goes from here to a kilometre past where they left it, or to its end', () => {
  const first = ridden(0, 3000), s = state([...first, ...ridden(3000, 3400, after(first), 120)]), here = at(LINE, 3400), [a, b] = pathBack(s, here); assert.deepEqual(a, here); assert.ok(apart(b!, at(LINE, s.along + 1000)) < 2); const end = pathBack({ ...s, along: ALL - 300 }, here)[1]!; assert.ok(apart(end, END) < 1);
  // (and it's followed like any other, until it's left or the route's met)
  const w = wayFrom({ name: 'Quieter roads', distance: 1200, climb: 10, line: 'sgouHsv@os@j|DkvBvhFgxBfyI', heights: [100, 110], through: [0, 1200], off: [0, 0], ground: [], busy: [], turns: [[0, 'right'], [500, 'left']] } as never, 'gravel')!; assert.equal(w.by, 'gravel'); assert.deepEqual(w.turns, [[0, 'right'], [500, 'left']]); assert.ok(w.line.length > 2); assert.ok(bearing(w.line[0]!, w.line[1]!) >= 0); assert.equal(wayFrom({ line: '' } as never, 'road'), null);
  assert.equal([saidOf(s, { metres: 1240, state: { ...begin(w), on: 'on', next: { turn: 'left', in: 480 } } as State })].map((x) => `${x.over} ${x.main} ${x.under}`)[0], 'On your way back. Left in 500 m The dotted line joins the route in 1.2 km.');
});
