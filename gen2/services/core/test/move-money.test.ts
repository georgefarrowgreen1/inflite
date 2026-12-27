// Investments moving here from the older Markets, and back, and here again: what it has, read by its own connector from the stand-in,
// and put away by core. No buy is ever lost or counted twice, whatever's written on either side meanwhile, and what can't go back is kept.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { Change, Found, Item, ItemOf, Pull } from '@inflite/contract'; import { Refused, TryLater } from '@inflite/contract';
import markets, { type There } from '../../../connectors/gen1-markets.ts'; import { fake } from '../../../connectors/test/fake.ts'; import { older } from '../../../tools/older/index.mjs'; import * as money from '../../../tools/older/money.mjs';
import { keptHere } from '../src/homes.ts'; import { taxYearOf } from '../src/views/income.ts'; import { dayAt } from '../src/views/when.ts'; import { ada, live, stage as core, type Ref } from './older.ts'; import { shared, tom } from './scene.ts'; import { merge } from '../../../packages/client/src/clash.ts';

// (nothing here asks who really gives prices: to them there's nothing by any of these names)
globalThis.fetch = (async () => new Response(null, { status: 404 })) as typeof fetch;
const M = 'gen1-markets', ISA = 'Paid into your ISA', DAY = 864e5; type Cash = ItemOf<'money'>; type Trade = NonNullable<Cash['data']['trades']>[number];
const ago = (n: number) => dayAt('Europe/London', Date.now() - n * DAY), noon = (n: number) => Date.parse(`${ago(n)}T12:00:00Z`), bought = (id: string, units: number, price: number, n = 5): Trade => ({ id, on: ago(n), units, price });
async function stage(who: 'maya' | 'tom' | 'ada' = 'maya') {
  const s = core(), g = older({ money }); await g.order({ area: 'money', do: 'fill' }); const { cookie } = await g.as(who); let cursor: string | null = null, refs = new Map<string, string | null>();
  const api = fake({ gen1: (a) => g.fetch(`https://finance.inflite.example${a.path.replace(/^\w+:/, '')}`, { method: a.method, headers: { cookie: `account=${cookie}` }, body: a.body || undefined }), now: new Date().toISOString() });
  /** What they do in the older one themselves. */
  const there = async (method: string, path: string, body?: object) => { const r = await g.fetch(`https://finance.inflite.example/api/markets/${path}`, { method, headers: { cookie: `account=${cookie}` }, body: body && JSON.stringify(body) }), b = await r.json() as any; assert.equal(r.status, 200, `${method} ${path}: ${JSON.stringify(b)}`); return b; };
  const put = (p: Pick<Pull, 'items' | 'gone'>) => s.apply(M, p.items, { gone: p.gone ?? [], careful: false });
  const read = async (again = false) => { const p = await markets.pull!({ since: again ? null : cursor, api }); cursor = p.cursor; if (again) refs = new Map(); for (const i of p.items) refs.set(i.ref, i.updated ?? null); for (const x of p.gone ?? []) refs.delete(x); return put(p); };
  const move = (o: Record<string, unknown> = {}) => s.move(M, [...refs] as Ref[], o), counts = async () => { const t = await markets.tally!({ api }) as There, { quotes, rates, names, refs: _, ...is } = t; void names; return [is, await s.core.ok(live, 'money.tally', { body: { quotes, rates } })] as const; };
  const same = async (why = 'both sides come to the same') => { const [a, b] = await counts(); assert.deepEqual({ ...b, each: to4(b.each) }, { ...a, each: to4(a.each) }, why); return a; };
  /** Whatever's waiting to go there goes, as live has it. */
  const send = async () => { const said: string[] = []; for (const { id, did, item, before } of await s.take(M)) try { const r = await markets.push!({ change: { did, item, before } as Change, api }); await s.core.ok(live, 'outbox.done', { body: { id, ok: true, ref: r?.ref } }); } catch (e) { if (!(e instanceof Refused)) throw e; said.push(e.message); await s.core.ok(live, 'outbox.done', { body: { id, ok: false, message: e.message } }); } return said; };
  const got = async (title: string) => await s.named(title) as Cash, trade = async (title: string, f: (t: Trade[]) => Trade[]) => { const i = await got(title); return s.edit(i, { data: { trades: f(i.data.trades ?? []) } }) as Promise<Cash>; };
  const come = async () => { await read(true); assert.equal((await move()).moved, true, 'it moves'); return again(); };
  /** Asked until all of what was set aside is back, or is a question. */
  const again = async (...said: Ref[]) => { for (let n = 0; ; n++) { const r = await s.move(M, n ? [] : said); if (!r.waiting) return r.differ; assert.ok(n < 20, 'it ends'); } };
  const aside = async () => { const w = await s.db.prepare("SELECT was FROM homes WHERE part = 'gen1-markets'").first<string>('was'); return (JSON.parse(w!) as { aside?: Record<string, object> }).aside ?? {}; }, left = async () => ((await s.core.ok(live, 'source.homes')).homes.find((h) => h.part === M)?.was as { written?: Record<string, unknown> } | undefined)?.written;
  const lines = async () => (await s.said()).map((e) => e.say);
  return { ...s, g, api, there, read, put, move, counts, same, send, got, trade, come, again, aside, left, lines, goBack: async (limit?: number) => { const r = await s.back(M, limit); return r; }, refs: () => refs, cursor: () => cursor };
}
const to4 = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +v.toFixed(3)]));
const mine = (i: Item) => { const { id, title, version, source, ref, data } = i as Cash & { ref?: string }; void version; return { id, title, source, ref, data }; };
const RR = 'Rolls-Royce Holdings plc', AAPL = 'Apple Inc.', MG = 'M&G plc', NEST = 'Nestlé S.A.', SAVED = 'Ada & Maya’s savings';

test('everything there comes across once, and both sides count the same to the penny', async () => {
  const s = await stage(); await s.read(); const t = await s.same('before'); assert.deepEqual([t.owned, t.watching, t.sold, t.trades, t.cash.n, t.alerts, t.isa!.pence], [3, 1, 1, 5, 2, 2, 425000]); assert.ok(t.worth > 700000);
  const was = (await s.list('money')).map((i) => i.id).sort(), r = await s.move(); assert.deepEqual(r, { moved: true, here: 8, waiting: 0, differ: [] }); const all = await s.list('money'); assert.deepEqual(all.map((i) => i.id).sort(), was, 'the same things'); assert.ok(all.every((i) => i.source === 'inflite'));
  assert.ok((await s.lines()).includes('Your investments live in InFlite now. 8 came across, with 5 buys and sales.')); assert.deepEqual((await s.move()), r, 'asked twice, it’s the one move');
  const a = await s.got(AAPL); assert.deepEqual([a.data.units, a.data.trades!.length, a.data.quoted, a.data.held, a.data.alerts], [12, 3, 'USD', 'gia', [{ id: ada.account, pct: 5 }]]); const c = await s.got(SAVED); assert.deepEqual(c.data.interest!.above, { limit: 500000, rate: 1.5 }); assert.equal(c.data.interest!.paid!.end, true); assert.equal((await s.got(NEST)).data.held, 'sipp');
  for (const w of ['tom', 'ada'] as const) { const o = await stage(w); await o.read(); await o.same(w); assert.equal((await o.move()).moved, true); assert.deepEqual(await o.lines(), [w === 'tom' ? 'Your investments live in InFlite now. 2 came across.' : 'Your investments live in InFlite now. 2 came across.', ...(await o.lines()).slice(1)]); }
});
test('until it moves, a buy written here is put back in words; and a unit out, on either side, is seen', async () => {
  const s = await stage(); await s.read(); await s.trade(RR, (t) => [...t, bought('mine', 10, 7)]); assert.equal((await s.move()).waiting, 1, 'not while that’s on its way'); assert.match((await s.send())[0]!, /once your investments have moved/); assert.equal((await s.got(RR)).data.units, 120);
  await s.there('POST', 'buy', { symbol: 'AAPL', qty: 1, price: 230, at: noon(1) }); const [a, b] = await s.counts(); assert.deepEqual([a.units.AAPL, b.units.AAPL, a.trades - b.trades], [13, 12, 1]); assert.notEqual(a.worth, b.worth); await s.read(); await s.same();
});
test('last year’s ISA figure stays when the tax year turns, and isn’t counted as this one’s', async () => {
  const s = await stage(); await s.read(); const y = taxYearOf(ago(0)).start, f: Found = { type: 'money', ref: `isa:${y - 1}/${String(y % 100).padStart(2, '0')}`, title: 'Paid into your ISA, last year', allDay: `${y - 1}-04-06`, data: { kind: 'isa', amount: 900000, currency: 'GBP' }, updated: 'x' }; await s.put({ items: [f] }); await s.same();
  assert.equal((await s.move()).moved, false, 'it has to be named'); assert.equal((await s.move({ refs: [...s.refs(), [f.ref, 'x']] })).moved, true); assert.equal((await s.got('Paid into your ISA, last year')).data.amount, 900000);
  await s.goBack(); assert.deepEqual(await s.send(), []); assert.equal((await s.there('GET', 'me')).isa.paid, 4250, 'and going back puts none of it on this year');
});
test('read again after the switch, nothing’s added twice, and prices write no history', async () => {
  const s = await stage(); await s.read(); await s.move(); const n = (await s.lines()).length, was = (await s.list('money')).map((i) => [i.id, i.version]); await s.read(); await s.read(true); await s.g.order({ area: 'money', do: 'back' });
  s.g.state('money').put('moved', 1.2); await s.read(); await s.read(true); assert.equal((await s.lines()).length, n); assert.deepEqual((await s.list('money')).map((i) => [i.id, i.version]), was, 'a price moving is nobody’s doing');
});
test('what’s bought there after the switch comes here, beside what’s bought here', async () => {
  const s = await stage(); await s.read(); await s.move(); await s.trade(AAPL, (t) => [...t, bought('mine', 2, 230)]); await s.there('POST', 'buy', { symbol: 'AAPL', qty: 3, price: 231, at: noon(1) }); await s.read();
  const a = await s.got(AAPL); assert.deepEqual([a.data.units, a.data.trades!.length], [17, 5], 'both kept'); await s.read(true); assert.equal((await s.got(AAPL)).version, a.version);
  // (one that nobody has touched here follows)
  await s.there('POST', 'buy', { symbol: 'NESN.SW', qty: 6, price: 80, at: noon(1) }); await s.read(); const n = await s.got(NEST); assert.deepEqual([n.data.units, n.data.trades!.length], [20, 2]); assert.equal(+n.data.each!.toFixed(3), +((14 * 88.5 + 480) / 20).toFixed(3));
  assert.match((await s.lines())[0]!, /Nestlé/);
});
test('a buy taken off here stays off, whatever’s bought there afterwards; and so does one that came late', async () => {
  const s = await stage(); await s.read(); await s.move(); const first = (await s.got(AAPL)).data.trades![0]!.id; await s.trade(AAPL, (t) => t.filter((x) => x.id !== first && x.units! > 0)); assert.equal((await s.got(AAPL)).data.units, 6);
  for (let i = 1; i <= 3; i++) { await s.there('POST', 'buy', { symbol: 'AAPL', qty: i, price: 230, at: noon(1) }); await s.read(); assert.deepEqual([(await s.got(AAPL)).data.trades!.some((x) => x.id === first), (await s.got(AAPL)).data.trades!.length], [false, 1 + i]); }
  const late = (await s.got(AAPL)).data.trades!.at(-1)!.id; await s.trade(AAPL, (t) => t.filter((x) => x.id !== late)); await s.there('POST', 'buy', { symbol: 'AAPL', qty: 9, price: 230, at: noon(1) }); await s.read(); const now = (await s.got(AAPL)).data.trades!; assert.equal(now.some((x) => x.id === late), false); assert.equal(now.length, 4);
});
test('changed on both sides: theirs is taken field by field where nobody has changed it here, and what they have here is said to be kept', async () => {
  const s = await stage(); await s.read(); await s.move(); await s.edit(await s.got(RR), { data: { units: 160 } }); await s.there('PUT', 'holding', { symbol: 'RR.L', qty: 130, cost: 5.2 }); await s.there('PUT', 'alert', { symbol: 'RR.L', on: true, pct: 8 }); await s.read(); const r = await s.got(RR);
  assert.deepEqual([r.data.units, r.data.alerts], [160, [{ id: ada.account, pct: 8 }]]); const e = (await s.said()).find((x) => /as you have it/.test(x.say))!; assert.match(e.say, /^Kept .*Rolls-Royce/); assert.equal(e.why, 'There, it has 130 of them, at £5.20 each.');
  const n = (await s.lines()).length; await s.there('PUT', 'alert', { symbol: 'RR.L', on: false }); await s.read(); assert.equal((await s.got(RR)).data.alerts, undefined); assert.equal((await s.lines()).filter((x) => /as you have it/.test(x)).length, 1, 'said once'); assert.ok((await s.lines()).length <= n + 1);
  const me = await s.there('GET', 'me'), c = me.cash.find((x: { name: string }) => x.name === SAVED); await s.edit(await s.got(SAVED), { title: 'Rainy day' }); await s.there('PUT', 'cash', { ...c, amount: 7000 }); await s.read(); assert.equal((await s.got('Rainy day')).data.amount, 700000, 'its name is ours, and its balance theirs');
});
test('other people’s alerts are never touched by what the older one says', async () => {
  const s = await stage(); await shared(s.env, 'spc_home', 'Home', [[ada, 'owner'], [tom, 'edit']]); await s.read(); await s.move(); const r = await s.got(RR); await s.core.ok(ada, 'items.change', { params: { id: r.id }, body: { version: r.version, space: 'spc_home' } as never });
  const t = (await s.core.ok(tom, 'items.get', { params: { id: r.id } })).item as Cash; await s.core.ok(tom, 'items.change', { params: { id: r.id }, body: { version: t.version, data: { alerts: [{ id: tom.account, pct: 12 }] } } }); await s.there('PUT', 'alert', { symbol: 'RR.L', on: true, pct: 9 }); await s.read();
  const all = JSON.parse((await s.row(r.id)).data) as Cash['data']; assert.deepEqual(all.alerts!.map((a) => [a.id, a.pct]).sort(), [[ada.account, 9], [tom.account, 12]]);
});
test('new there after the switch, and here already: what’s only followed becomes it, and what’s held isn’t counted twice', async () => {
  const s = await stage(); await s.read(); await s.move(); await s.make({ type: 'money', title: 'My Tesco', data: { kind: 'watch', amount: 0, currency: 'GBP', symbol: 'TSCO.L' } }); await s.make({ type: 'money', title: 'Microsoft', data: { kind: 'holding', amount: 0, currency: 'GBP', symbol: 'MSFT', units: 3 } });
  await s.there('PUT', 'holding', { symbol: 'TSCO.L', qty: 40, cost: 3.1 }); await s.there('PUT', 'holding', { symbol: 'MSFT', qty: 5, cost: 400 }); await s.there('PUT', 'holding', { symbol: 'NVDA', qty: 2, cost: 100 }); await s.read(); await s.read(true); const all = await s.list('money') as Cash[], of = (x: string) => all.filter((i) => i.data.symbol === x).map((i) => [i.title, i.data.kind, i.data.units]);
  assert.deepEqual([of('TSCO.L'), of('MSFT'), of('NVDA')], [[['My Tesco', 'holding', 40]], [['Microsoft', 'holding', 3]], [['NVIDIA Corporation', 'holding', 2]]]); assert.equal((await s.lines()).filter((x) => /The older InFlite has 5 of/.test(x)).length, 1);
  await s.there('POST', 'buy', { symbol: 'NVDA', qty: 1, price: 140, at: noon(1) }); await s.read(); assert.equal((await s.got('NVIDIA Corporation')).data.units, 3, 'one that came late goes on being followed');
});
test('followed here as well as held here, what’s new there is known as what’s held, and never as another', async () => {
  const s = await stage(); await s.read(); await s.move(); for (const [kind, title] of [['holding', 'Mine'], ['watch', 'Looking']] as const) await s.make({ type: 'money', title, data: { kind, amount: 0, currency: 'GBP', symbol: 'MSFT', ...(kind === 'holding' ? { units: 3 } : {}) } });
  await s.there('PUT', 'holding', { symbol: 'MSFT', qty: 5, cost: 400 }); await s.read(); assert.deepEqual((await s.list('money') as Cash[]).filter((i) => i.data.symbol === 'MSFT').map((i) => [i.title, i.data.kind, i.data.units]).sort(), [['Looking', 'watch', undefined], ['Mine', 'holding', 3]]);
});
test('gone there and so gone here, then written here by hand: back there again, it isn’t here twice', async () => {
  const s = await stage(); await s.read(); await s.move(); await s.there('DELETE', 'holding?s=NESN.SW'); await s.read(); assert.equal((await s.list('money')).some((i) => i.title === NEST), false); await s.make({ type: 'money', title: 'Nestlé', data: { kind: 'holding', amount: 0, currency: 'GBP', symbol: 'NESN.SW', units: 14 } });
  await s.there('PUT', 'holding', { symbol: 'NESN.SW', qty: 15, cost: 80 }); await s.read(); await s.read(true); assert.deepEqual((await s.list('money') as Cash[]).filter((i) => i.data.symbol === 'NESN.SW').map((i) => [i.title, i.data.units]), [['Nestlé', 14]]); assert.equal((await s.lines()).filter((x) => /The older InFlite has 15 of/.test(x)).length, 1, 'and it’s said once');
  await s.drop(await s.got('Nestlé')); await s.there('PUT', 'holding', { symbol: 'NESN.SW', qty: 16, cost: 80 }); await s.read(); assert.equal((await s.got(NEST)).data.units, 16, 'with theirs off the list, it comes back');
});
test('how many they typed here isn’t written over by buys that are new there, then or later', async () => {
  const s = await stage(); await s.read(); await s.move(); await s.edit(await s.got(RR), { data: { units: 160 } }); await s.there('POST', 'buy', { symbol: 'RR.L', qty: 10, price: 7, at: noon(1) }); await s.read(); const r = await s.got(RR); assert.deepEqual([r.data.units, r.data.trades], [160, undefined]); assert.match((await s.said()).find((x) => /as you have it/.test(x.say))!.why!, /^There, it has 130 of them, at /);
  await s.there('POST', 'buy', { symbol: 'RR.L', qty: 5, price: 7, at: noon(1) }); await s.read(); assert.deepEqual([(await s.got(RR)).data.units, (await s.got(RR)).data.trades], [160, undefined]); await s.goBack(); assert.deepEqual([(await s.got(RR)).data.units, (await s.got(RR)).data.trades!.length], [135, 3], 'and back there it’s as it is there');
});
test('here from there, and here by itself too: it doesn’t move until they say which is right', async () => {
  const s = await stage(); await s.read(); await s.make({ type: 'money', title: 'My own', data: { kind: 'holding', amount: 0, currency: 'GBP', symbol: 'RR.L', units: 30 } }); assert.match((await s.send())[0]!, /^You already have this in the older InFlite/); assert.equal((await s.got('My own')).source, 'inflite'); await assert.rejects(s.counts(), /You have My own here twice\. Which is right\? .* To keep the older InFlite’s, remove “My own” here\./);
  await s.drop(await s.got('My own')); await s.same();
});
test('all sold and bought again on one day, as for an ISA, both sides still come to the same', async () => {
  const s = await stage(); for (const [qty, price, sold] of [[12, 240, true], [12, 241, false]] as const) await s.there('POST', 'buy', { symbol: 'AAPL', qty, price, at: noon(1), ...(sold ? { sold } : {}) }); await s.read(); const t = await s.same(); assert.equal(t.each.AAPL, 241); await s.come(); assert.equal((await s.got(AAPL)).data.units, 12);
});
test('going back gives the same things their places there, and nothing here is lost', async () => {
  const s = await stage(); await s.read(); const was = (await s.list('money')).map(mine); await s.move(); await s.goBack(); assert.deepEqual((await s.list('money')).map(mine), was, 'untouched, all of it is as it was'); assert.deepEqual(await s.send(), []); assert.equal(await keptHere(s.db, ada.account, M), false); await s.same(); assert.equal((await s.lines())[0], 'Your investments live in the older InFlite again.');
  assert.deepEqual(await s.read(), { added: 0, changed: 0, removed: 0, held: 0, late: [] });
});
test('there, back and here again: no buy twice, one written here is back, and one taken off here is still gone', async () => {
  const s = await stage(); await s.read(); await s.move(); const first = (await s.got(AAPL)).data.trades![1]!.id; await s.trade(AAPL, (t) => [...t.filter((x) => x.id !== first), bought('mine-a', 2, 230), bought('mine-b', 3, 231, 2)]); await s.edit(await s.got(RR), { data: { held: 'gia', alerts: [{ id: ada.account, above: 9 }] } }); await s.trade(NEST, () => [{ id: 'start', on: ago(200), units: 14, price: 88.5 }, bought('mine-c', 6, 80)]);
  const here = (await s.list('money')).map((i) => [i.id, (i as Cash).data.units, (i as Cash).data.trades, (i as Cash).data.alerts, (i as Cash).data.held]).sort(); assert.deepEqual(await s.left(), { added: 3, sales: false, changed: 0, removed: 1, fields: 2, gone: 0 });
  await s.goBack(); const a = await s.got(AAPL); assert.deepEqual([a.data.units, a.data.trades!.length, a.source], [12, 3, M], 'as it was there'); const n = await s.got(NEST); assert.deepEqual([n.data.units, n.data.trades], [20, undefined], 'how many there are can be told'); assert.equal(Object.keys(await s.aside()).length, 3);
  assert.match((await s.lines()).find((x) => /live in the older/.test(x))!, /3 buys written here are kept for if you move again\.$/); const e = (await s.said()).find((x) => x.item === a.id && /^Set aside 2 buys/.test(x.say))!; assert.match(e.why!, /^Bought 2 at \$230\.00 on .*; Bought 3 at \$231\.00 on .*\.$/);
  // (theirs to read while it's away, and nobody else's)
  const away = async (who = ada, id: 'money' | 'files' = 'money') => (await s.core.ok(who, 'moves.aside', { params: { id } })).items, all = await away(), mineOf = (t: string) => all.find((x) => x.title === t)!; assert.deepEqual(all.map((x) => [x.title, x.added.length, x.changed.length, x.removed.length, x.fields]), [[AAPL, 2, 0, 1, []], [NEST, 1, 0, 0, []], [RR, 0, 0, 0, ['held', 'alerts']]]);
  assert.deepEqual([mineOf(AAPL).id, mineOf(AAPL).quoted, mineOf(AAPL).removed[0]!.id, mineOf(AAPL).removed[0]!.units], [a.id, 'USD', first, 6]); assert.deepEqual([await away(tom), await away(ada, 'files')], [[], []]);
  assert.deepEqual(await s.send(), []); assert.equal((await s.there('GET', 'me')).holdings.find((h: { symbol: string }) => h.symbol === 'NESN.SW').qty, 20); await s.read(); await s.read(true); assert.equal(Object.keys(await s.aside()).length, 3, 'reading leaves it be'); await s.same();
  assert.deepEqual(await s.come(), []); assert.deepEqual((await s.list('money')).map((i) => [i.id, (i as Cash).data.units, (i as Cash).data.trades, (i as Cash).data.alerts, (i as Cash).data.held]).sort(), here); assert.deepEqual(await s.aside(), {}); assert.deepEqual(await away(), []);
  assert.equal((await s.lines()).filter((x) => x === 'Put back 3 buys you’d written here before').length, 1); await s.read(true); assert.deepEqual((await s.got(AAPL)).data.trades!.map((t) => t.id).includes(first), false);
  // (and round once more, with a little more written)
  await s.trade(AAPL, (t) => [...t, bought('mine-d', 1, 232, 1)]); await s.goBack(); assert.deepEqual(await s.send(), []); await s.come(); const z = (await s.got(AAPL)).data.trades!; assert.equal(new Set(z.map((t) => t.id)).size, z.length); assert.deepEqual([z.length, (await s.got(AAPL)).data.units], [5, 12]);
});
test('gone back twice before coming again, what’s set aside is added to', async () => {
  const s = await stage(); await s.read(); await s.move(); await s.trade(AAPL, (t) => [...t, bought('mine-a', 2, 230)]); await s.goBack(); await s.send(); await s.read(true); assert.equal((await s.move()).moved, true);
  // (sent home before any of it was put back)
  await s.trade(AAPL, (t) => [...t, bought('mine-b', 3, 231)]); await s.goBack(); await s.send(); const [x] = Object.values(await s.aside()) as { trades: { added: Trade[] } }[]; assert.deepEqual(x!.trades.added.map((t) => t.id), ['mine-a', 'mine-b']); assert.deepEqual(await s.come(), []); assert.equal((await s.got(AAPL)).data.units, 17);
});
test('a number that changed there meanwhile is asked about, and nothing waits on it', async () => {
  for (const use of ['here', 'there'] as const) {
    const s = await stage(); await s.read(); await s.move(); await s.trade(RR, () => [{ id: 'start', on: ago(400), units: 120, price: 5.12 }, bought('mine', 40, 7)]); await s.edit(await s.got(RR), { data: { held: 'sipp' } }); await s.trade(AAPL, (t) => [...t, bought('other', 1, 230)]); await s.goBack(); await s.send(); await s.there('PUT', 'holding', { symbol: 'RR.L', qty: 130, cost: 5.2 });
    const asks = await s.come(), id = (await s.got(RR)).id; assert.deepEqual(asks, [`${id} ${RR}: 130 in the older InFlite, and the buys you wrote here come to 160.`]); assert.deepEqual([(await s.got(RR)).data.units, (await s.got(RR)).data.held, (await s.got(AAPL)).data.units], [130, 'sipp', 13], 'the rest is back already');
    assert.deepEqual(await s.again(), asks, 'asked again, it’s the same question'); assert.deepEqual(await s.again([id, use]), []); const r = (await s.got(RR)).data; assert.deepEqual([r.units, r.trades?.length], use === 'here' ? [160, 2] : [130, undefined]); assert.deepEqual(await s.aside(), {}); if (use === 'there') assert.ok((await s.lines()).some((x) => /^Kept 130 of .*, and didn’t put back 1 buy written here/.test(x)));
  }
});
test('stopped half way through putting back, and gone on with, it comes to the same', async () => {
  const s = await stage(); await s.read(); await s.move(); for (const t of [AAPL, RR, NEST, MG]) await s.trade(t, (all) => [...all.length || t === AAPL || t === MG ? all : [{ id: 'start', on: ago(300), units: t === RR ? 120 : 14, price: 5 }], bought(`m-${t.length}`, 2, 7)]); await s.goBack(); await s.send(); await s.read(true); assert.equal((await s.move()).moved, true);
  let n = 0; const batch = s.db.batch.bind(s.db); s.db.batch = (async (all: D1PreparedStatement[]) => { if (++n === 3) throw new Error('the lights went out'); return batch(all); }) as typeof s.db.batch; await assert.rejects(s.again()); s.db.batch = batch; const half = Object.keys(await s.aside()).length; assert.ok(half > 0 && half < 4, `${half} left`);
  await s.again(); assert.deepEqual(await s.aside(), {}); for (const [t, u] of [[AAPL, 14], [RR, 122], [NEST, 16], [MG, 2]] as const) assert.equal((await s.got(t)).data.units, u, t); assert.equal((await s.lines()).filter((x) => /^Put back \d+ buys/.test(x)).length, 1);
});
test('made here since: what the older one can hold goes there, and its buys wait', async () => {
  const s = await stage(); await s.read(); await s.move(); await s.make({ type: 'money', title: 'NVIDIA', data: { kind: 'holding', amount: 0, currency: 'GBP', symbol: 'NVDA', quoted: 'USD', trades: [bought('n1', 4, 120), bought('n2', 2, 130)] } }); await s.make({ type: 'money', title: 'Bond', data: { kind: 'holding', amount: 50000, currency: 'GBP' } });
  assert.equal((await s.left())!.added, 2); const r = await s.goBack(); assert.equal(r.kept, 1); assert.deepEqual(await s.send(), []); const h = (await s.there('GET', 'me')).holdings.find((x: { symbol: string }) => x.symbol === 'NVDA'); assert.deepEqual([h.qty, h.buys], [6, 0]); assert.equal((await s.got('Bond')).source, 'inflite');
  assert.deepEqual(await s.come(), []); const n = await s.got('NVIDIA'); assert.deepEqual([n.data.units, n.data.trades!.length], [6, 2]);
});
test('shared, it moves and goes back like any other; and one that became InFlite’s own while the older one has it can’t move until they say which is right', async () => {
  const s = await stage(); await shared(s.env, 'spc_home', 'Home', [[ada, 'owner'], [tom, 'edit']]); await s.read(); const r = await s.got(RR); await s.core.ok(ada, 'items.change', { params: { id: r.id }, body: { version: r.version, space: 'spc_home' } as never }); await s.send(); await s.come(); await s.trade(RR, () => [{ id: 'start', on: ago(400), units: 120, price: 5.12 }, bought('mine', 5, 7)]);
  assert.equal((await s.goBack()).kept, 0); assert.deepEqual(await s.send(), []); const b = await s.row(r.id); assert.deepEqual([b.source, b.space, (await s.there('GET', 'me')).holdings[0].qty], [M, 'spc_home', 125]); await s.come(); assert.equal((await s.got(RR)).data.trades!.length, 2); await s.goBack(); await s.send(); await s.read(true); await s.same();
  // (as sharing once left one, with the place it had there still kept)
  await s.db.prepare("UPDATE items SET source = 'inflite', ref = NULL, mark = NULL WHERE id = ?1").bind(r.id).run(); await assert.rejects(s.counts(), /You have Rolls-Royce Holdings plc here twice\. Which is right\?/);
  await s.there('DELETE', 'holding?s=RR.L'); await s.send(); await s.read(true); await s.same();
});
test('disconnected with its things kept, it’s known as that; and closed, it moves with nothing to compare', async () => {
  const s = await stage(); await s.read(); await s.core.ok(live, 'source.end', { body: { connector: M, keep: true } }); assert.equal(await keptHere(s.db, ada.account, M), true); await s.move({ refs: [], closed: true }); assert.match((await s.lines())[0]!, /^New investments live in InFlite now\.$/); assert.deepEqual(await s.goBack(), { sent: 0, kept: 0, turns: 1 });
});
test('an ISA figure and a balance changed here go back with the rest', async () => {
  const s = await stage(); await s.read(); await s.move(); const isa = (await s.list('money')).find((i) => i.title.startsWith(ISA))!; await s.edit(isa, { data: { amount: 600000 } }); await s.edit(await s.got('Premium Bonds'), { data: { amount: 200000 } }); await s.drop(await s.got('Vanguard FTSE All-World')); await s.goBack(); assert.deepEqual(await s.send(), []);
  const me = await s.there('GET', 'me'); assert.equal(me.isa.paid, 6000); assert.equal(me.cash.find((c: { name: string }) => c.name === 'Premium Bonds').amount, 2000); assert.equal(me.holdings.some((h: { symbol: string }) => h.symbol === 'VWRL.L'), false); await s.read(true); await s.same();
});
test('taken off here after the move: the older one keeps what it has the buys of, so it’s back there with them, and comes again as it is; one it has none of goes there too', async () => {
  const s = await stage(); await s.read(); await s.move(); const was = mine(await s.got(AAPL)), n = (await s.list('money')).length; await s.drop(await s.got(AAPL)); await s.drop(await s.got(RR)); assert.deepEqual(await s.left(), { added: 0, sales: false, changed: 0, removed: 0, fields: 0, gone: 1 });
  await s.goBack(); assert.deepEqual(await s.send(), ['The older InFlite still has what you’ve bought and sold of this. If you don’t want it there, remove it there.']); assert.deepEqual((await s.there('GET', 'me')).holdings.flatMap((h: { symbol: string; qty: number }) => h.symbol === 'AAPL' ? [h.qty] : h.symbol === 'RR.L' ? ['still'] : []), [12]);
  await s.read(true); await s.same(); assert.deepEqual(await s.come(), []); const now = mine(await s.got(AAPL)); assert.deepEqual([now.id, now.data.trades, now.data.units], [was.id, was.data.trades, was.data.units]); assert.equal((await s.list('money')).length, n - 1);
});
test('what they hold there is never put on something others can see that’s only followed here', async () => {
  const tomSees = async (s: Awaited<ReturnType<typeof stage>>, id: string) => { const d = ((await s.core.ok(tom, 'items.get', { params: { id } })).item as Cash).data; return [d.kind, d.units, d.each, d.cost, d.trades, d.since]; }, none = ['watch', undefined, undefined, undefined, undefined, undefined], home = async (s: Awaited<ReturnType<typeof stage>>, i: Item) => { await s.core.ok(ada, 'items.change', { params: { id: i.id }, body: { version: i.version, space: 'spc_home' } as never }); };
  // (followed here, shared, and then bought there)
  const s = await stage(); await shared(s.env, 'spc_home', 'Home', [[ada, 'owner'], [tom, 'edit']]); await s.read(); await s.move(); const mineToo = await s.make({ type: 'money', title: 'Tesco', data: { kind: 'watch', amount: 0, currency: 'GBP', symbol: 'TSCO.L' } }); await home(s, mineToo);
  await s.there('PUT', 'holding', { symbol: 'TSCO.L', qty: 40, cost: 3.1 }); await s.there('POST', 'buy', { symbol: 'TSCO.L', qty: 5, price: 3, at: noon(1) }); await s.read(); await s.read(true); assert.deepEqual(await tomSees(s, mineToo.id), none);
  const of = async (x: string) => (await s.list('money') as Cash[]).filter((i) => i.data.symbol === x).map((i) => [i.space, i.data.kind, i.data.units]).sort(); assert.deepEqual(await of('TSCO.L'), [['me', 'holding', 45], ['spc_home', 'watch', undefined]]);
  // (one that came across as followed, shared since, and bought there)
  const v = (await s.list('money') as Cash[]).find((i) => i.data.kind === 'watch' && i.data.symbol === 'VWRL.L')!; assert.ok(v, 'the one they follow there'); await home(s, v); await s.there('POST', 'buy', { symbol: 'VWRL.L', qty: 7, price: 110, at: noon(1) }); await s.read(); assert.deepEqual(await tomSees(s, v.id), none); assert.deepEqual(await of('VWRL.L'), [['me', 'holding', 7], ['spc_home', 'watch', undefined]]);
  // (and the new one is known as that from now on, there and back)
  await s.there('POST', 'buy', { symbol: 'VWRL.L', qty: 3, price: 111, at: noon(1) }); await s.read(); await s.read(true); assert.deepEqual(await of('VWRL.L'), [['me', 'holding', 10], ['spc_home', 'watch', undefined]]); await s.goBack(); await s.send(); await s.read(true); assert.deepEqual(await tomSees(s, v.id), none); assert.deepEqual(await of('VWRL.L'), [['me', 'holding', 10], ['spc_home', 'watch', undefined]]); await s.same();
});
test('bought here while the question waits, it’s counted whichever is right; and by the next question too', async () => {
  for (const [round, use, comes] of [[false, 'here', 170], [false, 'there', 140], [true, 'here', 170]] as const) {
    const s = await stage(); await s.read(); await s.move(); await s.trade(RR, () => [{ id: 'start', on: ago(400), units: 120, price: 5.12 }, bought('mine', 40, 7)]); await s.goBack(); await s.send(); await s.there('PUT', 'holding', { symbol: 'RR.L', qty: 130, cost: 5.2 }); assert.match((await s.come())[0]!, /come to 160\.$/);
    // (as the app writes the first one: with what there was before it)
    await s.trade(RR, () => [{ id: 'start', on: ago(300), units: 130, price: 5.2 }, bought('since', 10, 8, 1)]); if (round) { await s.goBack(); await s.send(); await s.there('PUT', 'holding', { symbol: 'RR.L', qty: 131, cost: 5.2 }); }
    const asks = round ? await s.come() : await s.again(), id = (await s.got(RR)).id; assert.deepEqual(asks, [`${id} ${RR}: ${round ? 131 : 130} in the older InFlite, and the buys you wrote here come to 170.`]); assert.deepEqual(await s.again([id, use]), []); assert.equal((await s.got(RR)).data.units, comes, `${use}${round ? ', round again' : ''}`);
  }
});
test('what stood here beside the older one’s is no longer in its way once they’ve gone back', async () => {
  const s = await stage(); await s.read(); await s.move(); const own = await s.make({ type: 'money', title: 'Microsoft', data: { kind: 'holding', amount: 0, currency: 'GBP', symbol: 'MSFT', units: 3 } }); await s.there('PUT', 'holding', { symbol: 'MSFT', qty: 5, cost: 400 }); await s.read(); await s.goBack(); assert.deepEqual(await s.send(), []); await s.read(true);
  assert.deepEqual((await s.list('money') as Cash[]).filter((i) => i.data.symbol === 'MSFT').map((i) => [i.source, i.data.units]).sort(), [[M, 5], ['inflite', 3]]); await assert.rejects(s.counts(), /You have Microsoft here twice/); await s.drop(await s.core.ok(ada, 'items.get', { params: { id: own.id } }).then((x) => x.item)); await s.same(); assert.deepEqual(await s.come(), []);
});
test('made here and not wanted there, it has its buys and its alert again, and nothing of it is set aside', async () => {
  const s = await stage(); await s.read(); await s.move(); const trades = [bought('n1', 4, 120), bought('n2', 2, 130)]; await s.make({ type: 'money', title: 'NVIDIA', data: { kind: 'holding', amount: 0, currency: 'GBP', symbol: 'NVDA', quoted: 'USD', trades, alerts: [{ id: ada.account, above: 200 }] } });
  await s.goBack(); assert.equal((await s.got('NVIDIA')).data.trades, undefined); await s.there('PUT', 'holding', { symbol: 'NVDA', qty: 9, cost: 100 }); assert.match((await s.send())[0]!, /^You already have this in the older InFlite/);
  const d = (await s.got('NVIDIA')).data; assert.deepEqual([d.units, d.trades, d.alerts], [6, trades, [{ id: ada.account, above: 200 }]]); assert.deepEqual((await s.core.ok(ada, 'moves.aside', { params: { id: 'money' } })).items, []); assert.deepEqual(await s.aside(), {});
});
test('what was set aside keeps its name and the money it’s in, though the thing itself has gone', async () => {
  const s = await stage(); await s.read(); await s.move(); await s.trade(AAPL, (t) => [...t, bought('mine', 2, 230)]); const { id } = await s.got(AAPL); await s.goBack(); await s.db.prepare('DELETE FROM items WHERE id = ?1').bind(id).run();
  const [x] = (await s.core.ok(ada, 'moves.aside', { params: { id: 'money' } })).items; assert.deepEqual([x!.title, x!.quoted, x!.added.length], [AAPL, 'USD', 1]);
});
test('changed on a phone that was offline as it moved, it lands all the same', async () => {
  // (as the queue there does it: told it's changed since, it asks for how it is now, and sends what still has to be)
  const s = await stage(); await s.read(); const r = await s.got(RR), a = await s.got(AAPL), late = async (was: Cash, data: object) => { const now = await s.got(was.title), m = merge(was, { data } as never, now); assert.ok(now.version > was.version); assert.deepEqual([m.clashes, m.over], [[], []]); await s.edit(now, m.patch as Record<string, unknown>); };
  await s.move(); await late(r, { units: 160 }); await late(a, { trades: [...a.data.trades!, bought('mine', 2, 230)] }); assert.deepEqual([(await s.got(RR)).data.units, (await s.got(AAPL)).data.units, (await s.got(AAPL)).data.trades!.length], [160, 14, 4]);
});
