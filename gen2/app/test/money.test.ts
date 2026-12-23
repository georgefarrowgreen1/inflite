import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Cash, Answer } from '../src/screens/money/sums.ts';
import { ageSaid, between, costAll, costOf, currenciesOf, dueNow, gainSaid, heldTotals, holdingsOf, monthSaid, monthsOf, outBy, owedAfter, paidPatch, settledUp, shared, sharesOf, sumsSaid, totals } from '../src/screens/money/sums.ts';
import { paidPatch as corePaid } from '../../services/core/src/views/day.ts';
import { blank, draftOf, itemFrom, patchFrom, textOf, unitsFrom, wrongWith } from '../src/screens/money/forms.ts';
const Z = 'Europe/London', T = '2026-12-21', NOW = Date.parse('2026-12-21T15:00:00Z'); let n = 0;
const cash = (title: string, amount: number, data: Partial<Cash['data']> = {}, more: Partial<Cash> = {}): Cash => ({ id: `itm_${++n}`, type: 'money', title, space: 'me', owner: 'maya', source: 'inflite', links: [], version: 1, created: '2026-12-01T09:00:00.000Z', updated: '2026-12-20T09:00:00.000Z', sealed: false, readonly: false, data: { kind: 'bill', amount, currency: 'GBP', ...data }, ...more }) as Cash;
const answer = (m: Partial<Answer>): Answer => ({ due: [], subscriptions: [], payments: [], accounts: [], investments: null, month: { in: 0, out: 0, currency: 'GBP' }, kept: [], owing: [], pay: {}, months: [], watching: [], plan: { goal: null, adding: 0, reinvest: true, growth: null, evening: false }, isa: null, ...m });
const bare = { price: null, quoted: null, at: null, session: null, stale: false, back: null };

test('currencies are never added together', () => {
  assert.deepEqual(totals([{ currency: 'GBP', amount: 1010 }, { currency: 'USD', amount: 5000 }, { currency: 'GBP', amount: 1 }]), [{ currency: 'USD', amount: 5000 }, { currency: 'GBP', amount: 1011 }]);
  assert.equal(sumsSaid([{ currency: 'USD', amount: 5000 }, { currency: 'GBP', amount: 1011 }]), '$50 and £10.11'); assert.equal(sumsSaid([{ currency: 'GBP', amount: -4000 }], '', true), '−£40'); assert.equal(sumsSaid([], '£0'), '£0');
});
test('what a subscription costs over a year, and where that’s only about right', () => {
  const m = { every: 'month', interval: 1 } as const; assert.deepEqual(costOf(cash('Music', -1099, { repeat: m })), { year: 13188, month: 1099, about: false }); assert.deepEqual(costOf(cash('Domain', -1200, { repeat: { every: 'year', interval: 1 } })), { year: 1200, month: 100, about: false });
  assert.deepEqual(costOf(cash('Paper', -300, { repeat: { every: 'week', interval: 1 } })), { year: 15654, month: 1305, about: true }); assert.equal(costOf(cash('Box', -1000, { repeat: { every: 'week', interval: 2, on: [1, 4] } }))!.year, 52179); assert.equal(costOf(cash('Once', -300)), null);
  const all = costAll([cash('Music', -1099, { repeat: m }), cash('Phone', -1400, { repeat: m }), cash('Cloud', -300, { repeat: m, currency: 'USD' }), cash('Odd', -500), cash('Rent in', 50000, { repeat: m })]);
  assert.deepEqual(all, { year: [{ currency: 'GBP', amount: 29988 }, { currency: 'USD', amount: 3600 }], month: [{ currency: 'GBP', amount: 2499 }, { currency: 'USD', amount: 300 }], about: false, unsaid: 1 });
});
test('a bill is shared to the penny, and whoever pays it pays the odd one', () => {
  assert.deepEqual(sharesOf(-1000, ['a', 'b', 'c']).map((s) => s.amount), [334, 333, 333]); for (const [v, k] of [[-1, 3], [-16800, 7], [4999, 2]] as const) assert.equal(sharesOf(v, Array.from({ length: k }, (_, i) => String(i))).reduce((t, s) => t + s.amount, 0), Math.abs(v));
  const i = cash('Council tax', -1000, { split: ['a', 'b', 'c'] }); assert.deepEqual(owedAfter(i, 'c', T), [{ who: 'a', to: 'c', amount: 333, on: T }, { who: 'b', to: 'c', amount: 333, on: T }]); assert.deepEqual(owedAfter(i, 'z', T).map((o) => o.amount), [334, 333, 333], 'paid by someone who isn’t in it'); assert.deepEqual(owedAfter(cash('Mine', -100), 'a', T), []);
  assert.deepEqual(owedAfter(cash('Refund', 1000, { split: ['a', 'b', 'c'] }), 'c', T), [{ who: 'c', to: 'a', amount: 333, on: T }, { who: 'c', to: 'b', amount: 333, on: T }], 'whoever got it owes the others their part'); assert.equal(between([cash('Refund', 1000, { owed: [{ who: 'c', to: 'a', amount: 333, on: T }] })], 'c')[0]!.amount, -333);
  assert.deepEqual(owedAfter(cash('Tiny', -1, { split: ['a', 'b'] }), 'a', T), [], 'nobody owes nothing');
});
test('paying a bill changes the same here as it does in core, however it comes round', () => {
  const some = <T>(all: T[]) => all[Math.floor(Math.random() * all.length)]!, days = ['2026-12-21', '2026-01-31', '2024-02-29', '2026-02-28', '2026-12-31', '2027-05-06'];
  for (let k = 0; k < 4000; k++) {
    const every = some(['day', 'week', 'month', 'year'] as const), repeat = some([undefined, { every, interval: some([undefined, 1, 2, 5]), ...(every === 'week' ? { on: some([undefined, [1], [5, 2], [7, 3, 3]]) } : every === 'month' || every === 'year' ? { day: some([undefined, 31, 30]) } : {}), count: some([undefined, undefined, 1, 2, 9]), until: some([undefined, undefined, '2026-12-25', '2027-02-01', '2031-01-01']) }]);
    const i = JSON.parse(JSON.stringify(cash('Rent', some([-1000, 777]), { due: some([...days, undefined]), repeat: repeat as never, split: some([undefined, ['a', 'b', 'c']]), owed: some([undefined, [{ who: 'b', to: 'a', amount: 5, on: T }]]) }))) as Cash, who = some(['a', 'c', 'z']), plain = (x: object) => JSON.parse(JSON.stringify(x)) as object;
    assert.deepEqual(plain(paidPatch(i, who, T, NOW)), plain(corePaid(i, i.data.due ?? T, NOW, 'last', { who, on: T })), JSON.stringify(i.data));
  }
});
test('who owes whom, across bills and both ways, and settling only what’s between those two', () => {
  const a = cash('Council', -1000, { owed: [{ who: 'tom', to: 'maya', amount: 500, on: T }, { who: 'ada', to: 'maya', amount: 100, on: T }] }), b = cash('Water', -400, { owed: [{ who: 'maya', to: 'tom', amount: 200, on: T }, { who: 'ada', to: 'tom', amount: 5, on: T }] }), c = cash('Hotel', -1, { currency: 'EUR', owed: [{ who: 'maya', to: 'tom', amount: 900, on: T }] });
  assert.deepEqual(between([a, b, c], 'maya').map((x) => [x.who, x.currency, x.amount, x.bills.length]), [['tom', 'EUR', -900, 1], ['tom', 'GBP', 300, 2], ['ada', 'GBP', 100, 1]]);
  assert.deepEqual(settledUp(a, 'maya', 'tom').map((o) => o.who), ['ada']); assert.deepEqual(settledUp(b, 'maya', 'tom').map((o) => o.who), ['ada']); assert.deepEqual(shared(answer({ due: [b], owing: [a, b] })).map((x) => x.title), ['Council', 'Water']);
});
test('a bill paid here a moment ago isn’t still due', () => {
  const pay = (due: string) => ({ kind: 'pay' as const, label: 'Mark paid', body: { version: 1, data: { due } } }), once = cash('Water', -1, { due: T }), moved = cash('Rent', -1, { due: '2027-01-21' }), still = cash('Gas', -1, { due: T });
  assert.deepEqual(dueNow({ due: [once, { ...once, id: 'x', data: { ...once.data, paid: '2026-12-21T10:00:00Z' } }, moved, still], pay: { [moved.id]: pay('2027-01-21'), [still.id]: pay('2027-01-21') } }).map((i) => i.title), ['Water', 'Gas']);
  assert.deepEqual(outBy([cash('a', -100, { due: '2026-12-31' }), cash('b', -50, { due: '2027-01-01' }), cash('c', 70, { due: T }), cash('d', -9)], '2026-12-31'), [{ currency: 'GBP', amount: 100 }]);
});
test('what’s held: a live price goes with the item it changes, and nothing without a price is counted', () => {
  const mine = cash('Tracker', 100, { kind: 'holding', symbol: 'WRLD', units: 52, cost: 300000 }, { source: 'gen1-markets', ref: 'holding:WRLD' }), sold = cash('Sold', 5, { kind: 'holding', symbol: 'OLD', units: 1 }, { source: 'gen1-markets', ref: 'holding:OLD' }), own = cash('Fund', 98050, { kind: 'holding', units: 310, cost: 98050 }, { allDay: '2026-12-01' });
  const m = answer({ kept: [mine, sold, own], investments: { value: 412000, currency: 'GBP', change: 100, priced: '2026-12-21T14:20:00.000Z', credit: 'x', stale: false, rates: null, left: [], cost: null, holdings: [{ name: 'World', symbol: 'WRLD', units: 52, value: 412000, change: .2, ...bare }, { name: 'No price', symbol: 'NIL', units: 1, value: null, change: null, ...bare }, { name: 'Fund', symbol: '', units: 310, value: 98050, change: null, id: own.id, ...bare }] } });
  const all = holdingsOf(m); assert.deepEqual(all.map((h) => [h.name, h.value, h.live, h.item?.id]), [['World', 412000, true, mine.id], ['Fund', 98050, false, own.id], ['No price', null, true, undefined]]); assert.deepEqual(heldTotals(all), { sums: [{ currency: 'GBP', amount: 510050 }], unpriced: 1 });
  assert.equal(gainSaid(all[0]!), 'Up £1,120 on what it cost'); assert.equal(gainSaid(all[1]!), 'Worth what it cost'); assert.equal(gainSaid(all[2]!), null);
  assert.equal(ageSaid('2026-12-21T14:20:00.000Z', NOW, Z, 'Priced'), 'Priced 40 min ago'); assert.equal(ageSaid('2026-12-21T12:20:00.000Z', NOW, Z, 'Priced'), 'Priced at 12:20'); assert.equal(ageSaid('2026-12-01T12:00:00.000Z', NOW, Z), 'As of 1 December, 20 days ago'); assert.equal(ageSaid('2026-12-20T12:00:00.000Z', NOW, Z, 'Priced'), 'Priced yesterday'); assert.equal(ageSaid(null, NOW, Z), 'No date on it');
  assert.equal(holdingsOf(answer({ kept: [sold] })).length, 1, 'with no live prices, what was last known is what there is');
  const added = cash('Just added', 4000, { kind: 'holding', symbol: 'NEW', units: 10 }, { source: 'gen1-markets' }), twice = cash('World again', 100, { kind: 'holding', symbol: 'WRLD', units: 52 }, { source: 'gen1-markets' }); assert.deepEqual(holdingsOf({ ...m, kept: [mine, sold, added, twice] }).map((h) => h.name), ['World', 'Just added', 'No price'], 'one the older InFlite hasn’t been told of yet is there, and once');
});
test('months: none is left out, and each says itself', () => {
  const m = { months: [{ month: '2026-09', currency: 'GBP', in: 100, out: 50 }, { month: '2026-12', currency: 'GBP', in: 245000, out: 107570 }, { month: '2026-12', currency: 'EUR', in: 0, out: 5 }] }; assert.deepEqual(currenciesOf(m), ['GBP', 'EUR']);
  const all = monthsOf(m, 'GBP', T); assert.deepEqual(all.map((x) => x.month), ['2026-09', '2026-10', '2026-11', '2026-12']); assert.deepEqual(all[1], { month: '2026-10', in: 0, out: 0 }); assert.equal(monthsOf({ months: [{ month: '2026-01', currency: 'GBP', in: 1, out: 0 }] }, 'GBP', T).length, 12);
  assert.equal(monthSaid(all[3]!, 'GBP'), '£2,450 in, £1,075.70 out: £1,374.30 more came in'); assert.equal(monthSaid(all[2]!, 'GBP'), 'Nothing in or out');
});
test('writing one down: what’s wrong, what it becomes, and only what changed is sent', () => {
  assert.deepEqual(Object.keys(wrongWith(blank('payment', T), T)), ['name', 'amount']); assert.deepEqual(Object.keys(wrongWith({ ...blank('holding', T), name: 'Fund', amount: '10' }, T)), ['units', 'cost']); assert.deepEqual(wrongWith({ ...blank('account', T), name: 'Joint', amount: '0', day: '2027-01-01' }, T), { day: 'That day hasn’t come yet.' });
  assert.deepEqual([unitsFrom('1,250.5'), unitsFrom('.25'), unitsFrom('0'), unitsFrom('1e3'), unitsFrom('-2')], [1250.5, .25, null, null, null]);
  const card = itemFrom({ ...blank('account', T), name: ' Card ', amount: '1,020.05', other: true }); assert.deepEqual([card.title, card.allDay, card.data], ['Card', T, { kind: 'account', amount: -102005, currency: 'GBP' }]); const cafe = itemFrom({ ...blank('payment', T), name: 'Cafe', amount: '3.4' }); assert.equal((cafe.data as { amount: number }).amount, -340);
  const h = cash('Fund', 98050, { kind: 'holding', units: 310, cost: 90000, symbol: 'GREN' }, { allDay: '2026-12-01' }), d = draftOf(h, Z); assert.equal(patchFrom(d, h, Z), null);
  assert.deepEqual(patchFrom({ ...d, units: '320' }, h, Z), { data: { units: 320, cost: 90000 } }, 'how many always goes with what they cost'); assert.deepEqual(patchFrom({ ...d, amount: '990', day: T }, h, Z), { allDay: T, data: { amount: 99000, units: 310, cost: 90000 } }); assert.deepEqual(patchFrom({ ...d, cost: '950.50', amount: '1' }, h, Z, true), { data: { units: 310, cost: 95050 } }, 'a live one’s worth isn’t ours to set');
  const p = cash('Bakery', -620, { kind: 'payment', payee: 'BAKERY LTD' }, { allDay: '2026-12-16' }); assert.deepEqual(patchFrom({ ...draftOf(p, Z), amount: '6.30' }, p, Z), { data: { amount: -630 } }, 'who the bank said it was to is left as it was');
});
test('how many comes from the buys and sales where there are any, and is neither asked for nor sent', () => {
  const h = cash('Rolls-Royce', 98050, { kind: 'holding', units: 0, cost: 90000, trades: [{ id: 'a', on: '2026-01-02', units: 100 }, { id: 'b', on: '2026-02-02', units: -100 }] }, { allDay: '2026-12-01' }), d = draftOf(h, Z); assert.deepEqual(wrongWith(d, T, false, h), {}, 'all of them sold, it can still be changed');
  assert.equal(patchFrom({ ...d, units: '250' }, h, Z), null); assert.equal(patchFrom({ ...d, units: '250' }, h, Z, true), null); assert.deepEqual(patchFrom({ ...d, units: '250', cost: '950' }, h, Z, true), { data: { cost: 95000 } }); assert.deepEqual(patchFrom({ ...d, units: '250', amount: '990', name: 'Rolls' }, h, Z), { title: 'Rolls', data: { amount: 99000 } });
});
test('a file from a bank is read in whatever it was written in', () => { const e = new TextEncoder(); assert.equal(textOf(e.encode('Café £3')), 'Café £3'); assert.equal(textOf(new Uint8Array([67, 97, 102, 0xe9, 32, 0xa3, 51])), 'Café £3'); assert.equal(textOf(new Uint8Array([0xff, 0xfe, 65, 0, 66, 0])), 'AB'); assert.equal(textOf(new Uint8Array(6_000_001)), null); });
test('an investment says how many, one that’s followed says so, and neither says an old amount', async () => {
  const { detailOf, glyphOf, kindName, kindOf } = await import('../src/parts/kinds.ts'), { grouped } = await import('../src/parts/find.ts'), said = (i: Cash) => detailOf(i, Z, NOW);
  const held = cash('Rolls-Royce', 90000, { kind: 'holding', symbol: 'RR.L', units: 1200 }), one = cash('One', 5, { kind: 'holding', symbol: 'ONE', units: 1 }), fund = cash('Fund', 98050, { kind: 'holding', units: 310 }), watch = cash('Acme', 0, { kind: 'watch', symbol: 'ACME' }), isa = cash('ISA', 500000, { kind: 'isa', category: 'cash' });
  assert.deepEqual([held, one, fund, watch, isa].map(said), ['1,200 shares', '1 share', '£980.50', 'Following', '£5,000']); assert.equal(said(cash('Sold', 5, { kind: 'holding', symbol: 'S' })), '');
  assert.deepEqual([watch, isa].map((i) => [kindOf(i), kindName(i), glyphOf(i)]), [['watch', 'Following', 'money'], ['isa', 'ISA payment', 'money']]); assert.deepEqual(grouped([held, watch, isa]).map(([g, x]) => [g, x.length]), [['Money', 3]]);
});
test('what shares a bill out is a file of its own, and is still given by the sums', async () => {
  const a = await import('../src/screens/money/shares.ts'), b = await import('../src/screens/money/sums.ts'); for (const k of ['sharesOf', 'owedAfter', 'paidPatch', 'nextDue'] as const) assert.equal(a[k], b[k], k);
});
