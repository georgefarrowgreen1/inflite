// How somebody is, what a session took, and how far a run may go: the sums brought up to date for 3.50.
process.env.TZ ??= 'UTC';
import { test } from 'node:test'; import assert from 'node:assert/strict'; import * as fit from '../src/index.ts';
const TODAY = '2026-10-21', key = (n: number) => fit.wallOf(TODAY) + n * fit.DAY, on = (n: number) => fit.dayOf(key(n));
const well = (last: Partial<fit.Night> = {}, week: Partial<fit.Night> = {}, long = 70): fit.By<fit.Night> => Object.fromEntries(Array.from({ length: long }, (_, i) => [key(-i), { hrv: 60 + ((i + 2) % 5 - 2) * 3, hrv_lo: null, hrv_hi: null, rhr: 48, sleep: 27000, score: null, ...(i < 7 ? week : {}), ...(i ? {} : last) } as fit.Night]));
const run = (n: number, minutes: number, dist = minutes * 60 * 2.7): fit.Act => ({ start: key(n) + 8 * 36e5, sport: 'run', sum: { moving: minutes * 60, secs: minutes * 60, dist, tss: minutes } });

test('one odd reading is shown and changes nothing; two that agree do, and so does a low week', () => {
  const day = key(0), ok = fit.nightSeen(well(), day)!; assert.equal(ok.odd, null); assert.equal(ok.trendLow, false);
  const hrv = fit.nightSeen(well({ hrv: 40 }), day)!; assert.equal(fit.nightOf(well({ hrv: 40 }), day)!.hrvLow, true); assert.deepEqual([hrv.odd, hrv.hrvLow, hrv.said, hrv.green], ['hrv', false, null, false]);
  const rest = fit.nightSeen(well({ rhr: 56 }), day)!; assert.deepEqual([rest.odd, rest.rhrUp], ['rest', false]);
  const both = fit.nightSeen(well({ hrv: 40, rhr: 56 }), day)!; assert.deepEqual([both.odd, both.hrvLow, both.rhrUp], [null, true, true]);
  const slept = fit.nightSeen(well({ hrv: 40, sleep: 5 * 3600 }), day)!; assert.deepEqual([slept.odd, slept.hrvLow, slept.short], [null, true, true]);
  assert.equal(fit.nightSeen(well({}, { hrv: 54 }), day)!.trendLow, true); assert.equal(fit.nightSeen(well({}, { hrv: 54 }, 18), day)!.trendLow, false, 'too few before it to know what’s usual'); assert.equal(fit.nightSeen({}, day), null);
  // four nights of a week are enough, and three aren't
  for (const [had, low] of [[4, true], [3, false]] as const) { const w = well({}, { hrv: 50 }); for (let i = had; i < 7; i++) w[key(-i)]!.hrv = null; assert.equal(fit.nightSeen(w, day)!.trendLow, low, `${had}`); }
  assert.equal(fit.calmed(well({ hrv: 40 }), day)[day]!.hrv, null); const two = fit.calmed(well({ hrv: 40, rhr: 56 }), day), read = fit.nightOf(two, day)!; assert.deepEqual([read.hrvLow, read.rhrUp, read.trendLow], [true, true, false], 'one bad night, and not a bad week'); const plain = well(); assert.equal(fit.calmed(plain, day), plain);
});
test('how fast it beat asleep stands in for a resting heart rate that isn’t known yet, and is one sign like any other', () => {
  const day = key(0), nights = (last: Partial<fit.Night>, long = 70) => { const w = well({ rhr: null, asleep: 50, ...last }, {}, long); for (let i = 1; i < long; i++) w[key(-i)]!.asleep = 49 + i % 3; return w; }, seen = (last: Partial<fit.Night>, long?: number) => { const n = fit.nightSeen(nights(last, long), day)!; return [n.odd, n.rhrUp, n.over, n.hrvLow]; };
  assert.deepEqual(seen({}), [null, false, null, false]); assert.deepEqual(seen({ asleep: 53 }), [null, false, null, false], 'three more is nothing'); assert.deepEqual(seen({ asleep: 58 }), ['rest', false, null, false], 'one by itself');
  assert.deepEqual(seen({ asleep: 58, hrv: 40 }), [null, true, 8, true], 'two that agree'); assert.deepEqual(seen({ asleep: 58, hrv: 40 }, 12), ['rest', false, null, false].map((x, i) => i === 0 ? seen({ hrv: 40 }, 12)[0] : i === 3 ? seen({ hrv: 40 }, 12)[3] : x), 'too few to know what’s usual'); assert.deepEqual(seen({ asleep: 58, rhr: 56, hrv: 40 }), [null, true, null, true], 'their resting heart rate says it, so that’s what’s said');
});
test('and neither engine eases a hard day for one odd reading', () => {
  const base = { today: TODAY, numbers: { ftp: 250, run: 300 }, checks: {}, wet: [], held: [], records: [], acts: Array.from({ length: 42 }, (_, i): fit.Act => ({ start: key(-i - 1) + 6e7, sport: i % 5 === 2 ? 'run' : 'ride', sum: { secs: 3600, moving: 3600, tss: 50, kind: 'hr', avgHr: 140 } })) }, night = (n: Partial<fit.PlanAsk['nights'][number]>): fit.PlanAsk['nights'] => Array.from({ length: 60 }, (_, i) => ({ day: on(-i), hrv: 60 + i % 4, rest: 48, minutes: 450, ...(i ? {} : n) }));
  let hard = 0; for (const over of [false, true]) for (let d = 0; d < 7; d++) { const settings: fit.PlanSettings = { days: [60, 60, 60, 60, 60, 60, 60], run: over, swim: false, aim: 'balanced', mode: 'build', level: 'regular', plan: { is: 'rhythm', since: on(-60 - d) } }, at = (n: Partial<fit.PlanAsk['nights'][number]>) => fit.planOf({ ...base, settings, nights: night(n) }).sessions.find((s) => s.day === TODAY), plain = at({}); if (!plain?.is.hard) continue; hard++; assert.deepEqual(at({ hrv: 45 })?.workout, plain.workout); assert.deepEqual(at({ rest: 55 })?.workout, plain.workout); assert.ok(!at({ hrv: 45, rest: 56, minutes: 280 })?.is.hard); }
  assert.ok(hard, 'one that would have been hard');
});
test('ready is against their own fitness, and what they say counts for more than the watch', () => {
  assert.equal(fit.readyOf(-20, 50).v, fit.readinessOf(-20).v); assert.ok(fit.readyOf(-20, 90).v > fit.readyOf(-20, 50).v); assert.ok(fit.readyOf(-20, 25).v < fit.readyOf(-20, 50).v); assert.equal(fit.readyOf(-10, null).v, fit.readinessOf(-10).v); assert.ok(fit.readyOf(-9, 3).v >= 40, 'nobody new is told they’re worn out for one ride');
  const bad = { hrv: null, rhr: null, sleep: null, score: null, lo: null, hi: null, rb: null, trend: null, base: null, short: false, debt: false, trendLow: false, green: false, said: null, hrvLow: true, rhrUp: true }; assert.ok(fit.readyOf(0, 50, { sleep: 0, legs: 0, mood: 0 }).v < fit.readyOf(0, 50, null, bad).v);
});
test('fitness begins at what the first weeks came to, not at nought', () => {
  const daily = Object.fromEntries(Array.from({ length: 90 }, (_, i) => [key(-i), 50])), s = fit.seriesSeen(daily, key(-89), key(0)); assert.ok(s.every((d) => Math.abs(d.ctl - 50) < .01 && Math.abs(d.tsb) < .01)); const old = fit.loadSeries(daily, key(-89), key(0)); assert.ok(old[20]!.tsb < -15);
  // too little to say anything by: it begins at nought, as it did
  assert.deepEqual(fit.seriesSeen({ [key(-3)]: 80 }, key(-3), key(0)).map((d) => Math.round(d.ctl * 100)), fit.loadSeries({ [key(-3)]: 80 }, key(-3), key(0)).map((d) => Math.round(d.ctl * 100)));
  // and long after, both say the same
  const far = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [key(-i), i % 3 * 40])); assert.ok(Math.abs(fit.seriesSeen(far, key(-499), key(0)).at(-1)!.ctl - fit.loadSeries(far, key(-499), key(0)).at(-1)!.ctl) < .1); assert.deepEqual(fit.seriesSeen({}, key(1), key(0)), []);
});
test('a load from how it felt: easy is little, all out is a lot, and it’s set by theirs', () => {
  const all = Array.from({ length: 11 }, (_, e) => fit.feltLoad(60, e)); for (let i = 1; i < 11; i++) assert.ok(all[i]! > all[i - 1]!); assert.ok(all[3]! >= 40 && all[3]! <= 50); assert.ok(all[8]! >= 90 && all[8]! <= 102); assert.equal(fit.feltLoad(30, 5), Math.round(fit.feltLoad(60, 5) / 2)); assert.equal(fit.feltLoad(0, 7), 0);
  const pairs = (n: number, by: number) => Array.from({ length: n }, (_, i) => ({ minutes: 60, effort: 3 + i % 4, load: fit.feltLoad(60, 3 + i % 4) * by })); assert.equal(fit.feltScale(pairs(4, 1.3)), 1); assert.ok(Math.abs(fit.feltScale(pairs(6, 1.2)) - 1.2) < .01); assert.equal(fit.feltScale(pairs(9, 3)), 1.4); assert.equal(fit.feltScale([]), 1);
});
test('a run that went well past the longest of the last month is seen, and a ride, a small step or a first one isn’t', () => {
  const n = { run: 300 }, lately = [-20, -17, -13, -10].map((d) => run(d, 40)); assert.equal(fit.runSpike(lately, key(0), n), null); const far = fit.runSpike([...lately, run(-2, 60)], key(0), n)!; assert.ok(Math.abs(far.over - .5) < .01); assert.equal(far.day, key(-2)); assert.equal(fit.runSpike([...lately, run(-2, 43)], key(0), n), null); assert.equal(fit.runSpike([run(-2, 90)], key(0), n), null); assert.equal(fit.runSpike([...lately, { ...run(-2, 200), sport: 'ride' }], key(0), n), null);
  assert.equal(Math.round(fit.longestRun([...lately, run(-31, 90)], key(0), n)), 6480); assert.ok(fit.runMetres(fit.workoutById('run-easy-40')!, n) > 5000);
  const flat = (tss: number, week = tss) => Array.from({ length: 60 }, (_, i) => ({ tss: i < 53 ? tss : week })); assert.equal(fit.weekSeen(flat(50))!.times, 1); assert.equal(fit.weekSeen(flat(50, 100))!.times, 2); assert.equal(fit.weekSeen(flat(2, 30)), null); assert.equal(fit.weekSeen(flat(50).slice(0, 20)), null);
});
test('a recording that says it was centuries ago isn’t a row for every day since', () => { assert.ok(fit.seriesSeen({}, new Date(1200, 0, 1).getTime(), key(0)).length < 15_000); });
