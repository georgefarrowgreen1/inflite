// What they've done this week, this month and this year, and each activity's figures for Explore.
import test from 'node:test'; import assert from 'node:assert/strict'; import type { Actor, AnswerOf } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts';
import { inRow, spansOf, whichOf } from '../src/fitness/totals.ts'; import { addDays, dayAt, startOf } from '../src/views/when.ts'; import { ada, tom } from './scene.ts'; import { HOUR, NOW, asFit, says, stage } from './fit-rides.ts';

type S = Awaited<ReturnType<typeof stage>>; const Z = 'Europe/London', today = dayAt(Z, NOW), day = (n: number) => addDays(today, n), at = (n: number, hour = 8) => startOf(Z, day(n)) + hour * HOUR, key = testActor({ account: 'acc_ada', name: 'Ada', via: 'token', scopes: ['rides:read'] as Actor['scopes'] });
const totals = (s: S, who: Actor = ada): Promise<AnswerOf<'fitness.totals'>> => s.core.ok(who, 'fitness.totals', {}), figures = async (s: S, q: object = {}, who: Actor = ada): Promise<AnswerOf<'fitness.figures'>['activities']> => (await s.core.ok(who, 'fitness.figures', { query: { from: day(-60), to: day(1), ...q } } as never)).activities;
const done = (n: number, metres: number, data: object = {}, secs = 3600) => says(`r${n}-${metres}`, at(n, 0) + 6e4, { secs, data: { distance: metres, ...data } }), none = { count: 0, minutes: 0, distance: 0, climb: 0 };

test('a week begins on its Monday and a month and a year on their first, whichever year the week began in', () => {
  assert.deepEqual(spansOf('2026-12-24'), { week: '2026-12-21', month: '2026-12-01', year: '2026-01-01' }); assert.deepEqual(spansOf('2027-01-02'), { week: '2026-12-28', month: '2027-01-01', year: '2027-01-01' }); assert.deepEqual(spansOf('2026-06-01'), { week: '2026-06-01', month: '2026-06-01', year: '2026-01-01' });
});
test('days in a row are up to today, or to yesterday while there’s nothing yet today', () => {
  assert.equal(inRow(['2026-12-20', '2026-12-22', '2026-12-23', '2026-12-24'], '2026-12-24'), 3); assert.equal(inRow(['2026-12-22', '2026-12-23'], '2026-12-24'), 2); assert.equal(inRow(['2026-12-21', '2026-12-22'], '2026-12-24'), 0); assert.equal(inRow([], '2026-12-24'), 0); assert.equal(inRow(['2025-12-31', '2026-01-01'], '2026-01-01'), 2);
});
test('nothing yet is noughts and no sport', async () => { const s = await stage(); assert.deepEqual(await totals(s), { on: today, sport: null, week: none, month: none, year: none, row: 0 }); assert.deepEqual(await figures(s), []); });
test('each ride is in the spans it’s in, and nothing older or anybody else’s is', async () => {
  const s = await stage(), from = spansOf(today); await s.list('garmin', [done(0, 20_000, { climb: 210 }), done(-1, 30_000), done(-40, 40_000), done(-400, 50_000)]); const t = await totals(s), its = [[0, 20_000], [-1, 30_000], [-40, 40_000], [-400, 50_000]] as const;
  for (const k of ['week', 'month', 'year'] as const) { const had = its.filter(([n]) => day(n) >= from[k]); assert.deepEqual([t[k].count, t[k].distance, t[k].minutes], [had.length, had.reduce((n, [, m]) => n + m, 0), had.length * 60], k); assert.equal(t[k].climb, 210); }
  assert.deepEqual([t.sport, t.row, t.on], ['ride', 2, today]); assert.equal((await totals(s, tom)).year.count, 0);
});
test('rides come first, and with none of them it’s what they’ve done most of', async () => {
  const s = await stage(); await s.list('garmin', [done(0, 8000, { sport: 'run' }), done(-1, 2000, { sport: 'swim' }, 900)]); let t = await totals(s); if (t.year.count) assert.equal(t.sport, 'run'); assert.equal(t.week.distance, 8000); assert.equal(t.row, 2, 'and days in a row are of anything');
  await s.list('garmin', [done(0, 8000, { sport: 'run' }), done(-1, 2000, { sport: 'swim' }, 900), done(0, 5000, {}, 600)]); t = await totals(s); assert.deepEqual([t.sport, t.week.distance], ['ride', 5000]);
});
test('a ride in the last days of the old year doesn’t make the new one all rides', () => {
  const of = (sport: 'ride' | 'run' | 'swim', year: number, week: number) => ({ sport, year_count: year ? 1 : 0, year_minutes: year || null, week_count: week ? 1 : 0, week_minutes: week || null }); assert.equal(whichOf([of('ride', 0, 90), of('run', 30, 30)])?.sport, 'run'); assert.equal(whichOf([of('ride', 0, 90), of('swim', 20, 20), of('run', 30, 30)])?.sport, 'run', 'the most of this year');
  assert.equal(whichOf([of('run', 0, 200), of('ride', 0, 90)])?.sport, 'ride', 'with nothing this year, the week'); assert.equal(whichOf([of('run', 300, 30), of('ride', 10, 0)])?.sport, 'ride'); assert.equal(whichOf([of('run', 0, 40), of('swim', 0, 60)])?.sport, 'swim'); assert.equal(whichOf([]), null);
});
test('what’s in the Bin is in neither, and a key gets neither what only Strava knows of', async () => {
  const s = await stage(); await s.list('strava', [done(0, 50_000)]); await s.list('garmin', [done(-1, 20_000)]); assert.deepEqual([(await totals(s)).row, (await totals(s, key)).row], [2, 1]); assert.equal((await figures(s)).length, 2); assert.deepEqual((await figures(s, {}, key)).map((a) => a.distance), [20_000]); await assert.rejects(totals(s, testActor({ account: 'acc_ada', name: 'Ada', via: 'token', scopes: ['items:read'] as Actor['scopes'] })), /not_allowed/);
  const [gone] = (await figures(s, {}, key)); await s.core.ok(ada, 'items.remove', { params: { id: gone!.id }, query: { version: (await s.one(gone!.id)).version } }); assert.deepEqual((await figures(s)).map((a) => a.distance), [50_000]); assert.equal((await totals(s)).row, 1);
});
test('an activity has the figures that are known of it and no others, oldest first, in the days and the sport asked for', async () => {
  const s = await stage(); await s.core.ok(ada, 'fitness.number.set', { params: { what: 'ftp', day: day(-50) }, body: { value: 200 } } as never); await s.send(ada, asFit({ start: at(-5), secs: 2400, watts: 200, beats: 140 })); await s.list('garmin', [done(-9, 12_000), done(-8, 13_000, { climb: 0 }), done(-3, 7000, { sport: 'run' })]);
  const [plain, flat, ride, ...more] = await figures(s, { sport: 'ride' }); assert.equal(more.length, 0); assert.deepEqual([plain!.day, ride!.day], [day(-9), day(-5)]); assert.equal(flat!.climb, 0, 'flat, and not unknown'); for (const k of ['power', 'heart', 'share', 'work', 'climb', 'cadence']) assert.ok(!(k in plain!), k); assert.deepEqual([plain!.minutes, plain!.distance], [60, 12_000]);
  assert.ok(Math.abs(ride!.power! - 200) <= 2 && Math.abs(ride!.heart! - 140) <= 3 && Math.abs(ride!.share! - 1) < .02 && Math.abs(ride!.work! - 480) < 10, JSON.stringify(ride)); assert.equal((await figures(s)).length, 4, 'any sport, when none’s asked for'); assert.equal((await figures(s, { from: day(-6) })).length, 2);
  await assert.rejects(figures(s, { from: day(-900) }), /invalid|too/i); assert.deepEqual(await figures(s, { from: day(3), to: day(1) }), []);
});
