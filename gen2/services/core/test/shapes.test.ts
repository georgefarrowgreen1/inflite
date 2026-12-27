// Money kept by one release and used by the other. 2.2.1 reads, shows, names, shares and puts back what 2.3 wrote with nothing
// lost, and 2.3 the same of what 2.2.1 has been at. The tests are the same in both releases, and each has the other's recording.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { Actor } from '@inflite/contract'; import { background } from '@inflite/server';
import { cashOf, has, newPaths, read, seenBy, stage, type Kept, type Money } from './shapes.ts'; import { ada, maya, tom } from './scene.ts';

const HOME = 'spc_home', both: [string, Kept][] = [['what 2.3 wrote', read('made')], ['what 2.3 wrote and 2.2.1 changed', read('worked')]], wait = () => new Promise((r) => setTimeout(r, 4));
const plain = ({ title, space, data }: { title: string; space: string; data: Money }) => ({ title, space, data }), noAlerts = ({ alerts: _, ...d }: Money) => d;
/** Whether it's a source's own, so that only what the source will take can be changed. */
const theirs = (k: Kept, id: string) => k.tables.items!.find((x) => x.id === id)!.source === 'gen1-markets';

test('the recordings have every way of keeping money that came with 2.3, to the last field', () => {
  const want = newPaths(); assert.ok(want.length > 25 && want.includes('kind=watch') && want.includes('interest.paid.every=once') && want.includes('trades.times'), want.join());
  for (const [what, k] of both) { const there = new Set(Object.values(k.is!).flatMap((x) => has(x.data))); assert.deepEqual(want.filter((p) => !there.has(p)), [], `${what}: these aren’t in it, so nothing proves they’re kept. Add them to shapes.ts, and record again`); }
});
for (const [what, k] of both) {
  test(`${what}: it’s all there, as it was left`, async () => { const s = await stage(k), ids = await s.all(); assert.deepEqual(ids.toSorted(), Object.keys(k.is!).toSorted()); for (const id of ids) assert.deepEqual(plain(await s.row(id)), k.is![id]); });
  test(`${what}: every way of reading it gives all of it, and nobody another’s price alert`, async () => {
    const s = await stage(k), item = (who: Actor, id: string) => s.core.ok(who, 'items.get', { params: { id } }).then((r) => cashOf(r.item).data);
    for (const [who, spaces] of [[ada, [ada.account, HOME]], [tom, [HOME]], [maya, [HOME]]] as const) {
      const ids = Object.keys(k.is!).filter((id) => (spaces as readonly string[]).includes(k.is![id]!.space)), want = new Map(ids.map((id) => [id, seenBy(k.is![id]!.data, who)])); assert.ok(ids.length > 2);
      for (const id of ids) assert.deepEqual(await item(who, id), want.get(id));
      const pulled = (await s.core.ok(who, 'sync.pull', { query: { since: '' } })).spaces.flatMap((x) => x.items).filter((i) => i.type === 'money'); assert.deepEqual(new Map(pulled.map((i) => [i.id, i.data])), want, 'on every device'); const listed = (await s.core.ok(who, 'items.list', { query: { type: 'money', limit: 100 } })).items; assert.deepEqual(new Map(listed.map((i) => [i.id, i.data])), want);
      const m = await s.core.ok(who, 'money.get'), at = ids.filter((id) => ['holding', 'account', 'watch', 'isa'].includes(k.is![id]!.data.kind)); assert.deepEqual(new Set(m.kept.map((i) => i.id)), new Set(at)); for (const i of m.kept) assert.deepEqual(i.data, want.get(i.id));
      const word = 'Orchard', { items } = await s.core.ok(who, 'search', { query: { q: word } }) as { items?: { title: string }[] }; if (items) assert.ok(items.some((i) => i.title.startsWith(word)));
    }
    const copy = JSON.stringify(await s.core.ok(background(ada, 'system'), 'core.export')); for (const word of ['"times":4', '"above":9.5', '"limit":500000', '"parts":2', '"since":"2023-04-11"', '"order":5']) assert.ok(copy.includes(word), `${word} is in a copy of their account`); assert.ok(!copy.includes('"pct":7'), 'and nobody else’s alert');
  });
  test(`${what}: named, told more of, shared, changed by someone else, removed and put back, it’s the same each time`, async () => {
    const s = await stage(k); for (const id of await s.all()) {
      const was = plain(await s.row(id)), so = async (say: string, is: object) => assert.deepEqual(plain(await s.row(id)), { ...was, ...is }, `${was.title}: ${say}`);
      const named = await s.set(ada, id, { title: 'Another name' }); await so('named', { title: 'Another name' }); await wait(); await s.undo(ada, named); await so('its name put back', {});
      const more = await s.set(ada, id, { data: { payee: 'Somebody' } }); await so('told more of', { data: { ...was.data, payee: 'Somebody' } }); await wait(); await s.undo(ada, more); await so('and that taken back', {});
      const move = was.space === HOME ? ada.account : HOME; if (theirs(k, id)) continue;
      // (only its owner's alert goes with a thing that leaves a space)
      const go = await s.set(ada, id, { space: move === HOME ? HOME : 'me' }), mine = was.data.alerts?.filter((a) => a.id === ada.account), left = move === HOME || !was.data.alerts ? was.data : { ...noAlerts(was.data), ...(mine!.length ? { alerts: mine } : {}) }; assert.deepEqual((await s.row(id)).data, left, `${was.title}: moved`); assert.equal((await s.row(id)).space, move);
      if (move === HOME) { await wait(); const by = await s.set(tom, id, { title: 'Tom’s name', data: { alerts: null } }); assert.deepEqual((await s.row(id)).data, was.data, 'someone else’s change leaves everything they can’t see'); await wait(); await s.undo(tom, by); }
      await wait(); const back = await s.set(ada, id, { space: was.space === HOME ? HOME : 'me' }); assert.ok(back && go); assert.deepEqual((await s.row(id)).data, left);
      await wait(); await s.core.ok(ada, 'items.remove', { params: { id }, query: { version: (await s.row(id)).version } }); assert.notEqual((await s.row(id)).deleted, null); const gone = (await s.told(id)).findLast((e) => e.did === 'removed')!; await wait(); await s.undo(ada, gone.id as string); assert.equal((await s.row(id)).deleted, null); assert.deepEqual((await s.row(id)).data, left, `${was.title}: removed, and put back`);
    }
  });
  test(`${what}: its history is told in words, and each change can be taken back, to just what was there before it`, async () => {
    const s = await stage(k), list = async () => { const out = []; for (let cursor: string | undefined; ;) { const p = await s.core.ok(ada, 'journal.list', { query: { limit: 100, cursor } }); out.push(...p.entries); if (!p.next) return out; cursor = p.next; } }, all = await list(), rows = k.tables.journal!; assert.equal(all.length, rows.length); for (const e of all) { assert.ok(e.say); assert.doesNotMatch(JSON.stringify(e), /undefined|\[object|null,null/); }
    let done = 0, marks = 0; for (const { id } of all) {
      const e = rows.find((r) => r.id === id)!, now = (await list()).find((x) => x.id === id)!; if (now.undo !== 'can' || e.account !== ada.account) continue; await wait(); const was = e.item ? await s.row(e.item as string) : null; await s.undo(ada, id); done++;
      if (e.did === 'changed') { const b = JSON.parse(e.before as string) as { title: string; data: string }, r = await s.row(e.item as string); assert.equal(r.title, b.title); assert.deepEqual(noAlerts(r.data), noAlerts(JSON.parse(b.data) as Money), `${now.say}: put back`); assert.deepEqual(r.data.alerts?.filter((a) => a.id !== ada.account) ?? [], was!.data.alerts?.filter((a) => a.id !== ada.account) ?? [], 'and nobody else’s alert moved'); }
      // (payments put down for a bill: they stay, and are down for nothing. Read from a statement, they go)
      if (e.did === 'said' && typeof e.after === 'string') for (const p of (JSON.parse(e.after) as { pays?: { id: string }[] }).pays ?? []) { marks++; const r = await s.row(p.id); assert.ok(r.deleted !== null || r.data.pays === undefined, `${now.say}: taken back`); }
    }
    assert.ok(done >= 12, `${done} taken back`); assert.ok(marks >= 3, `${marks} payments let go of`);
  });
  test(`${what}: a change a newer device had waiting is kept whole, and what it says is held to the same rules`, async () => {
    const s = await stage(k), id = Object.keys(k.is!).find((x) => k.is![x]!.title.startsWith('Acme'))!, was = (await s.row(id)).data; await s.set(ada, id, { data: { trades: [...was.trades!, { id: 'late', on: '2026-12-20', units: 10, price: 5 }] } }); const now = (await s.row(id)).data; assert.equal(now.trades!.length, 6); assert.equal(now.units, 60, 'how many there are is what they come to'); await s.set(ada, id, { data: { units: 7 } }); assert.equal((await s.row(id)).data.units, 60);
    const no = await s.core.call(ada, 'items.change', { params: { id }, body: { version: (await s.row(id)).version, data: { since: '2999-01-01' } } }); assert.ok(!no.ok && no.error.code === 'bad_request');
    const { item } = await s.core.ok(ada, 'items.make', { body: { type: 'money', title: 'New', data: { kind: 'account', amount: 100, currency: 'GBP', interest: { rate: 2.5 }, held: 'isa' } } }); assert.deepEqual((await s.row(item.id)).data, { kind: 'account', amount: 100, currency: 'GBP', interest: { rate: 2.5 }, held: 'isa' });
  });
  test(`${what}: a bill that isn’t shared evenly is owed the way it was set`, async () => {
    const s = await stage(k), id = Object.keys(k.is!).find((x) => k.is![x]!.title.startsWith('Holiday'))!, a = (await s.core.ok(ada, 'money.get')).pay[id]!; await s.core.ok(ada, 'items.change', { params: { id }, body: a.body as never }); const d = (await s.row(id)).data; assert.deepEqual(d.owed!.map((o) => [o.who, o.to, o.amount]), [[tom.account, ada.account, 25000], [maya.account, ada.account, 15000]]); assert.deepEqual(d.shares, k.is![id]!.data.shares);
  });
}
