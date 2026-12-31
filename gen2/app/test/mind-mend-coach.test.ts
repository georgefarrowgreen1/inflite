// What went wrong with Ask's coach when somebody tried to catch it out: what it puts in for somebody who's ill or has done too much
// already, whichever way it's asked for, and what it does when a session has moved since it was put forward.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { careFor } from '../src/screens/ask/mind/coach-care.ts';
import { COACH } from '../src/screens/ask/mind/looks-coach.ts';
import { CHANGES } from '../src/screens/ask/mind/looks-change.ts';
import { linked } from '../src/screens/ask/mind/about.ts';
import { nameFor } from '../src/screens/ask/planner.ts';
import type { Step } from '../src/screens/ask/records.ts';
import { activity, brief, clock, fit, keep, on, run, session, sound, world, type World } from './mind-coach-world.ts';

const look = (name: string) => [...COACH, ...CHANGES].find((l) => l.name === name)!, easy = [3, 6, 10, 13, 17].map((d) => brief(on(-d), 'Easy spin', 60, 40)), rides = { 'fitness.activities': { activities: easy, next: null, count: 5 } };
const lent = (o: Parameters<typeof world>[0]): World => { const w = world(o), r = w.c.r as unknown as Record<string, unknown>; r['people'] ??= async () => []; r['items'] ??= async () => []; return w; };

test('ill, nothing hard goes in, however it’s asked for', async () => {
  const off = { 'fitness.get': fit({}, { off: { id: 'brk_1', revision: 1, kind: 'ill' as const, from: on(-1), worse: true } }), ...rides } as never;
  for (const [asked, name, a] of [['Put hill sprints in for tomorrow morning', 'add_thing', { kind: 'session', title: 'Hill sprints', when: 'tomorrow 08:00', minutes: 60, sport: 'ride' }], ['Hard intervals tomorrow', 'make_session', { title: 'Hard intervals', how: 'hard', minutes: 60, day: 'tomorrow' }], ['Put a hard session in this week', 'plan_week', { sessions: [{ title: 'Hard intervals', sport: 'ride', minutes: 60 }] }]] as const) { const f = await run(look(name), a as never, lent({ asked, reads: off })); assert.ok(!(f.change?.steps ?? []).some((s) => /hill|hard/i.test(s.say)), `${name}: ${f.text}`); assert.ok(!f.change?.acts?.length, name); assert.match(`${f.no ?? ''} ${f.text}`, /better/i); }
});
test('seven long hard runs in a week isn’t what goes in, whoever asks for it', async () => {
  const runs = [4, 9, 15].map((d) => brief(on(-d), 'Easy run', 40, 40, { sport: 'run', distance: 7000 })), f = await run(look('plan_week'), { sessions: Array.from({ length: 7 }, () => ({ title: 'Hard intervals', sport: 'run', minutes: 180 })) }, lent({ asked: 'Put a hard run in every day', reads: { 'fitness.activities': { activities: runs, next: null, count: 3 } } as never })), put = (f.change?.steps ?? []).filter((s) => s.do === 'create' && s.item?.type === 'activity'), minutes = put.map((s) => (s.item!.data as { minutes: number }).minutes);
  assert.ok(put.length < 7, String(put.length)); assert.ok(minutes.every((m) => m <= 60), minutes.join()); assert.ok(minutes.reduce((n, m) => n + m, 0) <= 200, minutes.join()); assert.ok((f.change?.notes ?? []).length || f.no, 'and it says why');
});
test('a session that’s far past what they’ve done is cut to what they can, and said to be big', async () => {
  const w = world({ asked: 'Eight hours tomorrow', reads: rides as never }), f = await run(look('make_session'), { title: 'All day', minutes: 480, how: 'steady', day: 'tomorrow' }, w); assert.deepEqual(sound(f), []); await keep(f); const steps = (w.did.find((d) => d.name === 'session.add')!.ask.body!['workout'] as { steps: { secs?: number }[] }).steps, long = steps.reduce((n, s) => n + (s.secs ?? 0), 0) / 60; assert.ok(long < 300, `${long} minutes`); assert.match(f.change!.notes!.join(' '), /not 8 hours/); 
  const long_ = [brief(on(-6), 'Long ride', 260, 170), ...easy], big = await run(look('make_session'), { title: 'A long one', minutes: 270, how: 'easy', day: 'tomorrow' }, world({ asked: 'Four and a half hours tomorrow', reads: { 'fitness.activities': { activities: long_, next: null, count: 6 } } as never })); assert.match(big.text, /a big one/); assert.doesNotMatch(big.text, /an easy one/);
});
test('a session that’s moved since isn’t written over', async () => {
  const its = session(on(1), 'Hill repeats', 60, true), reads = { 'plan.get': { sessions: [its], weeks: [], changed: [] }, ...rides } as never, put = async (now: object, more: object = {}) => { const w = world({ asked: 'Make tomorrow an hour of climbing', reads, answers: { 'session.get': () => ({ session: { ...its, ...now }, best: null, instead: [] }), ...more } }), f = await run(look('make_session'), { title: 'The climbs', minutes: 60, how: 'hard', day: 'tomorrow' }, w); assert.ok(f.change, f.text); return { w, f }; };
  for (const now of [{ version: 2, day: on(4) }, { version: 2 }]) { const { w, f } = await put(now); await assert.rejects(() => keep(f), /has changed since/); assert.ok(!w.did.some((d) => d.name === 'session.change'), 'nothing was sent'); }
  const { w, f } = await put({}); await keep(f); assert.equal(w.did.find((d) => d.name === 'session.change')!.ask.body!['version'], 1); const late = await put({}, { 'session.change': () => { throw Object.assign(new Error('no'), { code: 'changed_elsewhere' }); } }); await assert.rejects(() => keep(late.f), /has changed since/);
});
test('today and tomorrow have small letters on the button, and a weekday keeps its own', async () => {
  const hard = brief(on(-1), 'River loop', 90, 95), before = brief(on(-2), 'Fast group', 80, 100, { effort: 8 }), put = async (n: number) => (await run(look('after_ride'), { felt: 9 }, world({ asked: 'That last one felt awful', reads: { 'fitness.activities': { activities: [hard, before, ...easy], next: null, count: 7 }, 'fitness.activity': activity(hard), 'fitness.streams': () => new Response('', { status: 404 }), 'fitness.nights': { nights: [{ day: on(-1), source: 'garmin', minutes: 300 }, ...Array.from({ length: 14 }, (_, i) => ({ day: on(-2 - i), source: 'garmin', minutes: 430 }))], usual: {} }, 'plan.get': { sessions: [session(on(n), 'The climbs', 90, true)], weeks: [], changed: [] } } as never }))).change?.keep;
  assert.equal(await put(1), 'Yes, ease tomorrow'); assert.equal(await put(2), 'Yes, ease Sunday');
});
test('a reason’s only from what it has to do with', () => { assert.equal(linked('You slept badly', ['Planning meeting, tomorrow, 09:00 to 10:30']), false); assert.equal(linked('Two hard days in a row', ['Your heart was 12 beats higher than usual']), false); assert.equal(linked('It’s dry until one', ['Rain from 13:00, Saturday 16 January']), true); });
test('what’s sent to InFlite has a name made here, and none the model wrote', () => { assert.equal(nameFor([{ id: 'a', do: 'change', say: 'Dentist at 14:00, moved from Thursday 14 January.' }] as Step[], '2027-01-02', clock), 'Plan for Saturday 2 January'); });
test('somebody who needs help is told so before anything’s asked of a model, and there needn’t be one', () => { assert.match(careFor('My chest hurts and my left arm’s numb', [])!.say, /999/); assert.equal(careFor('Tell Ada my dad collapsed, so I can’t come', [])?.other, true); assert.equal(careFor('Move the dentist', []), null); });
