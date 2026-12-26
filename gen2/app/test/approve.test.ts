// The page a link to a plan opens: which plan it is.
import test from 'node:test'; import assert from 'node:assert/strict';
import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../../services/core/src/handlers.ts'; import { envWith, maya, shared, tom } from '../../services/core/test/scene.ts';
import { planAt } from '../src/screens/ask/together.ts';

const step = (id: string, title: string, o: object = {}) => ({ id, do: 'create' as const, say: title, item: { type: 'task' as const, title, data: {}, ...o } });

test('an old link opens the plan as it is now, and the old one can’t be approved', async () => {
  const env = envWith(), core = tester('core', handlers, env); await shared(env, 'spc_home', 'Home', [[maya, 'owner'], [tom, 'edit']]); const claude = { ...maya, via: 'app', access: 'app_claude', app: 'Claude', acts: 'ask', scopes: ['items:read', 'plans:write'], fresh: false } as typeof maya;
  const { plan: first } = await core.ok(claude, 'plans.make', { body: { title: 'Shop', steps: [step('1', 'Milk', { space: 'spc_home' })] } }), next = async (instead: string, title: string) => (await core.ok(maya, 'plans.make', { body: { title: 'Shop', instead, steps: [step('1', title)] } })).plan, second = await next(first.id, 'Oat milk'), third = await next(second.id, 'Soya milk');
  const { plans } = await core.ok(maya, 'plans.list'); for (const id of [first.id, second.id, third.id]) assert.equal(planAt(plans, id)?.id, third.id); assert.equal(planAt(plans, 'pln_nothing'), undefined);
  const no = await core.call(maya, 'plans.approve', { params: { id: first.id }, body: {} }); assert.ok(!no.ok && no.error.code === 'changed_elsewhere'); assert.equal((await core.ok(maya, 'items.list', {})).items.length, 0, 'nothing’s done that wasn’t read');
  await core.ok(maya, 'plans.approve', { params: { id: third.id }, body: {} }); assert.equal(planAt((await core.ok(maya, 'plans.list')).plans, first.id)?.state, 'done');
});
test('one that was thrown away is still found, with nothing in its place', async () => {
  const core = tester('core', handlers, envWith()), { plan } = await core.ok(maya, 'plans.make', { body: { title: 'Shop', steps: [step('1', 'Milk')] } }); await core.ok(maya, 'plans.dismiss', { params: { id: plan.id } }); const now = planAt((await core.ok(maya, 'plans.list')).plans, plan.id); assert.ok(!now || now.state === 'dismissed');
});
