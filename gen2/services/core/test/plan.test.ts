// What someone chooses for looking ahead.
import test from 'node:test'; import assert from 'node:assert/strict';
import { tester, testActor } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts';
import { planOf } from '../src/views/plan.ts';
import { ada, envWith, maya, tom } from './scene.ts';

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
test('a notice may say how much only once they’ve said so, whatever else they choose, and not once they’ve said no', async () => {
  const env = envWith(), core = tester('core', handlers, env), put = (body: object, who = ada) => core.ok(who, 'money.plan', { body });
  assert.equal((await put({ evening: true })).amounts, undefined, 'being told each evening isn’t a yes'); assert.deepEqual(await put({ amounts: true }), { ...NONE, evening: true, amounts: true }); assert.equal((await put({ goal: 100, evening: false })).amounts, true); assert.equal((await put({ goal: 5 }, tom)).amounts, undefined, 'one person’s own');
  assert.deepEqual(await put({ amounts: false }), { ...NONE, goal: 100 }); assert.equal((await planOf(env.DB, 'acc_ada')).amounts, undefined); assert.deepEqual(await put({ amounts: true }, maya), { ...NONE, amounts: true }, 'said first'); await assert.rejects(put({ amounts: null }));
  // (a row the version before this one wrote)
  await env.DB.prepare("INSERT INTO money_plans (account, goal, adding, reinvest, growth, evening, updated) VALUES ('acc_old', NULL, 0, 1, NULL, 1, 1)").run(); assert.deepEqual(await planOf(env.DB, 'acc_old'), { ...NONE, evening: true });
});
test('only the person turns amounts on, in InFlite: an app they’ve let in can’t, and can turn them off', async () => {
  const env = envWith(), core = tester('core', handlers, env), put = (via: 'token' | 'app' | 'ask' | 'rule' | 'system' | 'session', body: object) => core.call({ ...ada, via }, 'money.plan', { body });
  for (const via of ['token', 'app', 'ask', 'rule', 'system'] as const) { const r = await put(via, { amounts: true, goal: 7 }); assert.equal(!r.ok && r.error.code, 'not_allowed', via); assert.equal(!r.ok && r.error.message, 'Only you can turn on amounts in notifications, in InFlite’s Settings.'); } assert.deepEqual(await planOf(env.DB, 'acc_ada'), NONE, 'and nothing else it asked for is done');
  assert.equal((await put('system', { evening: true })).ok, true); assert.equal((await put('session', { amounts: true })).ok, true); assert.equal((await put('app', { amounts: false })).ok, true); assert.equal((await planOf(env.DB, 'acc_ada')).amounts, undefined);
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
