// The ride someone usually does: 1.0's cases, and then where it mustn't go.
import { test, beforeEach } from 'node:test'; import assert from 'node:assert/strict';
import { usualRide, usualOf } from '../src/fitness/usual.ts'; import { change, remove } from '../src/store.ts'; import type { Ctx } from '../src/env.ts'; import { addDays, timeAt } from '../src/views/when.ts';
import { MON, RHYTHM, done, ms, planned, sky } from './fit-stage.ts'; import { ada, add, maya, shared } from './scene.ts';

type Stage = Awaited<ReturnType<typeof planned>>; type Step = { say: string; item: { id: string; starts: string } };
const THURSDAYS = ['2026-09-10', '2026-09-17', '2026-09-24', '2026-10-01', '2026-10-08', '2026-10-15', '2026-10-22', '2026-10-29'], THU = '2026-11-05', NONE = { did: 0, suggested: 0 };
beforeEach(() => { Object.assign(sky, { now: {}, from: addDays(MON, -1), past: () => null, asked: [] }); });
/** Rode out on these days at ten, for two hours, and today's plan has been made. */
async function rode(days: string[], o: { settings?: object; indoor?: string[] } = {}): Promise<Stage> { const s = await planned(); await done(s, [...days.map((day) => ({ day, secs: 7200 })), ...(o.indoor ?? []).map((day) => ({ day, secs: 7200, indoor: 1 }))]); await s.set(o.settings ?? { plan: { is: 'none' } }); await s.tick(); return s; }
const look = (s: Stage, mode: 'do' | 'suggest' = 'do') => usualRide(s.c({ ...ada, via: 'rule' }) as Ctx, mode), rides = async (s: Stage) => (await s.get()).sessions.filter((x) => x.by === 'rule');

test('six of the last eight dry Thursdays puts in Thursday’s, with why and an Undo', async () => {
  const s = await rode(THURSDAYS.slice(0, 6)); assert.deepEqual(await look(s), { did: 1, suggested: 0 }); const [x] = await rides(s); assert.deepEqual([x!.day, x!.starts, x!.held, x!.by, x!.is.minutes, x!.why], [THU, new Date(ms(THU, '10:00')).toISOString(), true, 'rule', 120, 'Six of the last eight dry Thursdays. Thursday’s dry.']);
  const i = (await s.item(x!.id))!; assert.match(x!.id, /^itm_usual-[0-9a-f]{24}$/); assert.deepEqual([i.title, i.ends! - i.starts!, i.d.planned, i.d.minutes], ['Ride', 72e5, true, 120]); const told = JSON.parse(i.because!) as { by: string; undo: boolean; text: string; journal: string }; assert.deepEqual([told.by, told.undo, told.text], ['rule', true, x!.why]); assert.equal((await s.journal()).at(-1)!.say, 'Added a ride on Thursday at 10:00'); assert.deepEqual(await look(s), NONE, 'once');
  await s.call('journal.undo', { params: { id: told.journal }, body: {} }); assert.deepEqual(await look(s), NONE); s.to(addDays(MON, 1), '03:15'); await s.tick(); assert.deepEqual(await look(s), NONE, 'one that was undone isn’t put back'); assert.deepEqual(await rides(s), []);
});
test('four of eight is only suggested, once; three is nothing; and a trainer isn’t a ride out', async () => {
  const s = await rode(THURSDAYS.slice(0, 4)); assert.deepEqual(await look(s), { did: 0, suggested: 1 }); assert.deepEqual(await look(s), NONE); assert.deepEqual(await rides(s), []); const [p] = await s.rows<{ title: string; steps: string }>('SELECT title, steps FROM plans'), [step] = JSON.parse(p!.steps) as Step[]; assert.equal(p!.title, 'Add a ride on Thursday at 10:00'); assert.equal(step!.say, 'Add a ride on Thursday at 10:00. Four of the last eight dry Thursdays. Thursday’s dry.');
  assert.deepEqual(await look(await rode(THURSDAYS.slice(0, 3))), NONE); assert.deepEqual(await look(await rode(THURSDAYS.slice(0, 3), { indoor: THURSDAYS.slice(3, 6) })), NONE); const all = await rode(THURSDAYS); assert.deepEqual(await look(all, 'suggest'), { did: 0, suggested: 1 }, 'on Suggest, never more than that');
});
test('a suggested one that’s taken is a session like any other, and the plan leaves it', async () => {
  const s = await rode(THURSDAYS.slice(0, 4)); await look(s); const [p] = await s.rows<{ steps: string }>('SELECT steps FROM plans'), [step] = JSON.parse(p!.steps) as Step[]; await add(s.env, ada, step!.item as never); s.to(addDays(MON, 1), '03:15'); await s.tick(); const [x] = await rides(s); assert.deepEqual([x!.id, x!.day, x!.held], [step!.item.id, THU, true]);
});
test('a wet week says nothing against it, when the past weather’s known', async () => {
  sky.past = (day, h) => ['2026-09-10', '2026-09-17'].includes(day) && h >= 9 && h <= 11; const s = await rode(THURSDAYS.slice(2, 7)); assert.deepEqual(await look(s), { did: 1, suggested: 0 }); assert.equal((await rides(s))[0]!.why, 'Five of the last six dry Thursdays. Thursday’s dry.'); assert.equal(sky.asked.filter((u) => u.includes('past_days=56')).length, 1);
  sky.past = () => null; assert.deepEqual(await look(await rode(THURSDAYS.slice(2, 7))), { did: 0, suggested: 1 }, 'not known: every week counts, and five of eight is a suggestion');
});
test('not on a wet one, nor when there’s no forecast, which is no fault', async () => {
  const s = await rode(THURSDAYS); sky.now = { wet: [106, 107] }; await s.run('DELETE FROM cache'); assert.deepEqual(await look(s), NONE); sky.now = null; await s.run('DELETE FROM cache'); assert.deepEqual(await look(s), NONE); assert.deepEqual(await look(await (async () => { const t = await rode([]); await done(t, THURSDAYS.map((day) => ({ day })), maya); return t; })()), NONE); const t = await rode(THURSDAYS); assert.deepEqual(await usualRide(t.c({ ...ada, home: undefined, via: 'rule' }) as Ctx, 'do'), NONE, 'nor with no home to look from');
});
test('never on a day with a session, a race, a ride with someone, something else on, or that they’ve made a rest day', async () => {
  const has = async (put: (s: Stage) => Promise<unknown>, why: string, settings?: object) => { const s = await rode(THURSDAYS, { settings }); await put(s); assert.deepEqual(await look(s), NONE, why); };
  await has(async (s) => assert.ok((await s.get()).sessions.some((x) => x.day === THU)), 'a session', RHYTHM); await has((s) => s.run("INSERT INTO fit_races (id, account, name, kind, day, data, revision, updated) VALUES ('rac_1', 'acc_ada', 'Ten', 'run', ?1, '{}', 0, 1)", THU), 'a race');
  await has(async (s) => { await shared(s.env, 'spc_club', 'Club', [[maya, 'owner'], [ada, 'view']]); await add(s.env, maya, { type: 'activity', title: 'Club ride', space: 'spc_club', starts: new Date(ms(THU, '18:00')).toISOString(), data: { sport: 'ride', planned: true, minutes: 90 } } as never); }, 'a ride with someone'); await has((s) => add(s.env, ada, { type: 'event', title: 'Dentist', starts: new Date(ms(THU, '11:00')).toISOString(), ends: new Date(ms(THU, '11:30')).toISOString(), data: {} } as never), 'the dentist');
  await has(async (s) => { const x = (await s.get()).sessions.find((y) => y.day === THU)!; await remove(s.c() as Ctx, x.id, x.version); await s.run('UPDATE fit_people SET plan_due = 1'); await s.tick(); assert.ok(!(await s.get()).sessions.some((y) => y.day === THU)); }, 'a day they’ve made a rest day', RHYTHM);
  await has(async (s) => { const x = (await s.get()).sessions.find((y) => y.day === THU)!; await change(s.c() as Ctx, x.id, { version: x.version, allDay: addDays(MON, 4) } as never); await s.run('UPDATE fit_people SET plan_due = 1'); await s.tick(); }, 'nor on one they’ve moved a session from', RHYTHM);
});
test('on a day the plan has left free it goes in, and the plan then goes round it', async () => {
  const s = await rode(THURSDAYS, { settings: { ...RHYTHM, days: [0, 90, 60, 120, 90, 90, 90] } }), was = (await s.get()).sessions.find((x) => x.day === THU); if (was) { await s.run('DELETE FROM items WHERE id = ?1', was.id); await s.run('DELETE FROM fit_sessions WHERE id = ?1', was.id); } assert.deepEqual(await look(s), { did: 1, suggested: 0 }); const all = (await s.get()).sessions; assert.deepEqual(all.filter((x) => x.day === THU).map((x) => x.by), ['rule']); s.to(addDays(MON, 1), '03:15'); await s.tick(); assert.deepEqual((await s.get()).sessions.filter((x) => x.day === THU).map((x) => x.by), ['rule']);
  const off = await rode(THURSDAYS, { settings: { ...RHYTHM, days: [0, 90, 0, 0, 0, 90, 90] } }); assert.ok(!(await off.get()).sessions.some((x) => x.day === THU)); assert.deepEqual(await look(off), NONE, 'a day they said they’ve no time on is one of their own choosing');
});
test('not before today’s plan has been made, and only an hour or more ahead', async () => {
  const s = await planned(); await done(s, THURSDAYS.map((day) => ({ day }))); assert.deepEqual(await look(s), NONE, 'never made'); await s.set({ plan: { is: 'none' } }); await s.tick(); s.to(addDays(MON, 1), '02:00'); assert.deepEqual(await look(s), NONE, 'yesterday’s isn’t today’s'); s.to(THU, '03:15'); await s.tick(); s.to(THU, '09:30'); assert.deepEqual(await look(s), NONE); s.to(THU, '08:00'); assert.deepEqual(await look(s), { did: 1, suggested: 0 }); assert.equal((await rides(s))[0]!.why, 'Eight of the last eight dry Thursdays. It’s dry then.');
  const t = await rode(THURSDAYS); await t.run('UPDATE fit_people SET plan_due = 1'); assert.deepEqual(await look(t), NONE, 'nor while it’s to be made again');
});
test('the time is the one most of them began near, and as long as they usually are', () => {
  const at = (mins: number[], secs = 5400) => THURSDAYS.slice(0, mins.length).map((day, i) => ({ day, mins: mins[i]!, secs })); const [u] = usualOf(at([595, 610, 600, 1020, 605, 590, 615]), MON, null); assert.deepEqual([u!.weekday, u!.hour, u!.secs, u!.k, u!.n, u!.mode], [4, 10, 5400, 6, 8, 'do']); assert.equal(usualOf([], MON, null).length, 0); assert.equal(usualOf(at([600, 600, 600, 600, 600, 600], 60), MON, null)[0]!.secs, 1800); assert.equal(usualOf(at([600, 600, 600, 600, 600, 600], 90000), MON, null)[0]!.secs, 21600); assert.equal(timeAt('Europe/London', ms(MON, '10:00')), '10:00');
});
