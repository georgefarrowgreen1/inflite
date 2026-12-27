// Whose things are whose, where two parts meet: a key that may change things but not see money, what stops a folder or a rule, and what a plan says of itself where others read it.
import test, { mock } from 'node:test'; import assert from 'node:assert/strict'; import type { NewItem } from '@inflite/contract'; import { background } from '@inflite/server'; import { testActor, tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { ada, add, at, envWith, gen1, home, maya, meteo, online, shared } from './scene.ts';

const stage = async (role: 'edit' | 'view' = 'edit') => { const env = envWith(), core = tester('core', handlers, env); await shared(env, 'spc_home', 'Home', [[maya, 'owner'], [ada, role]]); return { env, core, make: async (who: typeof ada, i: unknown) => (await core.ok(who, 'items.make', { body: i as NewItem })).item }; };
const refused = async (p: Promise<{ ok: boolean }>) => { const r = await p as { ok: boolean; error?: { code: string } }; return r.ok ? 'ok' : r.error!.code; };

test('a key that may change things, but not see money, is told nothing of what someone has planned for it', async () => {
  const { core } = await stage(), key = (...scopes: string[]) => testActor({ ...ada, via: 'token', access: 'tok_1', scopes: scopes as never, fresh: false }); await core.ok(ada, 'money.plan', { body: { goal: 1_000_000, adding: 25_000 } });
  assert.equal(await refused(core.call(key('items:write'), 'money.plan', { body: {} })), 'not_allowed'); assert.equal(await refused(core.call(key('items:write'), 'money.plan', { body: { adding: 1 } })), 'not_allowed');
  assert.equal((await core.ok(key('items:write', 'money:read'), 'money.plan', { body: {} })).goal, 1_000_000); assert.equal((await core.ok(ada, 'money.plan', { body: {} })).adding, 25_000);
});
test('a shared folder with nothing left in it for anyone there can be removed, whatever somebody keeps by themselves', async () => {
  const { core, make } = await stage(), folder = await make(maya, { type: 'document', title: 'Papers', space: 'spc_home', data: { kind: 'folder' } }), own = await make(ada, { type: 'document', title: 'Mine', data: { kind: 'note', body: '<p>x</p>', folder: folder.id } }), theirs = await make(ada, { type: 'document', title: 'Ours', space: 'spc_home', data: { kind: 'note', body: '<p>x</p>', folder: folder.id } });
  const go = () => core.call(maya, 'items.remove', { params: { id: folder.id }, query: { version: 1 } }); assert.equal(await refused(go()), 'cannot', 'something of its own space is in it still');
  await core.ok(maya, 'items.change', { params: { id: theirs.id }, body: { version: 1, data: { folder: null } } as never }); assert.equal(await refused(go()), 'ok'); assert.equal((await core.ok(ada, 'items.get', { params: { id: own.id } })).item.title, 'Mine');
});
test('a ride in a space they may only look at now isn’t moved, and doesn’t stop their own being', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-21T07:00:00Z') }); try { await online((u) => u.pathname.includes('forecast') ? meteo('Europe/London', '2026-12-20', 5, { wet: [38, 39] }) : undefined, async () => {
    const { env, core, make } = await stage(), me = { ...ada, home }, ride = (title: string, time: string, space = 'me') => make(me, { type: 'activity', title, space, starts: at('2026-12-21', time), data: { sport: 'ride', planned: true, minutes: 60 } });
    // (the shared one is made first and starts first, so it's met first however they're looked through)
    const ours = await ride('Club ride', '14:00', 'spc_home'), own = await ride('My ride', '15:00'); await env.DB.prepare("UPDATE items SET n = -1 WHERE id = ?1").bind(ours.id).run().catch(() => {}); await env.DB.prepare("UPDATE members SET role = 'view' WHERE account = ?1").bind(ada.account).run();
    const r = await core.call(background(me, 'rule'), 'rules.run'); assert.ok(r.ok); assert.equal((r.body as { did: number }).did, 1);
    const is = new Map((await core.ok(me, 'items.list', { query: { limit: 100 } })).items.map((i) => [i.id, i.starts])); assert.equal(is.get(ours.id), at('2026-12-21', '14:00')); assert.notEqual(is.get(own.id), at('2026-12-21', '15:00'));
  }); } finally { mock.timers.reset(); }
});
test('a to-do for a day that comes round is told of at the same time each time, whatever the clocks do', async () => {
  for (const [now, due, alert, next, then] of [['2027-03-22T10:00:00Z', '2027-03-22', '2027-03-22T09:00:00.000Z', '2027-03-29', '2027-03-29T08:00:00.000Z'], ['2026-10-19T10:00:00Z', '2026-10-19', '2026-10-19T07:30:00.000Z', '2026-10-26', '2026-10-26T08:30:00.000Z'], ['2026-12-01T10:00:00Z', '2026-12-01', '2026-11-30T09:00:00.000Z', '2026-12-08', '2026-12-07T09:00:00.000Z']] as const) {
    mock.timers.enable({ apis: ['Date'], now: Date.parse(now) }); try {
      const { core, make } = await stage(), t = await make(ada, { type: 'task', title: 'Bins out', data: { due, alert, repeat: { every: 'week' } } }), { item } = await core.ok(ada, 'items.change', { params: { id: t.id }, body: { version: 1, data: { done: new Date(now).toISOString() } } as never });
      assert.ok(item.type === 'task'); assert.deepEqual([item.data.due, item.data.alert, item.data.done], [next, then, undefined]);
    } finally { mock.timers.reset(); }
  }
});
test('what a plan did in a shared space says only that step to the others there, and nothing of the rest of it', async () => {
  const { core, make } = await stage(), dinner = await make(maya, { type: 'event', title: 'Dinner', space: 'spc_home', starts: '2027-12-24T19:00:00Z', data: {} }), step = [{ id: 'a', do: 'create', say: 'x', item: { type: 'task', title: 'Buy Maya a ring', data: {} } }, { id: 'b', do: 'change', say: 'x', target: dinner.id, patch: { version: 1, title: 'Supper' } }];
  const app = testActor({ ...ada, via: 'app', access: 'app_1', scopes: ['plans:write', 'items:read', 'items:write'] as never, fresh: false }), { plan } = await core.ok(app, 'plans.make', { body: { title: 'x', steps: step as never } }); assert.match(plan.title, /ring/);
  const done = await core.ok(ada, 'plans.approve', { params: { id: plan.id } }); assert.deepEqual(done.plan.results.map((r) => r.ok), [true, true]);
  const { item, history } = await core.ok(maya, 'items.get', { params: { id: dinner.id } }); assert.equal(item.because?.title, 'Change “Dinner”: call it “Supper”.'); assert.equal(item.because?.text, undefined); assert.ok(!JSON.stringify([item, history]).includes('ring'));
  const own = (await core.ok(ada, 'items.list', { query: { type: 'task', limit: 10 } })).items[0]!; assert.equal(own.because?.title, plan.title, 'their own says it as it was');
});
test('once an account has gone, nothing another person did here can put back who they were or what they said', async () => {
  const { env, core, make } = await stage(); await core.ok(maya, 'spaces.make', { body: { name: 'Club', kind: 'group' } }).then(async ({ space }) => {
    await core.ok(maya, 'spaces.member', { params: { id: space.id, account: ada.account }, body: { role: 'edit' } }); const poll = await make(maya, { type: 'event', title: 'Dinner', space: space.id, starts: '2027-12-24T19:00:00Z', data: { poll: { options: [{ id: 'a', starts: '2027-12-24T19:00:00Z', yes: [] }, { id: 'b', starts: '2027-12-25T19:00:00Z', yes: [] }] } } });
    await core.ok(ada, 'items.vote', { params: { id: poll.id }, body: { option: 'a', yes: true } }); await core.ok(maya, 'items.vote', { params: { id: poll.id }, body: { option: 'a', yes: true } });
    const now = (await core.ok(maya, 'items.get', { params: { id: poll.id } })).item, { journal } = await core.ok(maya, 'items.change', { params: { id: poll.id }, body: { version: now.version, title: 'Supper' } });
    await core.ok(background(ada, 'system'), 'core.remove'); const { results } = await env.DB.prepare('SELECT * FROM journal WHERE space = ?1').bind(space.id).all(); assert.ok(results.length > 2); assert.ok(!JSON.stringify(results).includes('Ada'), 'their name'); assert.ok(!JSON.stringify(results).includes(ada.account), 'what they said');
    const { item } = await core.ok(maya, 'journal.undo', { params: { id: journal } }); assert.ok(item?.type === 'event'); assert.equal(item.title, 'Dinner'); assert.deepEqual(item.data.poll!.options.map((o) => o.yes), [[maya.account], []]);
  });
});
test('a day a repeat is left out stays left out when it’s given a time, or made all day, wherever its clocks are', async () => {
  const { core, make } = await stage(), zone = 'America/New_York', me = { ...ada, zone };
  const seen = async (id: string) => (await core.ok(me, 'day.get', { query: { from: '2027-01-04', to: '2027-01-25' } })).days.filter((x) => x.moments.some((m) => m.item === id)).map((x) => x.date);
  const all = await make(me, { type: 'event', title: 'Clinic', allDay: '2027-01-05', data: { zone, repeat: { every: 'week' }, except: ['2027-01-12T00:00:00.000Z'] } }); assert.deepEqual(await seen(all.id), ['2027-01-05', '2027-01-19']);
  const { item: timed } = await core.ok(me, 'items.change', { params: { id: all.id }, body: { version: 1, starts: at('2027-01-05', '19:00', zone), ends: at('2027-01-05', '20:00', zone) } }); assert.deepEqual(await seen(all.id), ['2027-01-05', '2027-01-19']);
  // (seven in the evening there is midnight in Greenwich)
  await core.ok(me, 'items.change', { params: { id: all.id }, body: { version: timed.version, allDay: '2027-01-05' } }); assert.deepEqual(await seen(all.id), ['2027-01-05', '2027-01-19']);
});
test('what a thing is called where it came from is for whoever brought it, not for everyone it’s shared with', async () => {
  const { core } = await stage(), ref = 'sam%40example.com/e1', got = async (who: typeof ada, id: string) => [(await core.ok(who, 'items.get', { params: { id } })).item.ref, (await core.ok(who, 'items.list', { query: { limit: 100 } })).items.find((i) => i.id === id)!.ref];
  await core.ok(background(ada, 'connector'), 'item.apply', { body: { connector: 'google', items: [{ type: 'event', ref, title: 'Dentist', starts: '2026-12-23T09:00:00Z', data: {}, updated: 'v1' }] } }); const { id, version } = (await core.ok(ada, 'items.list', { query: { limit: 100 } })).items[0]!;
  await core.ok(ada, 'items.change', { params: { id }, body: { version, space: 'spc_home' } }); assert.deepEqual(await got(maya, id), [undefined, undefined]); assert.deepEqual(await got(ada, id), [ref, ref]);
  const seen = JSON.stringify([await core.ok(maya, 'journal.list'), await core.ok(maya, 'day.get', { query: { from: '2026-12-23' } }), await core.ok(maya, 'sync.pull', { query: {} as never })]); assert.ok(seen.includes('Dentist')); assert.ok(!seen.includes('example.com'));
});
test('an investment shared from somebody else’s older InFlite is in the answer by its own id, beside one’s own from there', async () => {
  const GEN1 = gen1({ '/api/markets/me': { signedIn: true, holdings: [{ symbol: 'VOD.L', name: 'Vodafone', qty: 100 }], quotes: { 'VOD.L': { price: .72, cur: 'GBP' }, 'AAPL': { price: 200, cur: 'USD' } }, rates: { GBP: 1, USD: .8 } } }), env = envWith({ GEN1: GEN1 as never }), core = tester('core', handlers, env); await shared(env, 'spc_home', 'Home', [[maya, 'owner'], [ada, 'edit']]);
  const hold = (symbol: string, units: number, space: string): NewItem => ({ type: 'money', title: symbol, space, data: { kind: 'holding', amount: 0, currency: 'GBP', symbol, units } }), own = await add(env, maya, hold('VOD.L', 100, 'me'), { source: 'gen1-markets', ref: 'holding:VOD.L' }), theirs = await add(env, ada, hold('AAPL', 2, 'spc_home'), { source: 'gen1-markets', ref: 'holding:AAPL' });
  const m = await core.ok({ ...maya, gen1: { id: 'g', cookie: 'c' } }, 'money.get'); assert.deepEqual(m.investments!.holdings.map((h) => [h.symbol, h.id]).sort(), [['AAPL', theirs.id], ['VOD.L', undefined]]); assert.deepEqual(new Map(m.kept.map((i) => [i.id, i.ref])), new Map([[theirs.id, undefined], [own.id, 'holding:VOD.L']]));
});
