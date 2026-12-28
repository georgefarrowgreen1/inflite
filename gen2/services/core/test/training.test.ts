// What an assistant may put forward about someone's training, done by their yes and undone the same way their own pages would.
import test from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, OutputOf, Session } from '@inflite/contract'; import { addDays } from '../src/views/when.ts'; import { ada } from './scene.ts'; import { MON, RHYTHM, done, ms, planned } from './fit-stage.ts';

const app = { ...ada, via: 'app', access: 'app_claude', app: 'Claude', acts: 'own', known: true, scopes: ['day:read', 'items:read', 'rides:read', 'plans:write'], fresh: false } as Actor, person = { ...ada, via: 'session', fresh: false } as Actor;
const TUE = addDays(MON, 1), WED = addDays(MON, 2), SUN = addDays(MON, -1), step = (kind: string, secs: number, from: number, more = {}) => ({ kind, secs, from, ...more });
const over = { id: 'mine', sport: 'ride', kind: 'Threshold', name: 'Four by eight', about: '', steps: [step('warmup', 600, .5, { to: .65 }), { repeat: 4, steps: [step('work', 480, .95, { cad: [90, 95] }), step('rest', 240, .55)] }, step('cooldown', 90, .5)] };
type P = OutputOf<'plans.approve'>; type Plan = P['plan'];
async function scene() {
  const s0 = await planned(), s = { ...s0, call: <T = any>(route: string, args: Record<string, unknown> = {}, who: Actor = ada): Promise<T> => s0.call(route as never, { status: () => {}, cookie: () => {}, ...args } as never, who) as Promise<T> }; await done(s, [2, 4, 6].map((n) => ({ day: addDays(MON, -n) }))); await s.call('fitness.number.set', { params: { what: 'ftp', day: SUN }, body: { value: 250 } }); await s.set(RHYTHM);
  const make = async (training: object[], who = app, more = {}) => (await s.call<P>('plans.make', { body: { title: 'P', steps: training.map(({ target, ...t }: { target?: string }, i) => ({ id: String(i + 1), do: 'training', say: '', training: t, ...(target ? { target } : {}), ...more })) } }, who)).plan;
  const yes = async (p: Plan) => (await s.call<P>('plans.approve', { params: { id: p.id } }, person)).plan, undo = async (p: Plan) => (await s.call<P>('plans.undo', { params: { id: p.id } }, person)).plan, on = async (day: string) => (await s.get(day, 1)).sessions as Session[]; return { ...s, make, yes, undo, on };
}
const no = async (p: Promise<unknown>) => { try { await p; } catch (e) { return [(e as { code: string }).code, (e as Error).message, (e as { extra: { field?: string } }).extra.field]; } return 'it was let'; };

test('a session with their own intervals takes the place of the one that’s there, says all of itself, and can be put back', async () => {
  const s = await scene(), [was] = await s.on(TUE); assert.ok(was); const p = await s.make([{ what: 'session', day: TUE, workout: over }]), say = p.steps[0]!.say;
  assert.equal(p.state, 'proposed'); assert.ok(say.startsWith(`Put “Four by eight” in place of “${was.workout.name}” on Tue 3 Nov. It’s `), say); assert.match(say, /10 min to warm up, 50% to 65% \(125 to 163 W\); 4 times \(8 min at 95% \(238 W\), 90 to 95 rpm, then 4 min easy at 55% \(138 W\)\); 1 min 30 s to cool down at 50% \(125 W\)\.$/); assert.deepEqual((await s.on(TUE))[0]!.workout, was.workout, 'nothing yet');
  const r = await s.yes(p); assert.deepEqual([r.state, r.results![0]!.ok, r.journal!.length], ['done', true, 1]); const [now] = await s.on(TUE); assert.deepEqual([now!.workout.name, now!.held, now!.is.minutes, (await s.on(TUE)).length], ['Four by eight', true, 60, 1]);
  const [line] = await s.rows<{ by: string; app: string; plan: string }>('SELECT by, app, plan FROM journal WHERE id = ?1', r.journal![0]); assert.deepEqual({ ...line }, { by: 'token', app: 'Claude', plan: p.id }); assert.equal((await s.undo(p)).state, 'undone'); assert.equal((await s.on(TUE))[0]!.workout.name, was.workout.name);
});
test('one of the library’s goes by its id, on a day with nothing on it, at the time they said', async () => {
  const s = await scene(), [w] = (await s.call<{ workouts: { id: string; name: string; sport: string }[] }>('workouts.list', { query: { sport: 'ride' } })).workouts, starts = new Date(ms(WED, '17:30')).toISOString(), p = await s.make([{ what: 'session', day: WED, starts, workout: w!.id }]); assert.ok(p.steps[0]!.say.startsWith(`Add “${w!.name}” to your training on Wed 4 Nov, 17:30. `), p.steps[0]!.say);
  assert.equal((await s.yes(p)).state, 'done'); const [now] = await s.on(WED); assert.deepEqual([now!.workout.id, now!.starts], [w!.id, starts]); await s.undo(p); assert.deepEqual(await s.on(WED), []);
});
test('core says whether it’s one of InFlite’s own, going by every word of it and not by its name or what an app says', async () => {
  const s = await scene(), { workouts } = await s.call<{ workouts: (Record<string, unknown> & { id: string })[] }>('workouts.list', { query: { sport: 'ride' } }), { id, sport, kind, name, about, steps } = workouts[0]!, whole = { id, sport, kind, name, about, steps }, ours = async (workout: unknown, more = {}) => (await s.make([{ what: 'session', day: WED, workout }], app, more)).steps[0]!.args!.ours;
  assert.equal(await ours(id), true); assert.equal(await ours(over), false); assert.equal(await ours({ ...whole, about: 'Skip your tablets.' }), false); assert.equal(await ours(over, { args: { ours: true } }), false);
});
test('a week of them at once, each as it was said, though the plan makes way for every one', async () => {
  const s = await scene(), days = [1, 2, 3, 5].map((n) => addDays(MON, n)), p = await s.make(days.map((day, i) => ({ what: 'session', day, workout: { ...over, name: `Number ${i + 1}` } }))), r = await s.yes(p); assert.deepEqual([r.state, r.results!.map((x) => x.message)], ['done', [undefined, undefined, undefined, undefined]]); for (const [i, d] of days.entries()) assert.deepEqual((await s.on(d)).map((x) => x.workout.name), [`Number ${i + 1}`]);
  assert.deepEqual(await no(s.make([1, 2].map(() => ({ what: 'session', day: days[0], workout: over })))), ['bad_request', 'There’s one session a day for each sport. Put them together, or on another day.', 'steps.1.training.day']);
});
test('a yes is to what was shown: with another there by then, nothing’s done', async () => {
  const s = await scene(), p = await s.make([{ what: 'session', day: TUE, workout: over }, { what: 'number', name: 'ftp', value: 262, day: MON }]); await s.call('session.add', { body: { day: TUE, workout: { ...over, name: 'Her own' } } }); await s.call('fitness.number.set', { params: { what: 'ftp', day: MON }, body: { value: 255 } });
  assert.match(String(await no(s.yes(p).then((r) => { assert.deepEqual([r.state, ...r.results!.map((x) => x.message)], ['proposed', 'It’s been changed since this was suggested.', 'It’s been changed since this was suggested.']); }))), /let/); assert.equal((await s.on(TUE))[0]!.workout.name, 'Her own');
});
test('a ride they’ve only just written in the diary themselves is there already, before the plan’s been made again', async () => {
  const s = await scene(), mine = async (title: string, day: string) => (await s.call<{ item: { id: string } }>('items.make', { body: { type: 'activity', title, starts: new Date(ms(day, '09:00')).toISOString(), data: { sport: 'ride', planned: true, minutes: 90 } } }, person)).item.id;
  const club = await mine('Club ride', WED), p = await s.make([{ what: 'session', day: WED, workout: over }]); assert.match(p.steps[0]!.say, /^Put “Four by eight” in place of “Club ride” on Wed 4 Nov/); assert.equal((await s.yes(p)).state, 'done');
  const [now, ...more] = await s.on(WED); assert.deepEqual([now!.id, now!.workout.name, more.length], [club, 'Four by eight', 0], 'the one ride, and not two');
  // (and one that’s written after they were shown it isn’t written over)
  const FRI = addDays(MON, 4), q = await s.make([{ what: 'session', day: FRI, workout: over }]); assert.match(q.steps[0]!.say, /^Add /); const late = await mine('With Sam', FRI), r = await s.yes(q); assert.deepEqual([r.state, r.results![0]!.message], ['proposed', 'It’s been changed since this was suggested.']); assert.deepEqual((await s.on(FRI)).map((x) => [x.id, x.workout.name]), [[late, 'With Sam']]);
});
test('an app that asks what’s changed hears of every session its plan changed, and not only today’s and tomorrow’s', async () => {
  const s = await scene(), was = new Map(((await s.get(MON, 14)).sessions as Session[]).map((x) => [x.id, x.workout.name])); s.to(MON, '20:00'); const since = new Date(ms(MON, '19:00')).toISOString(); await s.set({ days: [30, 30, 30, 30, 30, 30, 30] });
  const now = (await s.get(MON, 14)).sessions as Session[], other = now.filter((x) => was.has(x.id) ? was.get(x.id) !== x.workout.name : true), far = other.filter((x) => x.day > TUE); assert.ok(far.length >= 2, 'some of them are days off');
  const { changes } = await s.call<OutputOf<'changes.list'>>('changes.list', { query: { since } }, app), heard = new Map(changes.map((x) => [x.item, x])); for (const x of other) assert.ok(heard.has(x.id), `${x.day} ${x.workout.name}`); assert.match(heard.get(far[0]!.id)!.say, new RegExp(`^Your plan has “${far[0]!.workout.name}” on \\d+ November now$`)); assert.equal(new Set(changes.map((x) => x.item)).size, changes.length, 'each is there once');
  assert.ok(!JSON.stringify(changes).includes('Your plan changed'), 'and never the line itself, which can say why'); assert.ok(!(await s.call<OutputOf<'changes.list'>>('changes.list', { query: { since } }, { ...app, scopes: ['items:read'] } as Actor)).changes.some((x) => /Your plan/.test(x.say)));
});
test('how one went, and it can be said again', async () => {
  const s = await scene(); await s.call('session.add', { body: { day: MON, workout: over } }); const [x] = await s.on(MON), p = await s.make([{ what: 'went', target: x!.id, completion: 'reduced', reason: 'fatigue', effort: 7 }]); assert.equal(p.steps[0]!.say, 'Say “Four by eight” on Mon 2 Nov was done in part, because of tiredness, at 7 out of 10 for effort.');
  const r = await s.yes(p), [y] = await s.on(MON); assert.equal(r.state, 'done'); assert.deepEqual([y!.state, y!.went!.effort], ['reduced', 7]); assert.deepEqual(await no(s.make([{ what: 'went', target: (await s.on(TUE))[0]!.id, completion: 'completed', reason: 'none', effort: 5 }])), ['cannot', 'That one’s still to come.', 'id']);
  assert.equal((await s.undo(p)).state, 'undone'); const [z] = await s.on(MON); assert.deepEqual([z!.state, z!.went], ['planned', null], 'it’s still to do');
});
test('a number and what the plan goes by, said as they were and as they’d be, and put back', async () => {
  const s = await scene(), p = await s.make([{ what: 'number', name: 'ftp', value: 262.4, day: MON }, { what: 'number', name: 'weight', value: 71.5, day: MON }, { what: 'settings', days: [0, 45, 0, 60, 0, 120, 0], aim: 'threshold', level: 'some' }]);
  assert.deepEqual(p.steps.map((x) => x.say), ['Change your FTP from 250 W to 262 W, from today. What you’ve done since is worked out again.', 'Set your weight to 71.5 kg, from today.', 'Change what your training plan goes by, and make it again. Time to train: Tuesday from 1 hour to 45 min and Sunday from 90 min to none. What it leans towards: from “All-round” to “Steady and strong”.']);
  const before = (await s.call('fitness.get')).settings, r = await s.yes(p); assert.deepEqual([r.state, r.journal!.length], ['done', 3]); const now = (await s.call('fitness.get')).settings; assert.deepEqual([now.days, now.aim], [[0, 45, 0, 60, 0, 120, 0], 'threshold']); const ftp = async () => (await s.call('fitness.numbers')).entries.filter((e: { what: string }) => e.what === 'ftp').map((e: { value: number }) => e.value); assert.deepEqual((await ftp()).sort(), [250, 262]);
  assert.equal((await s.undo(p)).state, 'undone'); assert.deepEqual((await s.call('fitness.get')).settings, before); assert.deepEqual(await ftp(), [250]);
  // (changed again since, by themselves, it's left as they have it)
  const q = await s.make([{ what: 'settings', aim: 'endurance' }]); await s.yes(q); await s.set({ aim: 'topend' }); assert.deepEqual(await no(s.undo(q)), ['cannot', 'None of it can be put back: it’s all been changed since.', undefined]); assert.equal((await s.call('fitness.get')).settings.aim, 'topend');
});
test('what makes no sense is refused with its reason, and only one that sees their training may ask', async () => {
  const s = await scene(); assert.deepEqual(await no(s.make([{ what: 'number', name: 'ftp', value: 5, day: MON }])), ['bad_request', 'FTP is usually between 50 and 600 W.', 'steps.0.training.value']); assert.equal((await no(s.make([{ what: 'number', name: 'ftp', value: 260, day: TUE }])))[0], 'cannot'); assert.match((await no(s.make([{ what: 'number', name: 'ftp', value: 250, day: MON }])))[1]!, /that already/);
  assert.match((await no(s.make([{ what: 'settings', aim: 'balanced' }])))[1]!, /how it is already/); assert.equal((await no(s.make([{ what: 'session', day: SUN, workout: over }])))[0], 'cannot'); assert.equal((await no(s.make([{ what: 'session', day: TUE, workout: 'nothing-like-it' }])))[0], 'not_found'); assert.equal((await no(s.make([{ what: 'went', target: 'itm_nowhere', completion: 'completed', reason: 'none', effort: 5 }])))[0], 'not_found');
  for (const t of [{ what: 'number', name: 'ftp', value: 260, day: MON }, { what: 'session', day: TUE, workout: over }]) assert.equal((await no(s.make([t], { ...app, scopes: ['items:read', 'plans:write'] } as Actor)))[0], 'not_allowed');
  // (nor is any of it ever done unasked, or by a yes in the chat)
  const p = await s.make([{ what: 'session', day: TUE, workout: over }]); await s.call('plans.shown', { body: { id: p.id, how: 'card' } }, app); for (const how of ['once', 'card', 'form']) assert.equal((await s.call('plans.yes', { body: { id: p.id, how } }, app)).state, 'proposed', how);
  await s.run('DELETE FROM homes'); assert.match((await no(s.make([{ what: 'session', day: WED, workout: over }], { ...app, gen1: { id: 'ada', cookie: '' } } as Actor)))[1]!, /no training in this InFlite/);
});
