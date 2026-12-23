// A holding can be shared, and a price alert on it never is: each person sees, sets and is told of only their own, whoever
// changes the thing itself, however the change comes, and it goes when they do.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { Actor, Item, ItemData, ItemOf, NewItem } from '@inflite/contract'; import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { ownAlerts } from '../src/own-alerts.ts'; import { findAll } from '../src/store.ts'; import { ada, add, envWith, maya, shared, tom } from './scene.ts';

// (Money asks what it's worth: nobody's there to say)
globalThis.fetch = (async () => new Response('no', { status: 503 })) as typeof fetch;
type Alerts = NonNullable<ItemData['money']['alerts']>; type Cash = ItemOf<'money'>;
const A = ada.account, T = tom.account, M = maya.account, five: Alerts[number] = { id: T, pct: 5 }, nine: Alerts[number] = { id: A, above: 9 };
const holding = (alerts?: Alerts, more: object = {}): NewItem => ({ type: 'money', title: 'Rolls-Royce', data: { kind: 'holding', amount: 0, currency: 'GBP', symbol: 'RR.L', units: 120, ...(alerts ? { alerts } : {}) }, ...more } as NewItem);
async function stage() {
  const env = envWith(), core = tester('core', handlers, env), kept = async (id: string) => { const r = (await findAll(env.DB, [id])).get(id)!; return (JSON.parse(r.data) as ItemData['money']).alerts; };
  await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [tom, 'edit'], [maya, 'view']]);
  const get = async (who: Actor, id: string) => (await core.ok(who, 'items.get', { params: { id } })).item as Cash, set = async (who: Actor, id: string, data: object, title?: string) => core.ok(who, 'items.change', { params: { id }, body: { version: (await get(who, id)).version, data, ...(title ? { title } : {}) } });
  const item = await add(env, ada, holding([nine], { space: 'spc_home' })); await set(tom, item.id, { alerts: [five] }); return { env, db: env.DB, core, kept, get, set, id: item.id };
}

test('a list is held to whoever sent it: theirs as they say, everyone else’s as it was', () => {
  const both = [A, T];
  assert.deepEqual(ownAlerts(A, [five], [nine], both), [five, nine]); assert.deepEqual(ownAlerts(A, [five, nine], [], both), [five], 'taking off everything takes off only theirs'); assert.deepEqual(ownAlerts(A, [nine, five], [{ id: A, pct: 3 }, { id: T, pct: 40 }], both), [{ id: A, pct: 3 }, five], 'in the places they were in');
  assert.deepEqual(ownAlerts(A, undefined, [nine, five], both), [nine]); assert.deepEqual(ownAlerts(A, [five, nine], [nine], [A]), [nine], 'someone who isn’t there any more has none'); assert.deepEqual(ownAlerts(A, [nine], [{ id: A }], both), [], 'one that says nothing is none');
});
test('nobody is given another’s, by any route', async () => {
  const s = await stage(); assert.deepEqual(await s.kept(s.id), [nine, five]); const own = (i: Item) => (i as Cash).data.alerts;
  for (const [who, want] of [[ada, [nine]], [tom, [five]], [maya, undefined]] as const) {
    assert.deepEqual(own(await s.get(who, s.id)), want); assert.deepEqual(own((await s.core.ok(who, 'items.list', { query: { type: 'money' } })).items[0]!), want); assert.deepEqual((await s.core.ok(who, 'sync.pull', { query: { since: '' } })).spaces.flatMap((x) => x.items).map(own), [want]); assert.deepEqual((await s.core.ok(who, 'money.get')).kept.map(own), [want]);
    // (every answer there is, and a copy of the account, by the figure and by whose it is)
    const said = JSON.stringify([await s.core.ok(who, 'items.get', { params: { id: s.id } }), await s.core.ok(who, 'journal.list'), await s.core.ok(who, 'search', { query: { q: 'rolls' } }), await s.core.ok(background(who, 'system'), 'core.export')]);
    assert.equal(said.includes('"above":9'), who === ada); assert.equal(said.includes('"pct":5'), who === tom);
  }
});
test('what someone sends can’t take away, change or make another’s', async () => {
  const s = await stage(); await s.set(ada, s.id, { alerts: [{ id: A, pct: 3 }] }); assert.deepEqual(await s.kept(s.id), [{ id: A, pct: 3 }, five]); await s.set(ada, s.id, { alerts: [{ id: A, pct: 3 }, { id: T, pct: 50 }, { id: M, pct: 1 }] }, 'Rolls'); assert.deepEqual(await s.kept(s.id), [{ id: A, pct: 3 }, five]);
  await s.set(ada, s.id, { alerts: null }); assert.deepEqual(await s.kept(s.id), [five]); const mine = await add(s.env, ada, holding([five, nine], { space: 'spc_home' })); assert.deepEqual(await s.kept(mine.id), [nine], 'a new one has only its maker’s');
  const alone = await add(s.env, ada, holding([five])); assert.equal(await s.kept(alone.id), undefined);
});
test('taking off only someone else’s is no change at all', async () => {
  const s = await stage(), was = await s.get(ada, s.id), n = async () => (await s.db.prepare('SELECT count(*) n FROM journal').first<{ n: number }>())!.n, before = await n();
  for (const alerts of [[nine], [nine, { id: T, pct: 50 }]]) { const r = await s.set(ada, s.id, { alerts }); assert.equal(r.item.version, was.version); } await s.set(maya, s.id, {}).catch(() => {}); assert.equal(await n(), before); assert.deepEqual(await s.kept(s.id), [nine, five]);
});
test('a changed alert is told without its figure or whose it is, and isn’t why the thing itself is as it is', async () => {
  const s = await stage(), { history } = await s.core.ok(ada, 'items.get', { params: { id: s.id } }); assert.equal(history[0]!.say, 'Changed a price alert'); assert.equal((await s.get(ada, s.id)).because, undefined);
  await s.set(ada, s.id, { units: 130 }); const b = (await s.get(tom, s.id)).because!; assert.equal(b.by, 'member'); await s.set(tom, s.id, { alerts: [{ id: T, pct: 9 }] }); assert.deepEqual((await s.get(tom, s.id)).because, b, 'still what Ada did, and it can still be undone');
});
test('in a big space each may set one, and the thing can still be changed', async () => {
  const env = envWith(), core = tester('core', handlers, env), all = Array.from({ length: 25 }, (_, i): Actor => ({ ...tom, account: `acc_n${i}`, name: `N${i}` })); await shared(env, 'spc_club', 'Club', [[ada, 'owner'], ...all.map((a): [Actor, 'edit'] => [a, 'edit'])]); const { id } = await add(env, ada, holding([nine], { space: 'spc_club' }));
  let version = 1; for (const a of all) version = (await core.ok(a, 'items.change', { params: { id }, body: { version, data: { alerts: [{ id: a.account, pct: 5 }] } } })).item.version; const r = await core.ok(ada, 'items.change', { params: { id }, body: { version, title: 'Rolls' } }); assert.equal(r.item.title, 'Rolls'); assert.deepEqual((r.item as Cash).data.alerts, [nine]);
});
test('undoing puts back what’s theirs to put back, and everyone else’s stays as it is now', async () => {
  const s = await stage(), renamed = await s.set(ada, s.id, {}, 'Rolls'); await s.set(tom, s.id, { alerts: [{ id: T, pct: 9 }] }); await s.core.ok(ada, 'journal.undo', { params: { id: renamed.journal } });
  assert.equal((await s.get(ada, s.id)).title, 'Rolls-Royce'); assert.deepEqual(await s.kept(s.id), [nine, { id: T, pct: 9 }]);
  // (their own was changed since the name was: putting the name back leaves it)
  const again = await s.set(ada, s.id, {}, 'Rolls'); await s.set(ada, s.id, { alerts: [{ id: A, pct: 2 }] }); await s.core.ok(ada, 'journal.undo', { params: { id: again.journal } }); assert.deepEqual(await s.kept(s.id), [{ id: A, pct: 2 }, { id: T, pct: 9 }]);
  // (an alert by itself goes back, for whoever set it and nobody else)
  const mine = await s.set(ada, s.id, { alerts: [nine] }); assert.equal(await s.core.ok(tom, 'journal.undo', { params: { id: mine.journal } }).then(() => 'done', (e: Error) => e.message.split(': ')[1]), 'cannot'); await s.set(tom, s.id, { alerts: [five] }); await s.core.ok(ada, 'journal.undo', { params: { id: mine.journal } }); assert.deepEqual(await s.kept(s.id), [{ id: A, pct: 2 }, five]);
});
test('taking an alert off is only for whoever did it to undo, and somebody else trying doesn’t use that up', async () => {
  const s = await stage(), off = await s.set(ada, s.id, { alerts: null }); await s.set(tom, s.id, { alerts: null }); const v = (await s.get(tom, s.id)).version; const r = await s.core.call(tom, 'journal.undo', { params: { id: off.journal } }); assert.ok(!r.ok && r.error.code === 'cannot', JSON.stringify(r)); assert.equal((await s.get(tom, s.id)).version, v);
  const said = async (who: Actor) => { const e = (await s.core.ok(who, 'journal.list')).entries.find((x) => x.id === off.journal)!; return [e.undo, e.reason]; }; assert.deepEqual([await said(tom), await said(ada)], [['cannot', 'It’s someone else’s price alert.'], ['can', undefined]]);
  await s.core.ok(ada, 'journal.undo', { params: { id: off.journal } }); assert.deepEqual(await s.kept(s.id), [nine]);
  // (and an earlier one doesn't take the place of what they've asked for since)
  const one = await s.set(ada, s.id, { alerts: [{ id: A, pct: 3 }] }); await s.set(ada, s.id, { alerts: [{ id: A, pct: 7 }] }); assert.equal((await s.core.call(ada, 'journal.undo', { params: { id: one.journal } })).ok, false); assert.deepEqual(await s.kept(s.id), [{ id: A, pct: 7 }]);
});
test('removed and put back, it has the alerts of those who are still there', async () => {
  const s = await stage(), gone = await s.core.ok(ada, 'items.remove', { params: { id: s.id }, query: { version: (await s.get(ada, s.id)).version } }); await s.core.ok(ada, 'spaces.leave', { params: { id: 'spc_home', account: T } }); await s.core.ok(ada, 'journal.undo', { params: { id: gone.journal } }); assert.deepEqual(await s.kept(s.id), [nine]);
});
test('two people who each changed theirs with no connection are both heard', async () => {
  const s = await stage(), v = (await s.get(ada, s.id)).version; await s.core.ok(tom, 'items.change', { params: { id: s.id }, body: { version: v, data: { alerts: [{ id: T, below: 4 }] } } });
  const late = await s.core.call(ada, 'items.change', { params: { id: s.id }, body: { version: v, data: { alerts: [{ id: A, below: 5 }] } } }); assert.ok(!late.ok && late.error.code === 'changed_elsewhere'); await s.set(ada, s.id, { alerts: [{ id: A, below: 5 }] }); assert.deepEqual(await s.kept(s.id), [{ id: A, below: 5 }, { id: T, below: 4 }]);
});
test('it goes when they leave, are removed, or the thing is taken somewhere they aren’t', async () => {
  for (const by of [ada, tom]) { const s = await stage(); await s.core.ok(by, 'spaces.leave', { params: { id: 'spc_home', account: T } }); assert.deepEqual(await s.kept(s.id), [nine]); }
  const s = await stage(), v = (await s.get(ada, s.id)).version; await s.core.ok(ada, 'items.change', { params: { id: s.id }, body: { version: v, space: 'me' } }); assert.deepEqual(await s.kept(s.id), [nine]);
});
test('a space closing gives each thing back with only its owner’s, removed things too', async () => {
  const s = await stage(), hers = await add(s.env, tom, holding([five], { space: 'spc_home', title: 'Shell' })); await s.set(ada, hers.id, { alerts: [nine] }); const old = await add(s.env, ada, holding([nine], { space: 'spc_home', title: 'Old' }), { ref: 'old' }); await s.set(tom, old.id, { alerts: [five] });
  await s.core.ok(ada, 'items.remove', { params: { id: old.id }, query: { version: 2 } }); const kept = await s.kept(hers.id); assert.deepEqual(kept, [five, nine]); await s.core.ok(ada, 'spaces.remove', { params: { id: 'spc_home' } }); assert.deepEqual([await s.kept(s.id), await s.kept(hers.id), await s.kept(old.id)], [[nine], [five], [nine]]);
});
test('what goes with someone who leaves has only theirs, and what stays has none of it', async () => {
  const s = await stage(), his = await add(s.env, tom, holding([five], { space: 'spc_home', title: 'His broker’s' }), { source: 'broker', ref: 'x' }); await s.set(ada, his.id, { alerts: [nine] }); await s.core.ok(tom, 'spaces.leave', { params: { id: 'spc_home', account: T } });
  assert.deepEqual([await s.kept(his.id), await s.kept(s.id)], [[five], [nine]]); await s.core.ok(ada, 'spaces.leave', { params: { id: 'spc_home', account: A } }); assert.equal(await s.kept(s.id), undefined, 'the last one goes, and the list with it');
});
test('deleting an account leaves nothing of its alerts anywhere, and everyone else can still undo', async () => {
  const s = await stage(), named = await s.set(ada, s.id, {}, 'Rolls'); await s.core.ok(background(tom, 'system'), 'core.remove'); assert.deepEqual(await s.kept(s.id), [nine]);
  for (const t of ['items', 'journal']) assert.ok(!JSON.stringify((await s.db.prepare(`SELECT * FROM ${t}`).all()).results).includes(T), JSON.stringify((await s.db.prepare(`SELECT * FROM ${t}`).all()).results)); await s.core.ok(ada, 'journal.undo', { params: { id: named.journal } }); assert.deepEqual([(await s.get(ada, s.id)).title, await s.kept(s.id)], ['Rolls-Royce', [nine]]);
});
test('a connector gives only its owner’s, whoever else has one, and is told of nobody else’s', async () => {
  const s = await stage(), me: Actor = background(ada, 'connector'), found = (alerts: Alerts | undefined, more: object = {}) => s.core.ok(me, 'item.apply', { body: { connector: 'gen1-markets', items: [{ ref: 'holding:RR.L', ...holding(alerts, { title: 'Rolls' }), ...more }], gone: [], whole: false } });
  await found([{ id: 'acc_me', pct: 4 }]); const r = (await s.db.prepare("SELECT id FROM items WHERE ref = 'holding:RR.L'").first<{ id: string }>())!.id; assert.deepEqual(await s.kept(r), [{ id: A, pct: 4 }]);
  assert.deepEqual(await found([{ id: 'acc_me', pct: 4 }]), { added: 0, changed: 0, removed: 0, held: 0, late: [] }, 'the same again is no news'); const share = await s.core.ok(ada, 'items.change', { params: { id: r }, body: { version: 1, space: 'spc_home' } }); assert.equal(share.item.source, 'gen1-markets'); await s.db.prepare('DELETE FROM outbox').run();
  await s.set(tom, r, { alerts: [five] }); assert.equal((await s.db.prepare('SELECT count(*) n FROM outbox').first<{ n: number }>())!.n, 0, 'nothing for it to be told'); await found([{ id: 'acc_me', pct: 6 }]); assert.deepEqual(await s.kept(r), [{ id: A, pct: 6 }, five]);
  await s.set(ada, r, { units: 5 }); await s.set(tom, r, { alerts: [{ id: T, pct: 8 }] }); await found([{ id: 'acc_me', pct: 7 }]); assert.deepEqual(await s.kept(r), [{ id: A, pct: 7 }, { id: T, pct: 8 }], 'and with a change of hers still on its way'); const [c] = (await s.core.ok(me, 'outbox.take', { body: { connector: 'gen1-markets' } })).changes; assert.ok(!JSON.stringify(c).includes(T));
  await found(undefined, { clear: ['alerts'] }); assert.deepEqual(await s.kept(r), [{ id: T, pct: 8 }]);
});
test('disconnected, and connected again, what it gives takes nobody else’s', async () => {
  const s = await stage(), me: Actor = background(ada, 'connector'), found = (o: object) => s.core.ok(me, 'item.apply', { body: { connector: 'gen1-markets', items: [{ ref: 'holding:SEE', ...holding([{ id: 'acc_me', pct: 4 }], { title: 'Söhne' }), ...o }], gone: [], whole: false } });
  await found({ updated: '1' }); const { id } = (await s.db.prepare("SELECT id FROM items WHERE ref = 'holding:SEE'").first<{ id: string }>())!; await s.core.ok(ada, 'items.change', { params: { id }, body: { version: 1, space: 'spc_home' } }); await s.set(tom, id, { alerts: [five] }); await s.db.prepare('DELETE FROM outbox').run();
  await s.core.ok(me, 'source.end', { body: { connector: 'gen1-markets', keep: true } }); assert.deepEqual([(await s.get(ada, id)).source, await s.kept(id)], ['inflite', [{ id: A, pct: 4 }, five]]);
  const r = await found({ updated: '2', title: 'See & Söhne' }); assert.equal(r.added, 0, 'no second one'); assert.deepEqual([(await s.get(ada, id)).source, await s.kept(id)], ['gen1-markets', [{ id: A, pct: 4 }, five]]);
});
test('when what’s shared is split, everyone’s prices follow it, and follow it back when that’s undone or taken off; nobody’s told that anyone else has one', async () => {
  const s = await stage(), trades = [{ id: 'start', on: '2026-01-01', units: 120, price: 5 }], split = { id: 'split-2026-12-01', on: '2026-12-01', times: 4 }; await s.set(ada, s.id, { trades }); await s.set(tom, s.id, { alerts: [{ id: T, above: 10, below: 7.5 }] });
  const r = await s.set(ada, s.id, { trades: [...trades, split], alerts: [{ id: A, above: 2.25 }] }); assert.deepEqual(await s.kept(s.id), [{ id: A, above: 2.25 }, { id: T, above: 2.5, below: 1.875 }]); assert.deepEqual((r.item as Cash).data.alerts, [{ id: A, above: 2.25 }]); assert.ok(!JSON.stringify(r).includes(T));
  await s.set(ada, s.id, { units: 480 }); assert.deepEqual((await s.kept(s.id))![1], { id: T, above: 2.5, below: 1.875 }, 'only once'); await s.set(ada, s.id, { trades, alerts: [nine] }); assert.deepEqual(await s.kept(s.id), [nine, { id: T, above: 10, below: 7.5 }]);
  const again = await s.set(ada, s.id, { trades: [...trades, split], alerts: [{ id: A, above: 2.25 }] }); await s.core.ok(ada, 'journal.undo', { params: { id: again.journal } }); assert.deepEqual(await s.kept(s.id), [nine, { id: T, above: 10, below: 7.5 }]);
  // (a percentage is the same whatever each is worth, and an old one nobody has said was split is left as it is)
  await s.set(tom, s.id, { alerts: [five] }); await s.set(ada, s.id, { trades: [...trades, split] }); assert.deepEqual((await s.kept(s.id))![1], five);
});
