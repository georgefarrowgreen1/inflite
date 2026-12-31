// What's hard in a session, asked and done: by hand for each of the library's, and then ridden with a wobble, as nobody holds a target to the watt.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { WORKOUTS, askedIn, flatten, hardIn, isHard, measured, timed, workoutOf, zoneOf, type HardAsked, type Workout } from '../src/index.ts';

const n = { ftp: 250, run: 300, swim: 100 }, lib = (id: string): Workout => WORKOUTS.find((w) => w.id === id)!, round = (x: HardAsked) => [x.easy, x.hard, x.near, x.plain].map((v) => Math.round(v * 10) / 10), close = (a: number, b: number, by: number, what: string) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} and ${b}`);
/** Seconds in each of a ride's seven, held at what's asked with so much wobble. The same wobble every time it's run. */
function ridden(w: Workout, wobble: number): { zones: number[] } {
  let seed = 7; const next = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed + 1) / 4294967297; }, zones = Array.from({ length: 7 }, () => 0);
  for (const s of flatten(timed(w, n))) for (let i = 0; i < Math.round(s.secs); i++) zones[zoneOf((s.from + (s.to - s.from) * i / s.secs) * (1 + wobble * Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next()))).n - 1]!++;
  return { zones };
}

test('each of the library’s asks for what it says: easy, hard, how much of that’s near the line, and what doesn’t say', () => {
  const ASKED: Record<string, number[]> = {
    'endurance-90': [90, 0, 0, 0], 'long-3h': [180, 0, 0, 0], 'recovery-45': [45, 0, 0, 0], 'tempo-3x15': [80, 0, 0, 0], 'ss-3x12': [33, 36, 36, 0], 'ss-2x20': [32, 40, 40, 0], 'ftp-2x20': [41, 40, 0, 0], 'over-under': [37, 27, 0, 0], 'hill-6x3': [40, 18, 0, 0],
    'vo2-5x4': [45, 20, 0, 0], '30-30': [55, 15, 0, 0], 'sprints': [63, 2, 0, 0], 'ramp-test': [16, 12, 0, 0], 'ftp-20': [35, 25, 0, 0], 'free-ride': [0, 0, 0, 120], 'run-easy-40': [40, 0, 0, 0], 'run-tempo': [22, 20, 0, 0], 'run-long': [75, 0, 0, 0],
    // (so far, and not so long: 800 m at 1.06 of five minutes a kilometre is 3:46, and 100 m at 1:40 is just that)
    'run-800s': [40, 22.6, 0, 0], 'swim-css': [15.3, 16.7, 0, 0], 'swim-endurance': [34.9, 0, 0, 0], 'strength-heavy': [0, 0, 0, 39], 'core-25': [0, 0, 0, 21.3],
  };
  assert.deepEqual(WORKOUTS.map((w) => w.id).sort(), Object.keys(ASKED).sort());
  for (const w of WORKOUTS) { const x = askedIn(w, n); assert.deepEqual(round(x), ASKED[w.id], w.id); assert.ok(x.near <= x.hard); close(x.easy + x.hard + x.plain, measured(w as never, n).minutes, .5 + 1e-6, w.id); }
});
test('a step goes by the middle of what it’s asked at, and by its sport', () => {
  assert.deepEqual([isHard('ride', .9), isHard('ride', .899), isHard('run', .94), isHard('run', .95), isHard('swim', .95), isHard('row', .9)], [true, false, false, true, true, true]);
  const one = (sport: string, from: number, to?: number) => round(askedIn({ sport, steps: [{ kind: 'work', secs: 600, from, ...(to === undefined ? {} : { to }) }] }, n));
  assert.deepEqual(one('ride', .85, .95), [0, 10, 10, 0]); assert.deepEqual(one('ride', .8, .95), [10, 0, 0, 0]); assert.deepEqual(one('ride', .95), [0, 10, 0, 0]); assert.deepEqual(one('run', .95), [0, 10, 0, 0]); assert.deepEqual(one('run', .94), [10, 0, 0, 0]);
  // (a rest at the wall is rest, and nothing at all is nothing)
  assert.deepEqual(one('swim', 0), [10, 0, 0, 0]); assert.deepEqual(round(askedIn({ sport: 'ride', steps: [] }, {})), [0, 0, 0, 0]);
});
test('ridden just as it was asked, it comes out as it was asked; and an easy ride in its place doesn’t', () => {
  for (const [id, hard] of [['ss-3x12', 36], ['ss-2x20', 40], ['vo2-5x4', 20]] as const) { const w = lib(id), asked = askedIn(w, n);
    for (const wobble of [.02, .06, .12]) { const x = hardIn('ride', ridden(w, wobble), asked)!; assert.ok(x.hard >= hard * .9 && x.hard <= hard * 1.1, `${id} at ${wobble}: ${x.hard}`); close(x.known, measured(w as never, n).minutes, .5, id); } }
  // (one asked at .97 is far enough over to be held there, and is taken as it was ridden)
  close(hardIn('ride', ridden(lib('ftp-2x20'), .02), askedIn(lib('ftp-2x20'), n))!.hard, 40, .5, 'threshold');
  // (by itself, half a sweet spot falls under the line: that's why what was asked counts)
  close(hardIn('ride', ridden(lib('ss-3x12'), .06))!.hard, 18, 2, 'with no session');
  const easy = [.02, .06, .12].map((wobble) => hardIn('ride', ridden(lib('endurance-90'), wobble), askedIn(lib('ss-3x12'), n))!.hard); assert.ok(easy[0]! < 1 && easy[1]! < 7 && easy[2]! < 20, easy.join(' ')); assert.ok(hardIn('ride', ridden(lib('endurance-90'), .06), askedIn(lib('vo2-5x4'), n))!.hard < 1);
});
test('part of it near the line and part well over is counted whole, and tempo that was asked for isn’t hard', () => {
  const w: Workout = { id: 'x', sport: 'ride', kind: '', name: 'x', steps: [{ kind: 'steady', secs: 1800, from: .82 }, { kind: 'work', secs: 720, from: .9 }, { kind: 'work', secs: 1200, from: 1.15 }] }, asked = askedIn(w, n); assert.deepEqual(round(asked), [30, 32, 12, 0]);
  for (const wobble of [.02, .06]) close(hardIn('ride', ridden(w, wobble), asked)!.hard, 32, 3, `${wobble}`);
});
test('more than was asked is still said, and never more than there was', () => {
  const asked: HardAsked = { easy: 30, hard: 20, near: 20, plain: 0 }, x = hardIn('ride', { zones: [0, 600, 600, 1800, 0, 0, 0] }, asked)!; assert.deepEqual(x, { hard: 30, known: 50 });
  assert.deepEqual(hardIn('ride', { zones: [0, 600, 6000, 0, 0, 0, 0] }, asked), { hard: 20, known: 110 }); assert.deepEqual(hardIn('ride', { zones: [0, 600, 300, 0, 0, 0, 0] }, asked), { hard: 5, known: 15 });
});
test('by heart where there’s no power, for a run whatever it has, and not at all for what doesn’t say', () => {
  const hrZones = [600, 1200, 600, 300, 60], zones = [0, 0, 0, 3600, 0, 0, 0], asked: HardAsked = { easy: 20, hard: 12, near: 0, plain: 0 };
  assert.deepEqual(hardIn('ride', { hrZones }), { hard: 6, known: 46 }); assert.deepEqual(hardIn('ride', { hrZones, zones }), { hard: 60, known: 60 }); assert.deepEqual(hardIn('run', { hrZones, zones }), { hard: 6, known: 46 }); assert.deepEqual(hardIn('run', { hrZones }, asked), { hard: 12, known: 46 });
  for (const none of [{}, { zones: null }, { zones: [0, 0, 0, 0, 0, 0, 0] }, { zones: [1, 2] }, { hrZones: [] }]) assert.equal(hardIn('ride', none), null); assert.equal(hardIn('run', { zones }), null); assert.equal(hardIn('strength', { hrZones }), null);
});
test('and what the plan makes adds up too', () => { for (const id of ['rh:threshold:60:1', 'rh:endurance:75', 'rh:vo2:65:1']) { const w = workoutOf(id); if (!w) continue; const x = askedIn(w, n); close(x.easy + x.hard + x.plain, measured(w as never, n).minutes, .5 + 1e-6, id); assert.equal(x.hard > 0, !id.includes('endurance'), id); } });
