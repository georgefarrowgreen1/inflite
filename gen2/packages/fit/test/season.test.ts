// The year ahead, and a plan that goes round what gets in the way.
process.env.TZ ??= 'UTC';
import { test } from 'node:test'; import assert from 'node:assert/strict'; import * as fit from '../src/index.ts';
const TODAY = '2026-12-26', on = (n: number, from = TODAY) => fit.dayOf(fit.wallOf(from) + n * fit.DAY);
const ask = (over: Partial<fit.SeasonAsk> = {}): fit.SeasonAsk => ({ today: TODAY, fitness: 45, fatigue: 45, days: [0, 60, 60, 60, 0, 180, 120], mode: 'build', races: [{ id: 'big', name: 'The Vale Hundred', day: on(82), kind: 'sportive', minutes: 300 }], breaks: [], until: on(364), ...over }), week = (m: fit.SeasonMade, day: string) => m.weeks.find((w) => w.from <= day && on(6, w.from) >= day)!, race = (m: fit.SeasonMade, id = 'big') => m.races.find((r) => r.id === id)!;

test('a year of weeks, from this one, with nothing missing: it builds, eases, and holds when there’s nothing to build to', () => {
  const m = fit.seasonOf(ask()); assert.ok(m.weeks.length >= 52 && m.weeks.length <= 54); m.weeks.forEach((w, i) => { assert.equal(new Date(fit.wallOf(w.from)).getUTCDay(), 1); if (i) assert.equal(w.from, on(7, m.weeks[i - 1]!.from)); assert.ok(w.low <= w.fitness && w.fitness <= w.high && w.low >= 0, w.from); assert.ok(Number.isInteger(w.load) && Number.isInteger(w.minutes)); });
  assert.deepEqual(fit.seasonOf(ask()), m); assert.equal(week(m, on(82)).phase, 'race'); assert.equal(week(m, on(75)).phase, 'taper'); const after = m.weeks.slice(16).map((w) => w.fitness); assert.ok(Math.max(...after) - Math.min(...after) <= 6, 'holds'); for (const w of m.weeks) if (w.phase === 'easier') assert.equal(w.nth, 0);
  assert.ok(m.weeks.filter((w) => w.phase === 'easier').length >= 8);
});
test('fresher on the day than they were a fortnight before it, and not much less fit', () => {
  for (const fitness of [25, 45, 80]) for (const kind of ['sportive', 'race', 'tt', 'run', 'tri'] as const) { const m = fit.seasonOf(ask({ fitness, fatigue: fitness, usual: fitness * 7, races: [{ id: 'big', name: 'It', day: on(82), kind }] })), r = race(m); assert.ok(r.form >= 4 && r.form <= 25, `${fitness} ${kind} ${r.form}`); assert.ok(r.fitness >= week(m, on(64)).fitness * .84, `${fitness} ${kind}`); assert.equal(r.taper, fit.taperOf('main', r.fitness)); }
  // for the fun of it, it hardly shows
  const plain = fit.seasonOf(ask()), some = fit.seasonOf(ask({ races: [...ask().races, { id: 'club', name: 'Club ten', day: on(40), kind: 'tt', matters: 'fun' }] })); assert.ok(Math.abs(race(some).fitness - race(plain).fitness) <= 1); assert.equal(race(some, 'club').taper, 1);
});
test('time away costs what it costs, comes back in steps, and moves nothing before it', () => {
  const plain = fit.seasonOf(ask()), away = (n: number, share = 0) => fit.seasonOf(ask({ breaks: [{ id: 'trip', kind: 'away', from: on(37), to: on(36 + n), share }] })), four = away(4), ten = away(10); assert.ok(race(plain).fitness >= race(four).fitness && race(four).fitness > race(ten).fitness); assert.ok(race(plain).fitness - race(ten).fitness <= 8); assert.ok(race(away(10, .5)).fitness >= race(ten).fitness); assert.deepEqual(ten.weeks.slice(0, 5), plain.weeks.slice(0, 5)); assert.deepEqual(week(ten, on(40)).breaks, ['trip']); assert.ok(week(ten, on(40)).fitness < week(ten, on(34)).fitness);
  assert.equal(fit.backOf(3, 0), 1); assert.equal(fit.backOf(10, 0), .5); assert.equal(fit.backOf(10, 10), 1); assert.equal(fit.backOf(60, 7), .75);
  // one that isn't over goes on a few days yet
  assert.equal(fit.lastOf({ kind: 'ill', from: on(-3) }, TODAY), on(2)); assert.equal(fit.lastOf({ kind: 'hurt', from: TODAY }, TODAY), on(6)); assert.equal(fit.lastOf({ kind: 'ill', from: on(-3), to: on(-1) }, TODAY), on(-1));
});
test('one more day helps, and it says when there’s too little time or no day that’s long enough', () => {
  const few = ask({ days: [0, 60, 0, 60, 0, 90, 0], fitness: 28, fatigue: 28 }), more = { ...few, days: [0, 60, 0, 60, 0, 90, 90] }; assert.ok(race(fit.seasonOf(more)).fitness > race(fit.seasonOf(few)).fitness); assert.equal(race(fit.seasonOf(few)).wants, 'longer'); assert.equal(race(fit.seasonOf(ask())).wants, null);
  assert.equal(race(fit.seasonOf(ask({ fitness: 15, fatigue: 15, races: [{ id: 'big', name: 'It', day: on(30), kind: 'sportive', minutes: 300 }] }))).wants, 'time'); assert.equal(race(fit.seasonOf(ask({ races: [{ id: 'big', name: 'It', day: TODAY, kind: 'tt' }] }))).state, 'week');
});
test('with next to nothing known it still makes sense', () => {
  for (const over of [{ days: [0, 0, 0, 0, 0, 0, 0] }, { fitness: 0, fatigue: 0 }, { races: [] }, { until: TODAY }, { mode: 'hold' as const }, { races: [{ id: 'a', name: 'A', day: on(-3), kind: 'race' as const }] }]) { const m = fit.seasonOf(ask(over)); assert.ok(m.weeks.length); for (const w of m.weeks) for (const v of [w.load, w.fitness, w.low, w.high, w.minutes]) assert.ok(Number.isFinite(v) && v >= 0); }
});

/* ---- the fortnight itself ---- */
const WEEK = [60, 60, 60, 60, 60, 150, 90], act = (n: number, sport = 'ride', minutes = 60): fit.Act => ({ start: fit.wallOf(on(n)) + 6e7, sport, sum: { secs: minutes * 60, moving: minutes * 60, tss: minutes * .8, kind: 'hr', avgHr: 140 } });
const plan = (over: Partial<fit.PlanAsk> = {}, settings: Partial<fit.PlanSettings> = {}): fit.PlanMade => fit.planOf({ today: TODAY, settings: { days: WEEK, run: true, swim: false, aim: 'balanced', mode: 'build', level: 'regular', plan: { is: 'rhythm', since: on(-60) }, ...settings }, numbers: { ftp: 250, run: 300, swim: 110 }, acts: Array.from({ length: 42 }, (_, i) => act(-i - 1, i % 4 === 1 ? 'run' : 'ride', i % 4 === 1 ? 40 : 60)), checks: {}, nights: [], wet: [], held: [], records: [], ...over }), at = (p: fit.PlanMade, n: number) => p.sessions.filter((s) => s.day === on(n));

test('away, there’s nothing; and the first days back after a week or more aren’t hard', () => {
  for (const run of [true, false]) { const p = plan({ breaks: [{ id: 'a', kind: 'away', from: on(1), to: on(8), share: 0 }] }, { run }); for (let d = 1; d <= 8; d++) assert.deepEqual(at(p, d), []); for (let d = 9; d <= 12; d++) for (const s of at(p, d)) assert.equal(s.is.hard, false); assert.ok(at(p, 0).length); }
  // with somewhere to run it's runs
  const p = plan({ breaks: [{ id: 'a', kind: 'away', from: on(1), to: on(8), share: .5, sports: ['ride', 'swim'] }] }); for (let d = 1; d <= 8; d++) for (const s of at(p, d)) assert.equal(s.sport, 'run'); assert.ok(p.sessions.some((s) => s.day >= on(1) && s.day <= on(8)));
});
test('busy, it’s shorter and no easier than it has to be', () => {
  const p = plan({ breaks: [{ id: 'b', kind: 'busy', from: on(0), to: on(13), share: .5 }] }); assert.ok(p.sessions.length); for (const s of p.sessions) assert.ok(s.is.minutes <= WEEK[(new Date(fit.wallOf(s.day)).getUTCDay() + 6) % 7]! * .5 + 1, `${s.day} ${s.is.minutes}`);
});
test('ill, it’s rest or next to it, then easy days, then what it was; and hurt goes by which sport and how bad', () => {
  const worse = plan({ breaks: [{ id: 'i', kind: 'ill', from: on(-1), to: on(3), share: 0, worse: true }] }); for (let d = 0; d <= 3; d++) assert.deepEqual(at(worse, d), []); for (let d = 4; d <= 8; d++) for (const s of at(worse, d)) assert.ok(!s.is.hard && s.is.minutes <= 45); const cold = plan({ breaks: [{ id: 'i', kind: 'ill', from: TODAY, share: 0 }] }); for (let d = 0; d <= 2; d++) for (const s of at(cold, d)) assert.ok(!s.is.hard && s.is.minutes <= 30); assert.ok(cold.sessions.some((s) => s.is.hard && s.day > on(5)));
  const knee = plan({ breaks: [{ id: 'h', kind: 'hurt', from: TODAY, share: .5, sports: ['run'], worse: true }] }); for (let d = 0; d <= 6; d++) assert.ok(!at(knee, d).some((s) => s.sport === 'run')); assert.ok(at(knee, 1).length || at(knee, 0).length); const mild = plan({ breaks: [{ id: 'h', kind: 'hurt', from: TODAY, share: .8, sports: ['run'] }] }); for (let d = 0; d <= 6; d++) for (const s of at(mild, d)) if (s.sport === 'run') assert.ok(!s.is.hard);
  // what they chose themselves stands, whatever's in the way
  const own = { ...fit.workoutById('vo2-5x4')!, about: '' } as fit.SessionWorkout, theirs = plan({ held: [{ day: on(1), workout: own }], breaks: [{ id: 'a', kind: 'away', from: TODAY, to: on(5), share: 0 }] }); assert.deepEqual(at(theirs, 1).map((s) => s.workout), [own]);
});
test('no run goes much past the longest of the last month, and the same given makes the same', () => {
  const n = { ftp: 250, run: 300, swim: 110 }; for (const minutes of [25, 40, 70]) { const acts = Array.from({ length: 42 }, (_, i) => act(-i - 1, i % 3 === 1 ? 'run' : 'ride', i % 3 === 1 ? minutes : 60)), p = plan({ acts }), most = fit.longestRun(acts, fit.wallOf(TODAY), n); let week = most; for (const s of p.sessions) { if (s.sport !== 'run') continue; const far = fit.runMetres(s.workout as Parameters<typeof fit.runMetres>[0], n); assert.ok(far <= (s.day < on(7) ? most : Math.max(most, week)) * 1.11 || s.is.minutes <= 20, `${minutes} ${s.day} ${s.is.minutes}`); if (s.day < on(7)) week = Math.max(week, far); } assert.ok(p.sessions.some((s) => s.sport === 'run'), `${minutes}`); assert.deepEqual(plan({ acts }), p); }
  // somebody who hasn't run in a month isn't sent out for an hour
  for (const s of plan({ acts: Array.from({ length: 42 }, (_, i) => act(-i - 1)) }).sessions) if (s.sport === 'run') assert.ok(s.is.minutes <= 40);
});
test('till they say they’re better, nothing hard is put back, however long that is', () => {
  for (const [name, b] of [['a chest, a week in', { id: 'i', kind: 'ill', from: on(-7), share: 0, worse: true }], ['a cold nobody’s asked after since', { id: 'i', kind: 'ill', from: on(-5), asks: on(-3), share: 0 }], ['a knee, past its week', { id: 'h', kind: 'hurt', from: on(-9), asks: on(-2), share: 0, worse: true }]] as const) {
    const p = plan({ breaks: [b] }); for (const s of p.sessions) assert.ok(!s.is.hard && !('worse' in b), `${name}: ${s.day} ${s.workout.name}`);
  }
  const asked = plan({ breaks: [{ id: 'i', kind: 'ill', from: TODAY, asks: on(1), share: 0 }] }); assert.ok(at(asked, 0).concat(at(asked, 1)).every((s) => !s.is.hard && s.is.minutes <= 30)); assert.ok(asked.sessions.some((s) => s.is.hard && s.day > on(5)), 'the rest of it is still there to look at'); 
});
test('a knee that changes how they move leaves nothing hard in its week, whatever it’s on', () => {
  const p = plan({ breaks: [{ id: 'h', kind: 'hurt', from: TODAY, asks: on(6), share: .7, sports: ['run'], worse: true }] }); for (let d = 0; d <= 6; d++) for (const s of at(p, d)) assert.ok(s.sport !== 'run' && !s.is.hard, `${s.day} ${s.workout.name}`);
});
test('why a day’s easier never says they’re ill or hurt: it goes in the diary', () => {
  for (const b of [{ kind: 'ill', worse: true }, { kind: 'ill', asks: on(1) }, { kind: 'ill', from: on(-5), to: on(-1), worse: true }, { kind: 'hurt', worse: true, sports: ['run'], asks: on(6) }, { kind: 'hurt', asks: on(2) }, { kind: 'hurt', from: on(-5), to: on(-1), worse: true }] as const) for (const s of plan({ breaks: [{ id: 'x', from: TODAY, share: 0, ...b }] }).sessions) assert.doesNotMatch(s.why, /\b(ill|cold|hurt|mend|settle|better)/i);
});
test('a programme keeps its own days when they’re busy or a race is near', () => {
  const s10 = (breaks: fit.PlanBreak[]) => plan({ breaks }, { days: [0, 60, 0, 60, 0, 120, 90], plan: { is: 'programme', id: '10k', from: on(-14) } }), was = s10([]), days = (p: fit.PlanMade) => new Set(p.sessions.filter((s) => s.day <= on(10)).map((s) => s.day)); assert.ok(was.sessions.length > 6);
  const eased = s10(fit.easingInto({ id: 'r', name: 'Spring 10K', day: on(11), matters: 'main' }, 45)); assert.deepEqual([...days(eased)], [...days(was)], 'shorter, and none of them gone'); assert.ok(eased.sessions.reduce((n, s) => n + s.is.minutes, 0) < was.sessions.reduce((n, s) => n + s.is.minutes, 0));
});
test('a few days away has as many easy days after it as it says', () => {
  assert.deepEqual([1, 3, 4, 6, 7, 13, 14, 30].map(fit.easyAfter), [0, 0, 2, 2, 4, 4, 7, 7]); const p = plan({ breaks: [{ id: 'a', kind: 'away', from: on(1), to: on(5), share: 0 }] }); for (const d of [6, 7]) for (const s of at(p, d)) assert.ok(!s.is.hard && s.is.minutes <= 61, `${s.day} ${s.is.minutes}`);
});
test('how tired they’d be as each week ends, by the days there are, and what’s left of it on a race’s morning', () => {
  // (every day's load known, and all of it done, so it can be summed by itself: each day's share of what's over seven or forty-two days)
  const loads = Array.from({ length: 56 }, (_, i) => [0, 60, 90, 0, 45, 130, 75][i % 7]! + (i > 27 ? 20 : 0)), from = on(2), m = fit.seasonOf({ today: from, fitness: 40, fatigue: 52, days: [60, 60, 60, 60, 60, 60, 60], mode: 'build', races: [], breaks: [], kept: 1, planned: Object.fromEntries(loads.map((x, i) => [on(i, from), x])), until: on(55, from) }); assert.equal(m.weeks.length, 8);
  const at = (n: number, first: number, long: number) => { const keep = Math.exp(-1 / long); return first * keep ** n + (1 - keep) * loads.slice(0, n).reduce((sum, x, i) => sum + x * keep ** (n - 1 - i), 0); };
  m.weeks.forEach((w, i) => { assert.equal(w.fatigue, Math.round(at((i + 1) * 7, 52, 7)), w.from); assert.equal(w.fitness, Math.round(at((i + 1) * 7, 40, 42)), w.from); });
  // form on a Monday's race is the two as the week before it ended, for whatever else is in the way
  for (const breaks of [[], [{ id: 'a', kind: 'away' as const, from: on(20), to: on(27), share: 0 }]]) for (const n of [37, 65, 93]) { const y = fit.seasonOf(ask({ breaks, races: [{ id: 'big', name: 'It', day: on(n), kind: 'race' }] })), was = week(y, on(n - 1)), r = race(y); assert.equal(r.fitness, was.fitness); assert.ok(Math.abs(r.form - (was.fitness - was.fatigue)) <= 1, `${r.form}: ${was.fitness} and ${was.fatigue}`); }
  for (const w of fit.seasonOf(ask()).weeks) assert.ok(Number.isInteger(w.fatigue) && w.fatigue >= 0);
});
