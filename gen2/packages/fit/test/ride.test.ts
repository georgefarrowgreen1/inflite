// A ride as it's recorded: 1.0's own cases (its fitness-recorder.test.mjs), less its sensors and trainer, and what a run or a walk adds.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { activityFromFit, appendSample, asActivity, averagePower, fitFromActivity, flatten, gpsStep, heartAt, heartZone, intervalAt, markLap, newRide, quickIntervals, summarise, type LiveRide, type Workout } from '../src/index.ts';

const START = 1765724280000;
const back = (ride: LiveRide, name = 'Test') => { const a = asActivity(ride, name); return activityFromFit(fitFromActivity(a, summarise(a)), 'ride.fit')[0]!; };

test('repeats, ramps, a harder or easier day, and exactly where one part ends', () => {
  const steps = flatten({ steps: [{ repeat: 2, steps: [{ secs: 30, from: .5, to: 1 }, { secs: 15, from: .5 }] }] } as unknown as Workout);
  assert.deepEqual([intervalAt(steps, 15, 240)!.watts, intervalAt(steps, 30, 240)!.watts, intervalAt(steps, 45, 240, 110)!.watts, intervalAt(steps, 45, 240)!.index, intervalAt(steps, 90, 240)], [180, 120, 132, 2, null]);
});
test('intervals of their own go work, recovery, work, until they’re done', () => {
  const steps = quickIntervals({ count: 2, work: 60, recovery: 90, intensity: 105, easy: 50 });
  assert.deepEqual([intervalAt(steps, 59, 200)!.watts, intervalAt(steps, 60, 200)!.watts, intervalAt(steps, 150, 200)!.name, intervalAt(steps, 300, 200)], [210, 100, 'Work · 2/2', null]);
});
test('a jump, a rough place, the same moment twice and standing about aren’t distance', () => {
  const at = (latitude: number, timestamp: number, speed: number | null = null, accuracy = 4) => ({ timestamp, coords: { latitude, longitude: 1, speed, accuracy } }), { fix } = gpsStep(null, at(52, 0))!;
  assert.deepEqual([gpsStep(fix, at(53, 1000)), gpsStep(fix, at(52, 0)), gpsStep(fix, at(52, 1000, 0, 100))], [null, null, null]);
  assert.deepEqual([at(52.00001, 1000), at(52.0001, 1000, 0), at(52.01, 20000), at(52.0001, 1000)].map((p) => Math.round(gpsStep(fix, p)!.distance)), [0, 0, 0, 11]);
});
test('sensors indoors and a place outdoors come back out of the file, with the laps', () => {
  for (const indoor of [true, false]) {
    const ride = newRide(indoor, START); for (let t = 0; t <= 120; t++) { ride.distance = t * 10; appendSample(ride, t, { pwr: 254, hr: 145, spd: 10, cad: 88, ...(indoor ? {} : { lat: 52 + t / 10000, lon: 1, ele: 50 }) }); if (t === 60) markLap(ride); }
    const read = back(ride); assert.deepEqual([read.indoor, read.s.pwr![60], read.s.hr![75], read.s.cad![21], read.laps.map((l) => l.secs), read.s.dist!.at(-1), !!read.s.lat, ride.laps.length], [indoor, 254, 145, 88, [60, 60], 1200, !indoor, 1]);
  }
});
test('laps add up to the ride when Lap is pressed in its last second', () => {
  const ride = newRide(true, START); for (let t = 0; t <= 60; t++) { ride.distance = t * 10; appendSample(ride, t, { pwr: 200, spd: 10 }); } markLap(ride);
  // (on to 60.8 s, then a pause: no new sample, so the last one takes the distance)
  ride.distance = 608; ride.s.dist[60] = 608; const a = asActivity(ride, 'Test'); assert.deepEqual(a.laps, [{ start: 0, secs: 60, dist: 608 }]); assert.deepEqual(ride.laps, [{ start: 0, secs: 60, dist: 600 }], 'the recording itself is left alone');
  const read = back(ride); assert.equal(read.laps.reduce((n, l) => n + (l.dist ?? 0), 0), read.s.dist!.at(-1));
  // (a lap that ends sooner keeps its distance, and the rest is the last lap's)
  appendSample(ride, 61, { pwr: 200, spd: 10 }); ride.distance = 625; appendSample(ride, 62, { pwr: 200, spd: 10 }); assert.deepEqual(asActivity(ride, 'Test').laps, [{ start: 0, secs: 60, dist: 600 }, { start: 60, secs: 2, dist: 25 }]);
});
test('one that’s only time has nothing made up in it', () => {
  const ride = newRide(true, START); appendSample(ride, 0, {}); assert.throws(() => asActivity(ride, ''), /one second/); for (let n = 1; n <= 90; n++) appendSample(ride, n, {});
  const a = asActivity(ride, ''), sum = summarise(a); assert.deepEqual([sum.moving, sum.dist, a.s.hr, a.s.pwr, a.s.lat, back(ride).s.t.at(-1)], [90, 0, null, null, null, 90]);
});
test('average watts over any part of it, and where a heart is among its zones', () => {
  const s = { t: [0, 1, 2, 3, 4], pwr: [100, null, 200, 300, 400] } as LiveRide['s']; assert.deepEqual([averagePower(s, 1, 4), averagePower(s, 0), averagePower({ t: [0], pwr: [null] } as unknown as LiveRide['s'], 0)], [250, 250, null]);
  assert.deepEqual([heartAt(.5), heartAt(1.2), heartAt(.94), heartZone(.85)![0], heartZone(NaN)], [0, 1, .62, 'Z2 aerobic', null]);
});
test('a run and a walk are filed as what they were, and what isn’t said is a ride', () => {
  for (const [sport, name] of [['run', 'Run'], ['walk', 'Walk'], [undefined, 'Ride']] as const) {
    const ride = newRide(false, START, sport); for (let t = 0; t <= 30; t++) { ride.distance = t * 3; appendSample(ride, t, { lat: 52 + t / 40000, lon: 1, spd: 3 }); }
    const a = asActivity(ride, ' '); assert.deepEqual([a.sport, a.name, a.device, back(ride, '').sport], [sport ?? 'ride', name, 'InFlite', sport ?? 'ride']);
  }
});
