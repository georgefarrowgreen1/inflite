// Two hundred things worked out by the first generation's own code (tools/fit-golden.mjs), and by ours, with the clock here at UTC and the person somewhere else.
process.env.TZ = 'UTC';
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import * as fit from '../src/index.ts'; import { ANSWERS, HOW_MANY, askOf, fileOf, numbersOf, plain, planAnswer, programmeAnswer, readOf, rideOf, type Sums } from './golden/made.ts';

const kept = <T>(what: keyof typeof HOW_MANY) => JSON.parse(readFileSync(new URL(`./golden/${what}.json`, import.meta.url), 'utf8')) as T[], G = fit as unknown as Sums, same = (x: number) => x;
const ZONES = ['Europe/London', 'Pacific/Auckland', 'America/Los_Angeles'] as const;
/** When it was, really, that a clock there read that. */
const instant = (wall: number, zone: string) => { let t = wall; for (let i = 0; i < 3; i++) t += wall - fit.toWall(t, zone); return t; };
/** Where we differ, and by exactly what: each of these lost its satellite for half a minute while it went on. 1.0 has those seconds as a stop, and we have them as moving. */
const WENT_ON: { [i: number]: { [k: string]: number } } = { 13: { moving: 3442, avgSpd: 7.99244 }, 46: { moving: 4127, avgSpd: 3.297777, tss: 87, kcal: 688 }, 55: { moving: 2492, avgSpd: 8.377634 }, 79: { moving: 4219, avgSpd: 3.059256 } };
const ours = <T extends Recorded>(all: T[]): T[] => all.map((w, i) => { const o = WENT_ON[i]; return o ? { ...w, read: { ...w.read, moving: o.moving }, sum: { ...w.sum, ...o } } : w; });
type Read = { start: string; name: string; sport: string; indoor: boolean; n: number; moving?: number }; type Recorded = { read: Read; sum: { [k: string]: number } };

/** What a stop has no part in with us, and has with 1.0 when it's under an hour. The test after next asks for those 1.0's way. */
const STOPPED = ['avgPwr', 'np', 'iF', 'tss', 'hrZones', 'kcal'], unstopped = (w: Recorded) => ({ ...w, sum: Object.fromEntries(Object.entries(w.sum).filter(([k]) => !STOPPED.includes(k))) }), rested = (w: Recorded) => w.sum.secs! - w.sum.moving! >= 0;
for (const what of ['recordings', 'plans', 'programmes', 'more'] as const) test(`${what}: all ${HOW_MANY[what]} as 1.0 has them, to its own rounding`, () => { const want = what === 'recordings' ? ours(kept<Recorded>(what)) : kept<object>(what); assert.equal(want.length, HOW_MANY[what]); want.forEach((w, i) => { const got = JSON.parse(JSON.stringify(ANSWERS[what](i, G, same))), loose = what === 'recordings' && rested(w as Recorded); assert.deepEqual(loose ? unstopped(got) : got, loose ? unstopped(w as Recorded) : w, `${what} ${i}`); }); });
test('and in one that stopped, the power is the riding’s, so it’s no lower, and its load no higher', () => { let less = 0; ours(kept<Recorded>('recordings')).forEach((w, i) => { if (!rested(w)) return; const { sum } = JSON.parse(JSON.stringify(ANSWERS.recordings(i, G, same))) as Recorded; for (const k of ['avgPwr', 'np']) if (w.sum[k] !== undefined) assert.ok(sum[k]! >= w.sum[k]!, `${i} ${k}`); assert.ok(sum.tss! <= w.sum.tss! + 1, `${i}: ${sum.tss}, ${w.sum.tss}`); if (sum.tss! < w.sum.tss!) less++; }); assert.ok(less > 3, `${less}`); });
test('with every gap a stop, those are as 1.0 has them too', () => { const first = { ...G, summarise: (a: fit.Recording, n: fit.Thresholds) => fit.summarise({ ...a, stops: true }, n), movingOf: (a: fit.Recording) => fit.movingOf({ ...a, stops: true }) } as unknown as Sums; kept<Recorded>('recordings').forEach((w, i) => { const r = JSON.parse(JSON.stringify(ANSWERS.recordings(i, first, same))) as Recorded; assert.equal(r.read.moving, w.read.moving, `${i}`); assert.deepEqual(r.sum, w.sum, `${i}`); }); });
test('there are two hundred, and of every sort', () => {
  assert.equal(Object.values(HOW_MANY).reduce((a, b) => a + b), 200); const r = kept<Recorded & { read: { cut?: number; laps: unknown[] } }>('recordings'); assert.deepEqual([...new Set(r.map((x) => x.read.sport))].sort(), ['ride', 'row', 'run', 'swim', 'walk']); for (const k of ['power', 'hr', 'pace', 'time']) assert.ok(r.some((x) => (x.sum as unknown as { kind: string }).kind === k), k); assert.ok(r.some((x) => x.read.laps.length > 1));
  const p = kept<ReturnType<typeof planAnswer>>('plans'), kinds = new Set(p.flatMap((x) => x.days.map((d) => /^r\w:(\w+)/.exec(d[1] ?? '')?.[1] ?? d[1]))); for (const k of ['threshold', 'vo2', 'sweet', 'tempo', 'sprint', 'long', 'endurance', 'recovery', 'event', 'openers', 'run-easy-40', 'swim-endurance']) assert.ok(kinds.has(k), k);
});
for (const [z, zone] of ZONES.entries()) test(`someone in ${zone}: what they recorded is on their day, by their clock, and their plan is what their own phone would have had`, () => {
  const read = ours(kept<Recorded>('recordings')), plans = kept<ReturnType<typeof planAnswer>>('plans'), programmes = kept<object>('programmes'), there = (wall: number) => { const t = instant(wall, zone); assert.equal(fit.toWall(t, zone), wall); return fit.toWall(t, zone); };
  for (let i = z; i < 100; i += 3) { // a file says when it was in real time; and it's read here, where the clock says something else
    const made = rideOf(i), at = instant(made.start, zone), file = fileOf(i, { ...made, start: at }, G), a = readOf(file, `${i}.${file.kind}`, G), wall = fit.toWall(a.start, zone), n = numbersOf(i), used = { ftp: n.ftp, heart: n.lthr, max: n.maxHr, run: n.runPace, swim: n.css }, want = read[i]!;
    assert.equal(plain(wall), want.read.start, `${i}`); assert.equal(file.kind === 'gpx' ? a.name : fit.defaultName(a.sport, wall, a.indoor), want.read.name); assert.equal(fit.dayOf(wall), want.read.start.slice(0, 10));
    // and the same by core's one way in: its day, and its figures but for what's lost by keeping whole metres
    let asked = 0; const [w] = fit.work(file, null, (start) => (asked = start, used)); assert.equal(asked, a.start); assert.equal(w!.sport, want.read.sport); const [first] = fit.work(file, null, () => used, true); for (const k of ['np', 'avgPwr', 'maxPwr', 'maxHr']) assert.equal(first!.sums[k as 'np'], want.sum[k], `${i} ${k}`); assert.ok(Math.abs(w!.seconds - want.sum.moving!) <= 3, `${i} ${w!.seconds}, ${want.sum.moving}`); assert.ok(Math.abs((w!.metres ?? 0) - want.sum.dist!) <= 1.5);
  }
  plans.forEach((want, i) => assert.deepEqual(JSON.parse(JSON.stringify(planAnswer(i, G, there))), want, `plan ${i}`)); programmes.forEach((want, i) => assert.deepEqual(programmeAnswer(i, G, there), want, `programme ${i}`));
});
test('and `planOf` gives those days, session for session, where nothing of ours has a say', () => {
  let compared = 0; const plans = kept<ReturnType<typeof planAnswer>>('plans');
  plans.forEach((want, i) => { const a = askOf(i, G), free = (day: string) => a.settings.days[(new Date(fit.wallOf(day)).getUTCDay() + 6) % 7]!, to = fit.dayOf(fit.wallOf(a.today) + (i < 25 ? 6 : 13) * fit.DAY), days = want.days.filter(([day, id, , , is]) => day >= a.today && day <= to && id && !/done/.test(is));
    // (easier after a bad night, never on a day with no time, not worn out for having nothing written down before last month, and round what's theirs: plan.test.ts has those)
    if (a.checks[a.today] || a.nights.some((n) => n.day === a.today) || a.held.length || (a.settings.run || a.settings.swim || a.race) && a.acts.every((x) => x.start > fit.wallOf(a.today) - 125 * fit.DAY) || days.some(([day, , minutes]) => minutes > free(day))) return; compared++;
    // (nor its runs, which 1.0 made as long as the day had room for: body.test.ts has how far they go now)
    const rides = days.filter(([, id]) => !String(id).startsWith('run'));
    assert.deepEqual(fit.planOf(a).sessions.filter((s) => s.day <= to && s.sport !== 'run').map((s) => [s.day, s.workout.id, s.is.minutes, s.is.load]), rides.map(([day, id, minutes, load]) => [day, id, Math.round(minutes), load]), `${i}`); });
  assert.ok(compared >= 7, `${compared}`);
});
