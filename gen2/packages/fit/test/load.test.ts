// What an outing took out of someone, from the best there is to go by.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import * as fit from '../src/index.ts'; import { loadOf } from '../src/load.ts'; import { usedOn, type NumberEntry } from '../src/numbers.ts'; import { rng } from './golden/made.ts';
const HOUR = 3600, all = { ftp: 250, heart: 170, max: 190, run: 300, swim: 100 };

test('an hour as hard as they can hold is a hundred, in any sport', () => {
  assert.deepEqual(loadOf({ moving: HOUR, np: 250 }, 'ride', all), { load: 100, how: 'power' }); assert.deepEqual(loadOf({ moving: HOUR, np: 250 }, 'row', all), { load: 100, how: 'power' });
  assert.deepEqual(loadOf({ moving: HOUR, avgHr: 170 }, 'ride', all), { load: 100, how: 'heart' }); assert.deepEqual(loadOf({ moving: HOUR, dist: 12_000 }, 'run', all), { load: 100, how: 'pace' }); assert.deepEqual(loadOf({ moving: HOUR, dist: 3600 }, 'swim', all), { load: 100, how: 'pace' });
});
test('the best there is: power, then heart rate, then pace, then what the service said, then its time', () => {
  const known = { moving: HOUR, np: 200, avgHr: 153, dist: 10_000, given: 44 };
  assert.deepEqual(loadOf(known, 'ride', all), { load: 64, how: 'power' }); assert.deepEqual(loadOf(known, 'ride', { ...all, ftp: undefined } as fit.Used), { load: 81, how: 'heart' });
  assert.deepEqual(loadOf(known, 'run', { run: 300 }), { load: 69, how: 'pace' }); assert.deepEqual(loadOf(known, 'ride', {}), { load: 44, how: 'given' }); assert.deepEqual(loadOf({ ...known, given: undefined }, 'ride', {}), { load: 42, how: 'time' });
  // a run's or a swim's power isn't measured against what they do on a bike
  assert.deepEqual(loadOf({ moving: HOUR, np: 300, dist: 12_000 }, 'run', { ftp: 250, run: 300 }), { load: 100, how: 'pace' });
  // average power where that's all a list has
  assert.deepEqual(loadOf({ moving: HOUR, avgPwr: 200 }, 'ride', all), { load: 64, how: 'power' });
});
test('by its time, as an easy one of its sport, as 1.0 has it', () => {
  for (const [sport, load] of [['ride', 42], ['run', 56], ['swim', 49], ['walk', 25], ['row', 36], ['strength', 36], ['other', 36]] as const) assert.deepEqual(loadOf({ moving: HOUR }, sport, {}), { load, how: 'time' }, sport);
  assert.deepEqual(loadOf({ secs: HOUR }, 'ride', {}), { load: 42, how: 'time' }); assert.deepEqual(loadOf({}, 'ride', all), { load: 0, how: 'time' }); assert.deepEqual(loadOf({ moving: HOUR, dist: 5000 }, 'walk', all), { load: 25, how: 'time' });
});
test('heart rate counts when it was heard for over half of it, and not otherwise', () => {
  const zones = (secs: number) => [0, secs, 0, 0, 0]; assert.equal(loadOf({ moving: HOUR, avgHr: 145, hrZones: zones(1801) }, 'ride', { heart: 170 }).how, 'heart'); assert.equal(loadOf({ moving: HOUR, avgHr: 145, hrZones: zones(1800) }, 'ride', { heart: 170 }).how, 'time');
  // by its zones, when there's no average
  const z = loadOf({ moving: HOUR, hrZones: [0, HOUR, 0, 0, 0] }, 'ride', { heart: 170 }); assert.equal(z.how, 'heart'); assert.ok(z.load > 66 && z.load < 81, `${z.load}`);
});
test('a stress worked out from samples stands, when it’s of the kind that’s used', () => {
  assert.deepEqual(loadOf({ moving: HOUR, np: 200, tss: 71, kind: 'power' }, 'ride', all), { load: 71, how: 'power' }); assert.deepEqual(loadOf({ moving: HOUR, avgHr: 150, tss: 83, kind: 'hr' }, 'ride', all), { load: 83, how: 'heart' });
  // but one found with a number nobody gave isn't theirs
  assert.deepEqual(loadOf({ moving: HOUR, np: 200, tss: 71, kind: 'power' }, 'ride', {}), { load: 42, how: 'time' });
});
test('never below nothing, never a fraction, and never what isn’t a number', () => {
  for (const known of [{ moving: -5 }, { moving: NaN, np: 200 }, { moving: HOUR, np: NaN, avgHr: Infinity }, { moving: HOUR, given: -3 }, { moving: HOUR, given: NaN }, { moving: HOUR, dist: -1 }, { moving: 0, dist: 100 }, { moving: 1234, np: 187 }]) for (const sport of ['ride', 'run', 'swim'] as const) for (const n of [all, {}, { ftp: 0, heart: 0, run: 0, swim: 0 }]) { const { load, how } = loadOf(known, sport, n); assert.ok(Number.isInteger(load) && load >= 0 && !Object.is(load, -0), JSON.stringify({ known, sport, load })); assert.ok(how !== 'given'); }
  assert.deepEqual(loadOf({ given: 61.6 }, 'ride', {}), { load: 62, how: 'given' });
});
test('Garmin’s own load is never added up: nothing here takes it', () => {
  assert.deepEqual(loadOf({ moving: HOUR, ...({ garmin: 180, load: 180, trainingLoad: 180 } as object) }, 'ride', {}), { load: 42, how: 'time' });
});
test('an FTP changed on the 14th moves the 14th on, and nothing before it', () => {
  const said: NumberEntry[] = [{ what: 'ftp', day: '2026-01-01', value: 240, how: 'you' }], more: NumberEntry[] = [...said, { what: 'ftp', day: '2026-11-14', value: 270, how: 'you' }], on = (day: string, n: NumberEntry[]) => loadOf({ moving: HOUR, np: 216 }, 'ride', usedOn(n, day)).load;
  for (const day of ['2026-11-01', '2026-11-13']) assert.equal(on(day, more), on(day, said)); for (const day of ['2026-11-14', '2026-12-01']) { assert.equal(on(day, said), 81); assert.equal(on(day, more), 64); }
});
test('the guess from an average and the whole recording agree within 15%, on fifty rides', () => {
  for (let i = 0; i < 50; i++) {
    const r = rng(`average ${i}`), n = 2400 + Math.floor(r() * 9000), base = 118 + r() * 25, swing = 6 + r() * 14; let hr = base; const t = Array.from({ length: n }, (_, j) => j), none = null, heart = t.map((j) => Math.round(hr += (base + (Math.floor(j / 300) % 3 === 1 ? swing : -swing / 2) + j / 1200 - hr) / 30 + (r() - .5)));
    const watts = heart.map((h, j) => Math.max(0, Math.round((h - 60) * 2.2 + Math.sin(j / 50) * 15))), s: fit.Samples = { t, lat: none, lon: none, ele: none, hr: heart, cad: none, pwr: none, spd: none, dist: none };
    for (const [used, sum] of [[{ heart: 168 }, fit.summarise({ sport: 'ride', s }, { lthr: 168 })], [{ ftp: 230 }, fit.summarise({ sport: 'ride', s: { ...s, hr: null, pwr: watts } }, { ftp: 230 })]] as const) { const whole = loadOf(sum, 'ride', used), guess = loadOf({ moving: sum.moving, avgHr: sum.avgHr, np: sum.np }, 'ride', used); assert.equal(whole.how, guess.how); assert.ok(Math.abs(whole.load - guess.load) <= whole.load * .15, `${i}: ${whole.load}, ${guess.load}`); }
  }
});

/** A ride with a reading only each so many seconds, at so many metres a second. */
const { summarise } = fit, sparse = (every: number, mps: number, n = 120, sport = 'ride') => { const t = Array.from({ length: n + 1 }, (_, i) => i * every), dist = t.map((x) => x * mps), no = null; return { sport, indoor: false, s: { t, dist, spd: t.map((_, i) => i ? mps : null), lat: no, lon: no, ele: no, hr: no, cad: no, pwr: no } } as unknown as fit.Recording; };
test('a reading only every half a minute is still a ride: it’s all moving, at the speed it went', () => {
  for (const [every, mps, sport] of [[11, 7, 'ride'], [30, 7, 'ride'], [60, 3, 'run'], [30, 1, 'swim']] as const) { const sum = summarise(sparse(every, mps, 120, sport)); assert.ok(Math.abs(sum.moving - 120 * every) <= every, `${every}: ${sum.moving}`); assert.ok(Math.abs(sum.avgSpd! - mps) < mps * .02, `${every}: ${sum.avgSpd}`); assert.equal(sum.maxSpd, mps); }
});
test('a stop is still a stop, however far a satellite wandered in it, and so is one that ends further off than anyone goes', () => {
  const at = (jump: number, gap: number) => { const a = sparse(1, 8, 1200), { t, dist } = a.s as { t: number[]; dist: number[] }; for (let i = 601; i < t.length; i++) { t[i]! += gap; dist[i]! += jump; } return summarise(a); };
  for (const [jump, gap] of [[0, 1200], [30, 1200], [5, 30], [9000, 60]] as const) assert.ok(Math.abs(at(jump, gap).moving - 1200) <= 2, `${jump} m in ${gap} s: ${at(jump, gap).moving}`);
  assert.ok(Math.abs(at(200, 25).moving - 1225) <= 2, 'and a tunnel isn’t one');
});
test('a speed that can’t be is left out, and the rest stays', () => {
  const a = sparse(1, 8, 600); (a.s.spd as number[])[300] = 250; const sum = summarise(a); assert.equal(sum.maxSpd, null); assert.ok(Math.abs(sum.avgSpd! - 8) < .1); assert.equal(sum.dist, 4800);
  const far = sparse(1, 8, 600); (far.s.dist as number[]).splice(600, 1, 90000); const odd = summarise(far); assert.equal(odd.avgSpd, null); assert.ok(odd.moving >= 600);
});
test('where nothing was read, no power is made up', () => { const a = sparse(30, 7); a.s.pwr = a.s.t.map(() => 200); const sum = summarise(a); assert.equal(sum.maxPwr, 200); assert.ok(sum.zones!.reduce((x, y) => x + y, 0) <= 121, 'only the seconds it was read'); });
test('a moving time can’t be right only past what anyone could do, or at next to nothing', () => {
  const { timeCant, timeOurs } = fit, at = (kmh: number, sport: string, secs = 3600) => timeCant({ moving: 1000, secs, dist: kmh / 3.6 * 1000 }, sport);
  for (const [sport, most] of [['ride', 90], ['run', 28.8], ['walk', 28.8], ['swim', 9], ['row', 25.2], ['hike', 90], ['other', 90]] as const) { assert.equal(at(most - .1, sport), false, `${sport} at ${most - .1}`); assert.equal(at(most + .1, sport), true, `${sport} at ${most + .1}`); }
  // (36 km in a second; none at all; and with no distance to go by, only what's next to nothing of ten minutes or more)
  assert.ok(timeCant({ moving: 1, secs: 5580, dist: 36270 }, 'ride')); assert.ok(timeCant({ moving: 0, secs: 300, dist: 2000 }, 'ride')); assert.ok(timeCant({ moving: 35, secs: 3600 }, 'ride')); assert.ok(!timeCant({ moving: 36, secs: 3600 }, 'ride')); assert.ok(!timeCant({ moving: 1, secs: 599 }, 'ride')); assert.ok(!timeCant({ secs: 3600, dist: 36000 }, 'ride'), 'one that wasn’t said isn’t wrong');
  const bad = { moving: 1, secs: 5580, dist: 36270 }; assert.ok(timeOurs(bad, 'ride', 5581)); for (const ours of [undefined, null, 0, 2, 1400]) assert.ok(!timeOurs(bad, 'ride', ours), `${ours}`); assert.ok(!timeOurs({ ...bad, moving: 1500 }, 'ride', 5581), 'only unlikely');
});
