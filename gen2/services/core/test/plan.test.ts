// What someone chooses for looking ahead.
import test from 'node:test'; import assert from 'node:assert/strict';
import { tester, testActor } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts';
import { planOf } from '../src/views/plan.ts';
import { ada, envWith, tom } from './scene.ts';

const NONE = { goal: null, adding: 0, reinvest: true, growth: null, evening: false };
test('nothing said is no goal, and asking to change nothing writes nothing', async () => {
  const env = envWith(), core = tester('core', handlers, env); assert.deepEqual(await planOf(env.DB, 'acc_ada'), NONE);
  const r = await core.call(ada, 'money.plan', { body: {} }); assert.ok(r.ok); assert.deepEqual([r.body, r.touched], [NONE, []]); assert.equal(await env.DB.prepare('SELECT count(*) AS n FROM money_plans').first('n'), 0);
});
test('only what’s said changes, and nothing said isn’t the same as none', async () => {
  const env = envWith(), core = tester('core', handlers, env), put = (body: object, who = ada) => core.ok(who, 'money.plan', { body });
  assert.deepEqual(await put({ goal: 10000 }), { ...NONE, goal: 10000 }); assert.deepEqual(await put({ adding: 5000, growth: 3.1 }), { ...NONE, goal: 10000, adding: 5000, growth: 3.1 });
  assert.deepEqual(await put({ reinvest: false, evening: true }), { goal: 10000, adding: 5000, reinvest: false, growth: 3.1, evening: true }); assert.deepEqual(await put({ goal: null, growth: null }), { goal: null, adding: 5000, reinvest: false, growth: null, evening: true });
  assert.deepEqual(await put({ adding: 0, reinvest: true, evening: false, growth: 0 }), { ...NONE, growth: 0 }, 'nought and off are things said'); assert.deepEqual(await planOf(env.DB, 'acc_ada'), { ...NONE, growth: 0 });
  assert.deepEqual(await put({ goal: 200 }, tom), { ...NONE, goal: 200 }); assert.equal((await planOf(env.DB, 'acc_ada')).goal, null, 'one person’s own');
});
test('the first thing said may be anything', async () => { for (const [body, want] of [[{ evening: true }, { evening: true }], [{ reinvest: false }, { reinvest: false }], [{ growth: -5 }, { growth: -5 }], [{ goal: null }, {}]] as const) assert.deepEqual(await tester('core', handlers, envWith()).ok(ada, 'money.plan', { body }), { ...NONE, ...body, ...want }); });
test('two devices that each change something keep both, and the rest of theirs are told', async () => {
  const env = envWith(), core = tester('core', handlers, env); const [a] = await Promise.all([core.call(ada, 'money.plan', { body: { goal: 10000 } }), core.call(ada, 'money.plan', { body: { adding: 2500 } })]);
  const p = await planOf(env.DB, 'acc_ada'); assert.deepEqual([p.goal, p.adding], [10000, 2500]); assert.ok(a!.ok); assert.deepEqual(a!.touched, [{ space: 'acc_ada', kind: 'items', seq: undefined }], 'live hears of it, and works out again when to tell them');
});
test('what can’t be is refused, and a key that may only read can’t choose', async () => {
  const env = envWith(), core = tester('core', handlers, env); for (const body of [{ goal: -1 }, { goal: 1.5 }, { growth: 10.1 }, { growth: -6 }, { adding: null }, { evening: 1 }]) await assert.rejects(core.call(ada, 'money.plan', { body }));
  const r = await core.call(testActor({ account: 'acc_ada', via: 'token', access: 'tok_1', scopes: ['money:read'], fresh: false }), 'money.plan', { body: { goal: 1 } }); assert.ok(!r.ok && r.error.code === 'not_allowed'); assert.deepEqual(await planOf(env.DB, 'acc_ada'), NONE);
});
