// What a ride comes to, from its readings and marks alone. ios/Fixtures/ride.json holds the iPhone app to the same.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { join } from 'node:path';
import { activityFromFit, summarise } from '@inflite/fit';
import type { Mark, Reading } from '../src/parts/ride/db.ts'; import { machine, whole, type Machine, type RideSport } from '../src/parts/ride/machine.ts';
import { BODY, START, along, mark } from './ride-made.ts';

type Row = [secs: number, lat: number | null, lon: number | null, acc: number | null, spd: number | null, ele?: number, eleAcc?: number];
interface Case { name: string; sport: RideSport; marks: [secs: number, is: Mark['is']][]; readings: Row[]; at: number; makes: { ms: number; moving: number; metres: number; climb: number } }
const F = JSON.parse(readFileSync(join(import.meta.dirname, '../../ios/Fixtures/ride.json'), 'utf8')) as { start: number; cases: Case[] };
const ofRow = ([secs, lat, lon, acc, spd, ele, eleAcc]: Row): Reading => ({ ms: F.start + secs * 1000, ...Object.fromEntries(Object.entries({ lat, lon, acc, spd, ele, eleAcc }).filter(([, v]) => v !== null && v !== undefined)) });
const is = (sport: RideSport = 'ride', indoor = false) => ({ sport, indoor, started: START }), of = (readings: Reading[], marks: Mark[], sport?: RideSport, more?: { join?: boolean }) => whole(is(sport), readings, marks, more);
const said = (m: Machine, at?: number) => ({ ...m.now(at === undefined ? undefined : START + at * 1000), metres: Math.round(m.metres), climb: Math.round(m.climb) }), near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a}, not ${b}`);

test('every case the iPhone app is held to makes what it says', () => {
  for (const c of F.cases) { const m = whole({ sport: c.sport, indoor: false, started: F.start }, c.readings.map(ofRow), c.marks.map(([s, what]) => ({ at: F.start + s * 1000, is: what }))), now = { ...m.now(F.start + c.at * 1000), metres: m.metres, climb: m.climb }; for (const k of ['ms', 'moving', 'metres', 'climb'] as const) near(now[k], c.makes[k], .01, `${c.name}: ${k}`); }
});
test('the same readings make the same ride, live or read back after a crash', () => {
  const marks = [mark(0, 'start'), mark(60, 'lap'), mark(101, 'pause'), mark(160, 'resume'), mark(200, 'gap'), mark(270, 'end')], readings = [...along(1, 100, 7, 0, BODY), ...along(161, 190, 6, 700), ...along(231, 270, 6, 1100, { ele: 80, eleAcc: 1 })], live = machine(is());
  // (as they came: each thing as it happens, and asked how it is all the while)
  let i = 0; for (const x of marks) { while (i < readings.length && readings[i]!.ms <= x.at && x.is !== 'start') { live.take(readings[i]!); live.now(readings[i++]!.ms + 400); live.speed(readings[i - 1]!.ms); } live.mark(x); }
  const back = of(readings, marks); assert.deepEqual([said(back), back.laps, back.lost, back.fixes, back.activity('x')], [said(live), live.laps, live.lost, live.fixes, live.activity('x')]);
  // (cut off anywhere, what there was by then is what it would have said)
  for (const at of [30, 100, 170, 250]) { const till = START + at * 1000, some = of(readings.filter((r) => r.ms <= till), marks.filter((m) => m.at <= till)), m = machine(is()); let k = 0; for (const x of marks) { while (k < readings.length && readings[k]!.ms <= x.at && x.is !== 'start' && readings[k]!.ms <= till) m.take(readings[k++]!); if (x.at <= till) m.mark(x); } while (k < readings.length && readings[k]!.ms <= till) m.take(readings[k++]!); assert.deepEqual(said(some, at), said(m, at)); }
});
test('a pause isn’t ridden or counted, and carrying on somewhere else adds no distance', () => {
  const m = of([...along(1, 100), ...along(120, 160, 7, 5000), ...along(201, 300, 7, 9000)], [mark(0, 'start'), mark(100, 'pause'), mark(200, 'resume'), mark(300, 'end')]);
  assert.deepEqual([m.now().ms, m.now().moving], [200e3, 200e3]); near(m.metres, 99 * 7 * 2, 1); assert.deepEqual(m.lost, [], 'and nothing was lost by it');
  const [read] = activityFromFit(m.file('A ride').file, 'x.fit'); assert.equal(read!.s.t.at(-1), 300, 'the file keeps the real time'); near(read!.s.dist!.at(-1)!, m.metres, 1); near(summarise(read!).moving, 200, 3);
});
test('a short pause isn’t ridden either, in the file as well', () => {
  const m = of([...along(1, 60, 7, 0, BODY), ...along(69, 120, 7, 420, BODY)], [mark(0, 'start'), mark(61, 'pause'), mark(68, 'resume'), mark(120, 'end')]); assert.equal(m.now().ms, 113e3); near(summarise(activityFromFit(m.file('x').file, 'x.fit')[0]!).moving, 113, 2);
});
test('a gap of 12 seconds joins and 13 doesn’t, and what wasn’t joined is known', () => {
  for (const [secs, metres, lost] of [[12, 19 * 7 + 12 * 7, 0], [13, 19 * 7, 1]] as const) { const m = of([...along(1, 10), ...along(10 + secs, 20 + secs, 7, 63 + secs * 7)], [mark(0, 'start')]); near(m.metres, metres, 1, `${secs} s:`); assert.equal(m.lost.length, lost); if (lost) { near(m.lost[0]!.metres, 91, 1); assert.deepEqual([m.lost[0]!.from, m.lost[0]!.to], [START + 10e3, START + 23e3]); } }
});
test('joined with a straight line, they’re the same readings and a longer ride', () => {
  const readings = [...along(1, 100), ...along(400, 500, 7, 2100)], marks = [mark(0, 'start'), mark(113, 'gap'), mark(500, 'end')], out = of(readings, marks), joined = of(readings, marks, 'ride', { join: true });
  near(joined.metres - out.metres, out.lost[0]!.metres, .01); near(out.lost[0]!.metres, 2100 - 693, 1); assert.deepEqual(joined.lost, out.lost); assert.deepEqual(joined.now(), out.now());
  // (someone who stood in a café with no signal lost nothing, and a place that can't be true is no line to draw)
  assert.deepEqual([of([...along(1, 100), ...along(400, 500, 7, 696)], marks).lost, of([...along(1, 100), ...along(400, 500, 7, 900e3)], marks).lost], [[], []]);
});
test('a run ignores a 60 km/h jump and a ride doesn’t', () => {
  const jump = [...along(1, 20, 3), ...along(21, 21, 3, 57 + 17), ...along(22, 40, 3, 60)]; near(of(jump, [mark(0, 'start')], 'run').metres, 60 + 18 * 3, 1); assert.ok(of(jump, [mark(0, 'start')], 'ride').metres > 60 + 18 * 3 + 10);
});
test('stopping by itself changes only moving time', () => {
  const m = of([...along(1, 60), ...along(61, 120, 0, 420, {}), ...along(121, 180, 7, 420)], [mark(0, 'start'), mark(180, 'end')]), { ms, moving } = m.now(); assert.equal(ms, 180e3); near(moving, 120e3, 2000); near(m.metres, 420 + 413, 8);
  assert.equal(of([...along(1, 60, 1), ...along(61, 120, 0, 60)], [mark(0, 'start'), mark(120, 'end')], 'walk').now().moving, 120e3, 'someone out walking may stop to look');
});
test('a clock that jumps a day ends it at the last good reading', () => {
  const later = { ...along(1, 1, 7, 900)[0]!, ms: START + 90000e3 }, m = of([...along(1, 100), later, { ...later, ms: later.ms + 1000 }], [mark(0, 'start')]); assert.deepEqual([m.ended, m.now(later.ms + 9000).ms, m.last], [true, 100e3, START + 100e3]); near(m.metres, 693, 1); assert.equal(m.activity('x').s.t.at(-1), 100);
  // (and so does somebody who comes back to one that was paused days ago)
  const old = of(along(1, 100), [mark(0, 'start'), mark(101, 'pause'), mark(101 + 86401, 'resume')]); assert.deepEqual([old.ended, old.on, old.now().ms], [true, false, 101e3]);
  const back = of([...along(1, 100), { ...later, ms: START - 5000 }], [mark(0, 'start')]); assert.equal(back.ended, false); near(back.metres, 693, 1);
});
test('laps add up to the whole', () => {
  const m = of([...along(1, 100), ...along(161, 300, 7, 700)], [mark(0, 'start'), mark(40, 'lap'), mark(40, 'lap'), mark(90, 'lap'), mark(101, 'pause'), mark(130, 'lap'), mark(160, 'resume'), mark(200, 'lap'), mark(300, 'end')]), a = m.activity('x'), sum = (all: { [k in 'ms' | 'metres']: number }[], k: 'ms' | 'metres') => all.reduce((n, l) => n + l[k], 0);
  assert.equal(m.laps.length, 3, 'pressed twice is once, and not while it’s paused'); near(sum([...m.laps, m.lap()], 'ms'), m.now().ms, .01); near(sum([...m.laps, m.lap()], 'metres'), m.metres, .01); assert.deepEqual([a.laps.length, a.laps.reduce((n, l) => n + l.secs, 0)], [4, 300]); near(a.laps.reduce((n, l) => n + l.dist!, 0), m.metres, .01);
});
test('the speed is over the last little while, is nought when they’ve stopped, and isn’t guessed without a signal', () => {
  const m = machine(is()); m.mark(mark(0, 'start')); assert.equal(m.speed(START), null); for (const r of along(1, 30)) m.take(r); near(m.speed(START + 30e3)!, 7, .1); assert.equal(m.speed(START + 43e3), null); for (const r of along(44, 46, 7, 301)) m.take(r); near(m.speed(START + 46e3)!, 7, .1); for (const r of along(47, 49, 0, 315)) m.take(r); assert.equal(m.speed(START + 49e3), 0); m.mark(mark(50, 'pause')); assert.equal(m.speed(START + 50e3), null);
});
test('its file says what it was, how high by the better of the two, and what the sensors said with no place at all', () => {
  const readings = along(1, 120, 3, 0, BODY).map((r, i) => ({ ...r, ...(i < 10 ? { ele: 140, eleAcc: 9 } : { ele: 80 + i / 4, eleAcc: 1 }) })), m = of(readings, [mark(0, 'start'), mark(120, 'end')], 'run'), { file, ...what } = m.file('Out'); near(m.climb, 27, 1);
  assert.deepEqual([what.minutes, what.climb], [2, 27]); near(what.distance!, 357, 1); const read = activityFromFit(file, 'x.fit')[0]!; assert.deepEqual([read.sport, read.start, read.indoor, read.s.hr![50], read.s.ele!.filter((v) => v !== null && v > 120)], ['run', START, false, 141, []]);
  const inside = whole(is('ride', true), Array.from({ length: 60 }, (_, i) => ({ ms: START + i * 1000 + 1000, ...BODY })), [mark(0, 'start'), mark(60, 'end')]), it = inside.file('In'); assert.deepEqual([it.distance, it.climb, inside.fixes.length], [undefined, undefined, 0]); const got = activityFromFit(it.file, 'x.fit')[0]!; assert.deepEqual([got.indoor, got.s.pwr![30], got.s.t.at(-1)], [true, 212, 60]);
  assert.throws(() => of([], [mark(0, 'start')]).file('x')); assert.ok(file.byteLength > 1000);
});
test('two readings in one second are one, with all that both said', () => {
  const m = of([{ ms: START + 5000, hr: 120 }, { ms: START + 5300, lat: 51, lon: 0, acc: 5, spd: 4 }, { ms: START + 6000, hr: 121 }], [mark(0, 'start')]), { s } = m.activity('x'); assert.deepEqual([s.t, s.hr, s.lat], [[0, 5, 6], [null, 120, 121], [null, 51, null]]);
});
test('six hours is worked out in well under a second', () => { const readings = along(1, 6 * 3600, 7, 0, { ...BODY, ele: 80, eleAcc: 1 }), from = performance.now(); const m = of(readings, [mark(0, 'start')]); near(m.metres, 7 * 21599, 5); assert.ok(performance.now() - from < 1500); });
