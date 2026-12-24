// Explore: any figure by week or month, and how two go together. Pure sums, on a Tuesday in December.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { figuresKnown, overTime, figureOf, spanFor, together, type Line } from '../src/screens/fitness/explore-said.ts'; import { units } from '../src/parts/words.ts';

const TODAY = '2026-12-22', a = (day: string, o: Partial<Line> = {}): Line => ({ id: `itm_${day}`, day, title: 'Out', minutes: 60, load: 50, ...o }), keys = (all: Line[]) => figuresKnown(all, 'ride').map((f) => f.key), by = (k: string) => figureOf(k, 'ride')!;
test('a figure nobody has recorded isn’t offered', () => {
  assert.deepEqual(keys([]), []); assert.deepEqual(keys([a('2026-12-01')]), ['load', 'time']); assert.deepEqual(keys([a('2026-12-01', { distance: 9000, climb: 0 }), a('2026-12-02', { power: 200, heart: 140, share: .8, work: 700, cadence: 88 })]), ['load', 'time', 'distance', 'work', 'power', 'share', 'beat', 'heart', 'cadence'], 'nor one that’s only ever nought');
});
test('what’s asked for is enough for a year of months, whichever day it is', () => { assert.deepEqual(spanFor(TODAY), { from: '2026-01-01', to: '2026-12-23' }); assert.deepEqual(spanFor('2026-02-28'), { from: '2025-03-01', to: '2026-03-01' }); assert.ok(spanFor('2028-02-29').from === '2027-03-01'); });
test('what’s done is added up, from the Monday, and a week with nothing in it is nought', () => {
  const o = overTime([a('2026-11-30', { distance: 10_000 }), a('2026-12-06', { distance: 20_000 }), a('2026-12-21', { distance: 5000 })], by('distance'), 'week', TODAY); assert.equal(o.points.length, 26);
  assert.deepEqual(o.points.slice(-5).map((p) => p.value), [null, 30, 0, 0, 5], 'and before they began it isn’t known'); assert.deepEqual(o.points.slice(-4).map((p) => p.said), ['30 km', 'Nothing recorded', 'Nothing recorded', '5 km so far']); assert.equal(o.points.at(-5)!.said, 'Nothing recorded', 'what’s asked for is a year, and they may have begun before it'); assert.equal(o.first, 25); assert.equal(o.kind, 'bar'); assert.deepEqual(o.points.slice(0, 6).map((p) => p.tick), [undefined, 'Jul', undefined, undefined, undefined, 'Aug'], 'no two names on top of each other'); assert.equal(o.points.at(-1)!.at, 'This week');
});
test('how hard is averaged, and a week with nothing in it is a gap', () => {
  const o = overTime([a('2026-11-30', { power: 200 }), a('2026-12-01', { power: 220 }), a('2026-12-02'), a('2026-12-21', { power: 230 })], by('power'), 'week', TODAY); assert.deepEqual(o.points.slice(-4).map((p) => p.value), [210, null, null, 230]); assert.equal(o.kind, 'line'); assert.equal(o.points.at(-1)!.said, '230 W so far'); assert.equal(o.points.at(-3)!.said, 'Nothing recorded');
});
test('a week they went out in, without the figure, is a gap and not a nought', () => {
  const weeks = Array.from({ length: 8 }, (_, i) => a(new Date(Date.parse('2026-10-26') + i * 7 * 864e5).toISOString().slice(0, 10), i < 4 ? { work: 800 } : {})), o = overTime([...weeks, a(TODAY)], by('work'), 'week', TODAY); assert.deepEqual(o.points.slice(-9).map((p) => p.value), [800, 800, 800, 800, null, null, null, null, null]); assert.equal(o.said, '800 kJ in a usual week, and holding steady.');
  const far = overTime([a('2026-12-01', { distance: 50_000 }), a('2026-12-08'), a('2026-12-15', { distance: 50_000 }), a(TODAY)], by('distance'), 'week', TODAY); assert.equal(far.said, '50 km in a usual week.');
  const flat = overTime([a('2026-12-01', { climb: 300 }), a('2026-12-08', { climb: 0 }), a(TODAY)], by('climb'), 'week', TODAY).points.at(-3)!; assert.equal(flat.value, 0); assert.match(flat.said!, /^0 .*of climbing$/, 'and one that was flat says so');
});
test('kept from before, it ends where what’s known does, and says up to when', () => {
  const all = ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30'].map((d) => a(d, { load: 300 })), o = overTime(all, by('load'), 'week', TODAY, '2026-12-02'); assert.equal(o.points.length, 26); assert.deepEqual(o.points.slice(-4).map((p) => p.value), [300, 300, 300, 300]); assert.equal(o.points.at(-1)!.said, 'Load 300 up to 2 December'); assert.notEqual(o.points.at(-1)!.at, 'This week'); assert.equal(o.said, 'Load 300 in a usual week.');
  assert.equal(overTime([a(TODAY, { load: 40 })], by('load'), 'week', '2026-12-23', TODAY).points.at(-1)!.said, 'Load 40 so far', 'yesterday’s is of this week still'); assert.equal(overTime([a('2026-12-01', { load: 40 })], by('load'), 'week', TODAY, '2026-12-02').said, 'Load 40 up to 2 December.');
});
test('by month, across a new year, and in the units they read', () => {
  const all = [a('2025-12-31', { distance: 1609 * 10 }), a('2026-01-01', { distance: 1609 * 20 })]; units.value = { ...units.value, distance: 'mi' }; try { const o = overTime(all, by('distance'), 'month', '2026-01-15'); assert.equal(o.points.length, 12); assert.deepEqual(o.points.slice(-2).map((p) => [p.at, p.said]), [['December', '10 miles'], ['January', '20 miles so far']]); } finally { units.value = { ...units.value, distance: 'km' }; }
});
test('the sentence is of whole weeks, so a week that’s just begun never looks like falling', () => {
  const weeks = (f: (i: number) => number) => Array.from({ length: 10 }, (_, i) => a(new Date(Date.parse('2026-12-14') - i * 7 * 864e5).toISOString().slice(0, 10), { load: f(9 - i) })), said = (f: (i: number) => number) => overTime([...weeks(f), a(TODAY, { load: 1 })], by('load'), 'week', TODAY).said;
  assert.equal(said(() => 100), 'Load 100 in a usual week, and holding steady.'); assert.equal(said((i) => 100 + i * 20), 'Load 190 in a usual week, and rising.'); assert.equal(said((i) => 280 - i * 20), 'Load 190 in a usual week, and falling.'); assert.equal(overTime([a(TODAY, { load: 40 })], by('load'), 'week', TODAY).said, 'Load 40 so far this week.'); assert.equal(overTime([], by('load'), 'month', TODAY).said, '');
  assert.equal(overTime([a('2026-12-15', { load: 40 })], by('load'), 'week', TODAY).said, 'Load 40 in the one week there is so far.');
});
test('how two go together, in the order they go across', () => {
  const run = (y: (i: number) => number, n = 10) => together(Array.from({ length: n }, (_, i) => a(`2026-11-${String(28 - i).padStart(2, '0')}`, { minutes: 60 + i * 10, load: y(i) })), by('time'), by('load'), TODAY);
  const up = run((i) => 50 + i * 8); assert.equal(up.said, 'Time and load go closely together: as one goes up, so does the other.'); assert.deepEqual(up.dots.map((d) => d.x), [...up.dots.map((d) => d.x)].sort((p, q) => p - q)); assert.ok(up.line && up.line[0] === up.dots[0]!.x && up.line[2] === up.dots.at(-1)!.x); assert.deepEqual([up.dots[0]!.at, up.dots[0]!.said], ['Out, 28 November', '1 hour, load 50']);
  assert.match(run((i) => 200 - i * 8).said, /closely together: as one goes up, the other comes down\.$/); assert.equal(run((i) => i % 2 ? 90 : 50).said, 'Time and load hardly go together.'); const few = run((i) => i + 1, 7); assert.equal(few.said, 'There are only seven with both, which is too few to say how they go together.'); assert.equal(few.line, undefined); assert.equal(few.dots.length, 7);
  assert.equal(run(() => 50).said, 'Time and load hardly go together.', 'all the same one way'); const same = together(Array.from({ length: 9 }, () => a('2026-11-01')), by('time'), by('load'), TODAY); assert.equal(same.line, undefined); assert.equal(same.said, 'Time and load hardly go together.', 'and both'); assert.equal(together([], by('time'), by('load'), TODAY).said, '');
});
test('names are as they’re read in a line, and a foot’s cadence is steps', () => { assert.equal(figureOf('cadence', 'run')!.say(172), '172 steps a minute'); assert.equal(figureOf('cadence', 'ride')!.say(88), '88 turns a minute'); assert.equal(figureOf('share', 'ride')!.say(82), '82%'); assert.equal(figureOf('nothing', 'ride'), undefined); assert.equal(figureOf('constructor', 'ride'), undefined); });
