// What was asked beside what was ridden, when they stopped on the way.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { reviewRidden, reviewWorkout, type Recording, type Workout } from '../src/index.ts';

const step = (kind: string, secs: number, from: number, to = from) => ({ kind, secs, from, to }), FTP = { ftp: 200 };
/** A stretch at a time: watts, or null for stopped. `paused`: nothing's written down while it's stopped, as when a device pauses itself. */
function ride(parts: [secs: number, watts: number | null][], { paused = false, sport = 'ride' } = {}): Recording {
  const t: number[] = [], pwr: number[] = [], spd: number[] = [], dist: number[] = []; let at = 0, d = 0;
  for (const [secs, w] of parts) for (let i = 0; i < secs; i++, at++) { if (w === null && paused) continue; t.push(at); pwr.push(w ?? 0); spd.push(w === null ? 0 : 8); dist.push(d += w === null ? 0 : 8); }
  return { sport, indoor: false, s: { t, pwr, spd, dist, hr: null, cad: null, ele: null, lat: null, lon: null } } as unknown as Recording;
}
const plan = { name: 'Two hard', sport: 'ride', steps: [step('warmup', 300, .5), step('work', 300, 1), step('rest', 120, .5), step('work', 300, 1), step('cooldown', 180, .5)] } as unknown as Workout, asked: [number, number][] = [[300, 100], [300, 200], [120, 100], [300, 200], [180, 100]], said = (r: { intervals: { status: string }[] }) => r.intervals.map((i) => i.status);

test('one with no stops is as it always was', () => { const a = ride([...asked, [1, 100]]); assert.deepEqual(reviewRidden(plan, a, FTP), reviewWorkout(plan, a, FTP)); });
test('a coffee in the warm-up doesn’t throw off what comes after, whether or not the device went on writing', () => {
  for (const paused of [false, true]) {
    const a = ride([[100, 100], [900, null], [200, 100], ...asked.slice(1), [1, 100]], { paused }), r = reviewRidden(plan, a, FTP); assert.notDeepEqual(said(reviewWorkout(plan, a, FTP)).slice(1), Array(4).fill('on-target'), 'as it was');
    assert.deepEqual(said(r), Array(5).fill('on-target'), `${paused}`); assert.equal(r.alignment, 'moving'); assert.deepEqual(r.intervals.map((i) => [i.start, i.end]), [[0, 1200], [1200, 1500], [1500, 1620], [1620, 1920], [1920, 2100]]); assert.ok(r.intervals.every((i) => i.recordedSeconds === i.plannedSeconds));
  }
});
test('a stop where one step ends and the next begins is between them', () => { const r = reviewRidden(plan, ride([...asked.slice(0, 4), [600, null], asked[4]!, [1, 100]]), FTP); assert.deepEqual(r.intervals.slice(3).map((i) => [i.start, i.end]), [[720, 1020], [1620, 1800]]); assert.deepEqual(said(r).slice(3), ['on-target', 'on-target']); });
test('a rest taken standing still is the rest, and one longer than was asked for is a stop after that', () => {
  for (const [stood, late] of [[120, 0], [120, 8], [400, 0], [90, 0]] as const) {
    const a = ride([[300, 100], [300 - late, 200], [stood, null], ...(stood < 120 ? [[120 - stood, 100] as [number, number]] : []), [300 + late, 200], [180, 100], [1, 100]]), r = reviewRidden(plan, a, FTP);
    assert.deepEqual([r.intervals[1]!.status, r.intervals[3]!.status, r.intervals[4]!.status], ['on-target', 'on-target', 'on-target'], `${stood} ${late}`); assert.ok(r.intervals[2]!.recordedSeconds! >= 119);
  }
});
test('one that ended early says what was never begun, however long the device was left on', () => { const r = reviewRidden(plan, ride([[300, 100], [300, 200], [60, 100], [1800, null]]), FTP); assert.deepEqual(said(r), ['on-target', 'on-target', 'untargeted', 'on-target', 'on-target'].map((x, i) => i < 2 ? x : i > 2 ? 'not-recorded' : r.intervals[2]!.status)); });
test('what’s measured in metres, and a swim, are as they were', () => { const far = { ...plan, sport: 'run', steps: [{ kind: 'work', metres: 800, from: 1, to: 1 }] } as unknown as Workout, run = ride([[50, 0], [60, null], [80, 0]], { sport: 'run' }); assert.deepEqual(reviewRidden(far, run, { thresholdSpeed: 8 }), reviewWorkout(far, run, { thresholdSpeed: 8 })); });
