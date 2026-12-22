// What Ask proposes, approved in the real core: that two things asked of one list, or of one repeat, are both done, and that
// leaving one of them out leaves out that one and nothing else.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Item } from '@inflite/contract'; import { patched } from '@inflite/client'; import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../../services/core/src/handlers.ts'; import { ada, add, envWith } from '../../services/core/test/scene.ts';
import { caughtUp, followed, leaveOut, patchOf } from '../src/screens/ask/leave-out.ts'; import { propose } from '../src/screens/ask/planner.ts'; import { understand, type Intent } from '../src/screens/ask/read.ts'; import type { Step } from '../src/screens/ask/records.ts'; import { clock, records } from './ask-world.ts';

const check = (id: string, text: string) => ({ id, text, done: false }), shopping = { type: 'document', title: 'Shopping', data: { kind: 'list', checks: [check('a', 'Milk'), check('b', 'Eggs'), check('c', 'Tea')] } }, yoga = { type: 'event', title: 'Yoga', starts: '2026-12-14T18:00:00Z', ends: '2026-12-14T19:00:00Z', data: { repeat: { every: 'week' }, zone: 'Europe/London' } }, dinner = { type: 'event', title: 'Dinner', starts: '2026-12-23T19:00:00Z', ends: '2026-12-23T21:00:00Z', data: {} };
/** What's asked of one thing, and how it is afterwards: `off` are the parts switched off, by where they come in the plan. */
async function asked(q: string, seed: object, off: number[] = []) {
  let n = 0; const core = tester('core', handlers, envWith()), it = await add(core.env as never, ada, seed as never) as Item, i = understand(q, clock) as Extract<Intent, { kind: 'plan' }>; assert.equal(i.kind, 'plan', q); const p = await propose(i, records({ things: [it], account: ada.account }), { typed: q, facts: [], id: () => `itm_new${String(++n).padStart(16, '0')}` }); assert.ok('plan' in p, q);
  const all = p.plan.steps, out = off.map((x) => all[x]!.id), left = await leaveOut(all, out, async () => it); assert.ok(left); const { plan } = await core.ok(ada, 'plans.make', { body: { title: 'x', asked: q, steps: left.steps } }), { plan: done } = await core.ok(ada, 'plans.approve', { params: { id: plan.id } }), now = (await core.ok(ada, 'items.list', {})).items.find((x) => x.id === it.id);
  // (and the same with no connection, where each is done on what the one before it left)
  const here = left.steps.reduce<Item | undefined>((x, s) => s.target !== it.id || !x ? x : s.do === 'remove' ? undefined : patched(x, patchOf(s) ?? {}), it); if (now && here) assert.deepEqual([here.title, here.data], [now.title, now.data], q);
  return { ok: plan.steps.length && done.results.every((r) => r.ok), n: all.length, now, gone: left.gone.length };
}
const list = (i: Item | undefined) => i?.type === 'document' ? i.data.checks!.map((c) => `${c.text}${c.done ? ' done' : ''}`).join(', ') : '', off = (i: Item | undefined) => i?.type === 'event' ? i.data.except?.map((x) => x.slice(0, 10)) : [];

test('two things asked of one thing are both done', async () => {
  for (const [q, want] of [['add bread to the shopping list and add butter to the shopping list', 'Milk, Eggs, Tea, Bread, Butter'], ['tick off milk and tick off eggs', 'Milk done, Eggs done, Tea'], ['add bread to the shopping list and tick off milk', 'Milk done, Eggs, Tea, Bread']] as const) { const r = await asked(q, shopping); assert.deepEqual([r.ok, r.n, list(r.now)], [true, 2, want], q); }
  const y = await asked('cancel yoga on 28 December and cancel yoga on 4 January', yoga); assert.deepEqual([y.ok, off(y.now)], [true, ['2026-12-28', '2027-01-04']]); const d = await asked('rename dinner to Dinner with Uma and move dinner to 8pm', dinner); assert.deepEqual([d.ok, d.now?.title, d.now?.starts], [true, 'Dinner with Uma', '2026-12-23T20:00:00.000Z']);
  const gone = await asked('rename dinner to Supper and cancel supper', dinner); assert.deepEqual([gone.ok, gone.now], [true, undefined]);
});
test('a part that’s left out leaves the rest as it was asked for', async () => {
  const q = 'add bread to the shopping list and add butter to the shopping list'; assert.equal(list((await asked(q, shopping, [0])).now), 'Milk, Eggs, Tea, Butter'); assert.equal(list((await asked(q, shopping, [1])).now), 'Milk, Eggs, Tea, Bread'); assert.equal(list((await asked('tick off milk and tick off eggs', shopping, [0])).now), 'Milk, Eggs done, Tea');
  assert.deepEqual(off((await asked('cancel yoga on 28 December and cancel yoga on 4 January', yoga, [0])).now), ['2027-01-04']); const d = await asked('rename dinner to Dinner with Uma and move dinner to 8pm', dinner, [0]); assert.deepEqual([d.ok, d.now?.title, d.now?.starts], [true, 'Dinner', '2026-12-23T20:00:00.000Z']);
});
test('one that only says something about a part that’s left out goes with it, and nothing’s written again for a thing that has changed since', async () => {
  const it = { ...dinner, id: 'itm_1', space: 'me', owner: 'acc_ada', source: 'inflite', sealed: false, links: [], version: 4, created: '', updated: '' } as unknown as Item, change = (id: string, version: number, patch: object): Step => ({ id, do: 'change', say: id, target: 'itm_1', patch: { version, ...patch } }) as Step, now = async () => it;
  const twice = [change('a', 4, { title: 'One' }), change('b', 5, { title: 'Two' }), change('c', 6, { data: { location: 'The Oak' } })], r = await leaveOut(twice, ['a'], now); assert.deepEqual([r!.steps, r!.gone.map((s) => s.id)], [[change('c', 4, { data: { location: 'The Oak' } })], ['b']]);
  assert.equal(await leaveOut(twice, ['a'], async () => ({ ...it, version: 5 }) as Item), null); assert.deepEqual((await leaveOut(twice, ['c'], () => assert.fail('nothing follows on from it')))!.steps, twice.slice(0, 2)); assert.deepEqual(followed(twice, ['b']).map((s) => s.id), ['b']);
  const make = [{ id: 'a', do: 'create', say: 'a', item: { id: 'itm_1', type: 'event', title: 'New', data: {} } } as unknown as Step, change('b', 1, { title: 'Two' })]; assert.deepEqual(await leaveOut(make, ['a'], now), { steps: [], gone: [make[1]] });
});
test('two moves of one thing are both kept, whichever comes first, and what’s said is how it is by then', async () => {
  for (const q of ['move dinner to 8pm and move dinner to Friday', 'move dinner to Friday and move dinner to 8pm']) { const r = await asked(q, dinner); assert.deepEqual([r.ok, r.now?.starts], [true, '2026-12-25T20:00:00.000Z'], q); }
  const i = understand('move dinner to 8pm and cancel dinner', clock) as Extract<Intent, { kind: 'plan' }>, it = { ...dinner, id: 'itm_1', space: 'me', owner: ada.account, source: 'inflite', sealed: false, links: [], version: 1, created: '', updated: '' } as unknown as Item, p = await propose(i, records({ things: [it] }), { typed: '', facts: [], id: () => 'itm_2' }); assert.ok('plan' in p); assert.equal(p.plan.steps[1]!.say, 'Remove Dinner at 20:00.');
});
test('something a plan adds is still added without a change to it that’s left out, and has the others', async () => {
  const core = tester('core', handlers, envWith()), id = 'itm_aaaaaaaaaaaaaaaaaaaa', change = (id2: string, version: number, patch: object) => ({ id: id2, do: 'change', say: id2, target: id, patch: { version, ...patch } }), steps = [{ id: 'a', do: 'create', say: 'a', item: { id, type: 'event', title: 'Party', allDay: '2027-01-09', data: {} } }, change('b', 1, { title: 'Big party' }), change('c', 2, { data: { location: 'The Oak' } })] as unknown as Step[];
  const r = await leaveOut(steps, ['b'], () => assert.fail('it isn’t here yet')); assert.deepEqual([r!.steps.map((s) => s.id), r!.gone], [['a', 'c'], []]); const { plan } = await core.ok(ada, 'plans.make', { body: { title: 'x', steps: r!.steps } }), done = await core.ok(ada, 'plans.approve', { params: { id: plan.id } }); assert.ok(done.plan.results.every((x) => x.ok));
  const { item } = await core.ok(ada, 'items.get', { params: { id } }); assert.deepEqual([item.title, item.data], ['Party', { location: 'The Oak' }]);
});

const lines = (i: Item) => i.type === 'document' ? i.data.checks!.map((c) => `${c.text}${c.done ? ' ticked' : ''}`).join(', ') : '';
/** A plan made with no connection, and approved once `meanwhile` has happened to the thing it's about. */
async function later(q: string, seed: object, meanwhile: (i: Item) => Item | undefined): Promise<Item | null> {
  const it = { space: 'me', owner: ada.account, source: 'inflite', sealed: false, links: [], version: 1, created: '', updated: '', ...seed, id: 'itm_1' } as unknown as Item, p = await propose(understand(q, clock) as Extract<Intent, { kind: 'plan' }>, records({ things: [it], account: ada.account }), { typed: q, facts: [], id: () => 'itm_2' }); assert.ok('plan' in p, q);
  const now = meanwhile(it), steps = caughtUp(p.plan.steps, [it], () => now); return steps && now ? steps.reduce((x, s) => patched(x, patchOf(s) ?? {}), now) : null;
}
test('a plan that waited for a connection keeps what’s been done to the list since', async () => {
  const more = (i: Item) => ({ ...i, version: 3, data: { ...i.data, checks: [{ ...check('a', 'Milk'), done: true }, check('c', 'Tea'), check('n', 'Nappies')] } }) as Item, got = await later('add bread to the shopping list and tick off tea', shopping, more); assert.equal(lines(got!), 'Milk ticked, Tea ticked, Nappies, Bread');
  assert.equal((await later('rename dinner to Supper', dinner, (i) => ({ ...i, starts: '2026-12-24T19:00:00Z', ends: '2026-12-24T21:00:00Z' }) as Item))!.starts, '2026-12-24T19:00:00Z', 'another part of it is left as it is');
});
test('one that would undo what someone has changed since has to be asked for again', async () => {
  const moved = (i: Item) => ({ ...i, starts: '2026-12-24T19:00:00Z', ends: '2026-12-24T21:00:00Z' }) as Item; for (const q of ['move dinner to 8pm', 'cancel dinner']) assert.equal(await later(q, dinner, moved), null, q); assert.equal(await later('rename dinner to Supper', dinner, () => undefined), null, 'it has gone');
  const rent = { type: 'money', title: 'Rent', data: { kind: 'bill', amount: -60000, currency: 'GBP', due: '2026-12-20', split: ['acc_ada', 'acc_tom'] } }; assert.equal(await later('I’ve paid the rent', rent, (i) => ({ ...i, data: { ...i.data, paid: '2026-12-21T09:00:00Z', owed: [{ who: 'acc_ada', to: 'acc_tom', amount: 30000, on: '2026-12-21' }] } }) as Item), null, 'it’s been paid by someone else');
});
test('a bill said to be paid is marked as it is in Day: what the others owe is put down, and one that comes round moves on', async () => {
  const bill = { type: 'money', title: 'Chimney sweep', data: { kind: 'bill', amount: -6001, currency: 'GBP', due: '2026-12-20', split: ['acc_maya', 'acc_tom'] } }, say = async (data: object) => { const it = { ...bill, id: 'itm_1', space: 'spc_home', owner: 'acc_maya', source: 'inflite', sealed: false, links: [], version: 1, created: '', updated: '', data: { ...bill.data, ...data } } as unknown as Item, p = await propose(understand('I’ve paid the chimney sweep', clock) as Extract<Intent, { kind: 'plan' }>, records({ things: [it] }), { typed: '', facts: [], id: () => '' }); assert.ok('plan' in p); return p.plan.steps[0]!; };
  const once = await say({}); assert.equal(once.say, 'Chimney sweep, £60.01, marked as paid today. Tom owes you £30 for it.'); assert.deepEqual(once.patch!.data, { paid: new Date(clock.now).toISOString(), owed: [{ who: 'acc_tom', to: 'acc_maya', amount: 3000, on: '2026-12-21' }] });
  const again = await say({ repeat: { every: 'month' }, split: undefined }); assert.equal(again.say, 'Chimney sweep, £60.01, marked as paid today. It’s next due on 20 January.'); assert.equal((again.patch!.data as { due: string }).due, '2027-01-20');
});
