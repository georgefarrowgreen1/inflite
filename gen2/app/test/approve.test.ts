// The page a link to a plan opens: which plan it is, what else the same app has waiting, one yes for several, and what's offered after three.
import test from 'node:test'; import assert from 'node:assert/strict';
import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../../services/core/src/handlers.ts'; import { envWith, maya, shared, tom } from '../../services/core/test/scene.ts';
import type { AnswerOf } from '@inflite/contract';
import { approveAll, earlier, mayChat, mayOffer, planAt, receipts, standing } from '../src/screens/ask/together.ts';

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

/** Two assistants of Maya's, and the page's own way of saying yes, on core as it is. */
async function waiting() {
  const core = tester('core', handlers, envWith()), app = (access: string, name: string) => ({ ...maya, via: 'app', access, app: name, acts: 'ask', scopes: ['items:read', 'plans:write'], fresh: false }) as typeof maya, claude = app('app_claude', 'Claude'), other = app('app_other', 'Other');
  const put = async (titles: string[], who = claude) => (await core.ok(who, 'plans.make', { body: { title: titles[0]!, steps: titles.map((t, i) => step(String(i), t)) } })).plan.id, list = async () => (await core.ok(maya, 'plans.list')).plans;
  return { core, claude, other, put, list, one: (id: string, steps?: string[], mark?: string) => { assert.ok(mark, 'each yes says what was on the page'); return core.ok(maya, 'plans.approve', { params: { id }, body: { steps, mark } }); }, state: async (id: string) => (await list()).find((p) => p.id === id)?.state, titles: async () => (await core.ok(maya, 'items.list', {})).items.map((i) => i.title).sort() };
}
test('what the same assistant has waiting is there too, and nobody else’s is', async () => {
  const { core, other, put, list } = await waiting(), a = await put(['Milk']), b = await put(['Tea']), done = await put(['Eggs']); await put(['Theirs'], other); const { plan: hers } = await core.ok(maya, 'plans.make', { body: { title: 'Mine', steps: [step('1', 'Mine')] } }); await core.ok(maya, 'plans.approve', { params: { id: done } }); const last = await put(['Bread']), plans = await list(), at = (id: string) => planAt(plans, id)!;
  assert.deepEqual(earlier(plans, at(last)).map((p) => p.id), [b, a]); assert.deepEqual(earlier(plans, at(a)).map((p) => p.id), [last, b]); assert.deepEqual(earlier(plans, at(hers.id)), [], 'one of her own has none');
});
test('three plans of one step, two of them ticked: the third goes on waiting', async () => {
  const { put, list, one, state, titles } = await waiting(), a = await put(['Milk']), b = await put(['Tea']), c = await put(['Bread']), plans = await list(), of = [c, a, b].map((id) => planAt(plans, id)!), ticked = new Set([`${c}/0`, `${a}/0`]);
  const came = await approveAll(of, (p, s) => ticked.has(`${p.id}/${s}`), one); assert.deepEqual(came.map((x) => [x.id, x.wrong]), [[c, []], [a, []]]); assert.deepEqual(await titles(), ['Bread', 'Milk']); assert.equal(await state(b), 'proposed');
});
test('eleven with one yes: the link’s own is still there, with every one of the rest', async () => {
  const { put, list, one } = await waiting(), ids: string[] = []; for (let i = 0; i < 11; i++) ids.push(await put([`T${i}`])); const plans = await list(), link = planAt(plans, ids[10]!)!, came = await approveAll([link, ...earlier(plans, link)], () => true, one); assert.equal(came.filter((x) => x.plan?.state === 'done').length, 11);
  const now = await list(); assert.equal(planAt(now, link.id), undefined, 'the list has the last ten'); assert.equal(standing(now, came, link.id)?.state, 'done'); assert.deepEqual(receipts(now, came, link.id).map((p) => p.id), came.slice(1).map((x) => x.id)); assert.equal(receipts(now, came, link.id).length, 10);
  // (what the list has since is how it is: put back, or put back by then on another device)
  const back = now.map((p) => p.id === came[1]!.id ? { ...p, state: 'undone' as const } : p); if (now.some((p) => p.id === came[1]!.id)) assert.equal(receipts(back, came, link.id)[0]!.state, 'undone'); assert.equal(standing(now, [], 'pln_nothing'), undefined);
});
test('the link’s plan swapped just before the yes: what else was done is still shown', async () => {
  const { core, claude, put, list, one } = await waiting(), a = await put(['Milk']), b = await put(['Tea']), plans = await list(), of = [b, a].map((id) => planAt(plans, id)!), { plan: next } = await core.ok(claude, 'plans.make', { body: { title: 'x', instead: b, steps: [step('0', 'Green tea')] } }), came = await approveAll(of, () => true, one), now = await list(); assert.deepEqual([standing(now, came, b)?.id, standing(now, came, b)?.state], [next.id, 'proposed']); assert.deepEqual(receipts(now, came, next.id).map((p) => p.id), [a]); assert.equal(came[0]!.wrong.length, 1);
});
test('two of a plan’s three steps ticked: those two are done, and the third is over', async () => {
  const { put, list, one, state, titles } = await waiting(), a = await put(['Milk', 'Tea', 'Bread']), [came] = await approveAll([planAt(await list(), a)!], (_, s) => s !== '1', one); assert.deepEqual(came!.wrong, []); assert.deepEqual(await titles(), ['Bread', 'Milk']); assert.equal(await state(a), 'part-done'); assert.equal((await list()).filter((p) => p.state === 'proposed').length, 0);
});
test('one after another; what can’t be done says why, and the rest still is', async () => {
  const { core, claude, put, list, one, titles } = await waiting(), { item } = await core.ok(maya, 'items.make', { body: { type: 'task', title: 'Post', data: {} } }), { plan: stale } = await core.ok(claude, 'plans.make', { body: { title: 'x', steps: [{ id: '0', do: 'change', say: 'x', target: item.id, patch: { version: 1, title: 'Letters' } }] } }), over = await put(['Eggs']), last = await put(['Milk']); await core.ok(maya, 'items.change', { params: { id: item.id }, body: { version: 1, title: 'Parcels' } });
  const plans = await list(), of = [stale.id, over, last].map((id) => planAt(plans, id)!); await core.ok(maya, 'plans.dismiss', { params: { id: over } }); let at = 0; const came = await approveAll(of, () => true, async (id, steps, mark) => { assert.equal(at++, of.findIndex((p) => p.id === id), 'in turn'); await new Promise((ok) => { setTimeout(ok, 5); }); assert.equal(steps, undefined, 'all of it is all of it'); return one(id, steps, mark); });
  assert.deepEqual(came.map((x) => x.wrong.length), [1, 1, 0]); assert.match(came[0]!.wrong[0]!, /“Post”.*It’s been changed since this was suggested\./); assert.match(came[1]!.wrong[0]!, /“Eggs”.*That plan was dismissed\./); assert.deepEqual(await titles(), ['Milk', 'Parcels']);
});
test('after the third yes to its own things, and only then, it’s asked whether it may do them at once', async () => {
  const { put, list, one } = await waiting(), way = (o: object = {}) => ({ id: 'app_claude', kind: 'app', name: 'Claude', created: '2027-01-04T09:00:00Z', here: false, scopes: ['items:read'], reach: { scopes: ['items:read'], spaces: 'all', acts: 'ask', until: null, ...o } }) as unknown as AnswerOf<'access.list'>['access'][number], asked: boolean[] = [];
  for (const t of ['A', 'B', 'C', 'D']) { const id = await put([t]), came = await approveAll([planAt(await list(), id)!], () => true, one); asked.push(mayOffer(came, 'app_claude', [way()])); } assert.deepEqual(asked, [false, false, true, false]);
  const third = [{ id: 'pln_1', from: 'app_claude', yeses: 3, wrong: [] }]; assert.equal(mayOffer([{ ...third[0]!, yeses: 2 }, { ...third[0]!, yeses: 3 }, { ...third[0]!, yeses: 4 }], 'app_claude', [way()]), true, 'gone past in one go');
  for (const o of [{ acts: 'own' }, { acts: 'chat' }, { scopes: ['items:read', 'mail:read'] }, { more: { scopes: ['mail:read'], spaces: [], until: '2027-01-04T10:00:00Z' } }]) assert.equal(mayOffer(third, 'app_claude', [way(o)]), false, JSON.stringify(o)); assert.equal(mayOffer(third, 'app_claude', []), false, 'it’s been ended'); assert.equal(mayOffer(third, 'app_other', [{ ...way(), id: 'app_other' }]), false);
});
test('the first that could have been said yes to in the chat offers that, for one that’s known, asks first and can’t read Mail', async () => {
  const way = (o: object = {}, more: object = {}) => ({ id: 'app_claude', kind: 'app', name: 'Claude', known: true, reach: { scopes: ['items:read'], spaces: 'all', acts: 'ask', until: null, ...o }, ...more }) as unknown as AnswerOf<'access.list'>['access'][number], first = [{ id: 'pln_1', from: 'app_claude', yeses: 1, chat: true as const, wrong: [] }];
  assert.equal(mayChat(first, 'app_claude', [way()]), true); assert.equal(mayChat([{ ...first[0]!, chat: undefined }], 'app_claude', [way()]), false); for (const x of [way({ acts: 'own' }), way({ acts: 'chat' }), way({ scopes: ['mail:read'] }), way({ more: { scopes: ['mail:read'], spaces: [], until: '2027-01-04T10:00:00Z' } }), way({}, { known: false }), way({}, { id: 'app_other' })]) assert.equal(mayChat(first, 'app_claude', [x]), false, JSON.stringify(x));
  const { put, list, core } = await waiting(), id = await put(['Milk']); const [came] = await approveAll([planAt(await list(), id)!], () => true, async (x) => ({ ...await core.ok(maya, 'plans.approve', { params: { id: x } }), chat: true })); assert.equal(came!.chat, true);
});
