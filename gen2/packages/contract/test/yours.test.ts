// The one rule for a yes on a card, which only the app's word says that a person gave: each thing that sends it to InFlite's own page, by itself, in a plan that's otherwise fine.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Item, Plan, mine, yours } from '../src/index.ts';

type Was = Record<string, unknown>; type Step = Record<string, unknown>; type O = Parameters<typeof yours>[2];
const at = '2026-12-26T09:00:00Z', OK: O = { mail: false, known: true, acts: 'own', waits: false, trains: false, whole: true };
const plan = (steps: Step[]) => ({ id: 'pln_1', title: 'Add “Milk”', said: 'Milk', state: 'proposed', journal: [], results: [], created: at, by: 'app', steps: steps.map((s, i) => ({ id: `s${i + 1}`, say: 'Add the to-do “Milk”.', said: 'Milk', ...s })) }) as unknown as Parameters<typeof yours>[0];
const lunch = (n: number, more: Was = {}) => ({ id: `itm_${n}`, type: 'event', title: 'Lunch', space: 'me', owner: 'acc_maya', source: 'inflite', sealed: false, links: [], version: 3, created: at, updated: at, starts: '2026-12-29T12:00:00Z', ends: '2026-12-29T13:00:00Z', data: {}, ...more });
const all = new Map(Array.from({ length: 9 }, (_, i) => [`itm_${i}`, lunch(i) as unknown as Item]));
const milk = { type: 'task', title: 'Milk', space: 'me', sealed: false, links: [], data: { due: '2026-12-29' } }, ride = { type: 'activity', title: 'Ride', space: 'me', sealed: false, links: [], starts: '2026-12-29T10:00:00Z', ends: '2026-12-29T11:30:00Z', data: { sport: 'ride', planned: true, minutes: 90 } };
const add = (item: Step, more: Step = {}): Step => ({ do: 'create', item, ...more }), late = (n: number, patch: Step = {}): Step => ({ do: 'change', target: `itm_${n}`, patch: { version: 3, title: 'Late lunch', ...patch } }), many = <T,>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
const ok = (steps: Step[], o: Partial<O> = {}, was = all) => yours(plan(steps), was, { ...OK, ...o }), rides = (data: Step, more: Step = {}) => ok([add({ ...ride, data: { ...ride.data, ...data }, ...more })]);

test('what these tests start from is what the contract allows, and is enough', () => {
  Plan.parse(plan([add(milk), add(ride)])); for (const i of all.values()) Item.parse(i); assert.equal(ok([add(milk), add(ride), late(1)]), true);
});
test('only for a checked app, which can’t read Mail, isn’t on a job, and has been told that a yes in the chat will do', () => {
  const p = [add(milk)]; for (const acts of ['chat', 'own'] as const) assert.equal(ok(p, { acts }), true, acts);
  for (const no of [{ mail: true }, { known: false }, { acts: 'ask' }, { waits: true }] as Partial<O>[]) assert.equal(ok(p, no), false, JSON.stringify(no));
  // (and what isn't said, or isn't one of those, is no)
  for (const no of [{ mail: undefined }, { known: undefined }, { acts: undefined }, { waits: undefined }, { acts: 'all' }, { acts: 'constructor' }, { known: 1 }, { waits: 0 }, { mail: null }]) assert.equal(ok(p, no as unknown as Partial<O>), false, JSON.stringify(no)); assert.equal(yours(plan(p), all, undefined as unknown as O), false);
});
test('a session of theirs only while no training plan would make way for it', () => {
  for (const trains of [true, undefined, null, 0] as unknown as boolean[]) { assert.equal(ok([add(ride)], { trains }), false, String(trains)); assert.equal(ok([add(milk), add(ride)], { trains }), false); assert.equal(ok([add(milk), late(1)], { trains }), true, 'nothing else waits for that'); }
});
test('only when everything it would do has been said whole', () => {
  for (const whole of [false, undefined, null, 1] as unknown as boolean[]) for (const acts of ['chat', 'own'] as const) assert.equal(ok([add(milk)], { whole, acts }), false, `${acts} ${String(whole)}`);
});
test('one that asks in the chat may add with that yes, and change nothing that’s there already', () => {
  const chat = { acts: 'chat' } as const, todo = new Map([['itm_1', lunch(1, { type: 'task', title: 'Post', starts: undefined, ends: undefined, data: {} }) as unknown as Item], ['itm_2', lunch(2) as unknown as Item], ['itm_3', lunch(3, { type: 'document', title: 'Plans', starts: undefined, ends: undefined, data: { kind: 'note', body: '<p>One</p>' } }) as unknown as Item]]), of = (n: number, patch: Step): Step => ({ do: 'change', target: `itm_${n}`, patch: { version: 3, ...patch } });
  assert.equal(ok(many(20, (i) => add(i ? milk : ride)), chat), true);
  for (const [what, s] of Object.entries({ 'a tick': of(1, { data: { done: at } }), 'a move': of(2, { starts: '2026-12-29T14:00:00Z' }), 'a rename': of(2, { title: 'Late lunch' }), 'a note’s new words': of(3, { data: { body: '<p>One</p><p>Two</p>' } }) })) { assert.equal(ok([s], { acts: 'own' }, todo), true, what); assert.equal(ok([s], chat, todo), false, what); assert.equal(ok([add(milk), s, add(milk)], { acts: 'own' }, todo), true, what); assert.equal(ok([add(milk), s, add(milk)], chat, todo), false, `${what}, among new things`); }
});
test('twenty new things and no more, of which five may be changes', () => {
  assert.deepEqual([0, 1, 20, 21].map((n) => ok(many(n, () => add(milk)))), [false, true, true, false]);
  assert.deepEqual([1, 5, 6].map((n) => ok(many(n, (i) => late(i)))), [true, true, false]);
  assert.equal(ok([...many(5, (i) => late(i)), ...many(15, () => add(milk))]), true); assert.equal(ok([...many(6, (i) => late(i)), add(milk)]), false); assert.equal(ok([...many(5, (i) => late(i)), ...many(16, () => add(milk))]), false);
  assert.equal(ok([late(1), late(1, { title: 'Later still' })]), false, 'one thing twice'); for (const steps of [undefined, null, 'x', {}]) assert.equal(yours({ ...plan([]), steps } as unknown as Parameters<typeof yours>[0], all, OK), false);
});
test('a change is what could be done at once, and nothing’s ever taken away', () => {
  const was = new Map([['itm_1', lunch(1, { data: { notes: 'Bring cake' } }) as unknown as Item]]);
  for (const [what, s] of Object.entries({ removing: { do: 'remove', target: 'itm_1', args: { version: 3 } }, 'emptying its notes': late(1, { data: { notes: '' } }), 'moving it to a shared space': late(1, { space: 'spc_home' }), 'one that’s moved on': late(1, { version: 2 }), 'one that isn’t known': late(7), drafting: { do: 'draft', draft: { to: ['tom@post.example'], text: 'Hello', via: 'mail' } }, voting: { do: 'rsvp', target: 'itm_1', args: { option: 'a', yes: true } }, 'moving a session': { do: 'move-session', target: 'itm_1', args: { starts: at, version: 3 } }, settling: { do: 'settle', target: 'itm_1', args: { option: 'a' } }, 'something new': { do: 'share', target: 'itm_1' }, 'nothing said': {} })) {
    assert.equal(ok([s], {}, was), false, what); assert.equal(ok([add(milk), s], {}, was), false, `${what}, among others`);
  }
  assert.equal(ok([late(1)], {}, was), true); assert.equal(ok([null as unknown as Step]), false);
  for (const no of [{ space: 'spc_home' }, { owner: 'acc_maya', space: 'spc_home' }, { readonly: true }, { source: 'google' }, { data: { people: ['acc_tom'] } }, { sealed: true }]) assert.equal(ok([late(1)], {}, new Map([['itm_1', lunch(1, no) as unknown as Item]])), false, JSON.stringify(no));
});
test('a new thing is what could be added at once, or a session of their own that’s planned', () => {
  for (const no of [{ space: 'spc_home' }, { space: undefined }, { links: ['itm_9'] }, { sealed: true }, { type: 'person', data: {} }, { type: 'money', data: {} }, { type: 'trip', data: {} }, { source: 'google' }]) assert.equal(ok([add({ ...milk, ...no })]), false, JSON.stringify(no));
  for (const yes of [{}, { minutes: undefined, sport: 'run' }, { distance: 40000, climb: 300, effort: 'Endurance', notes: 'The long way', indoor: false }, { done: false }]) assert.equal(ok([add({ ...ride, data: JSON.parse(JSON.stringify({ ...ride.data, ...yes })) as Step })]), true, JSON.stringify(yes));
  assert.equal(rides({}, { starts: undefined, ends: undefined, allDay: '2026-12-29' }), true); assert.equal(mine(plan([add(ride)]), all, { mail: false }), false, 'which still isn’t done with nobody asked');
  // (what was measured, or is somewhere else, was never planned here)
  for (const no of [{ planned: false }, { planned: undefined }, { planned: 'true' }, { done: true }, { sport: 'chess' }, { sport: undefined }, { minutes: -1 }, { minutes: null }, { load: 80 }, { power: 210 }, { heart: 150 }, { route: 'itm_9' }, { outside: 'https://rides.example/1' }, { people: ['acc_tom'] }, { notes: 7 }]) assert.equal(rides(no), false, JSON.stringify(no));
  for (const no of [{ space: 'spc_home' }, { space: undefined }, { links: ['itm_9'] }, { sealed: true }, { source: 'garmin' }, { ref: 'x1' }, { starts: '9999-12-31T10:00:00Z' }, { starts: null }, { title: 7 }, { data: null }, { data: undefined }, { data: [] }]) assert.equal(rides({}, no), false, JSON.stringify(no));
  assert.equal(ok([add(ride, { args: { ref: 'x' } })]), false); assert.equal(ok([add(ride, { target: 'itm_1' })]), false); assert.equal(ok([{ do: 'change', target: 'itm_1', patch: { version: 3, data: { done: true } } }], {}, new Map([['itm_1', lunch(1, { type: 'activity', data: ride.data }) as unknown as Item]])), false, 'only new ones');
});
