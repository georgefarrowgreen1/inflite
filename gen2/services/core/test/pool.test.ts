// What buys and sales come to, and how two lists of them kept in two places are put together. The first cases are
// in a file of their own, for the app's copy of the same sums once it has one.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { ItemData } from '@inflite/contract'; import shared from '../../../tools/test/cases/money.json' with { type: 'json' };
import { aside, asThere, gathered, joined, pooled, rejoined, short, tidied, unitsOn, type Five, type Trade } from '../src/views/pool.ts';

type Money = ItemData['money'];
const T = (id: string, on: string, units: number, price?: number): Trade => ({ id, on, units, ...(price === undefined ? {} : { price }) });
const held = (o: Partial<Money> = {}): Money => ({ kind: 'holding', amount: 0, currency: 'GBP', symbol: 'RR.L', ...o });
const ids = (t: Trade[] | undefined) => (t ?? []).map((x) => x.id);

for (const c of shared.pooled) test(`pooled: ${c.it}`, () => {
  assert.deepEqual(pooled(c.trades), { units: c.units, each: c.each, made: c.made }); const s = short(c.trades); assert.deepEqual([s?.sale.id, s?.had], [c.short, c.had]);
});
test('a great many of something cheap, or a small part of one, comes to exactly what it is', () => {
  const all = [T('a', '2026-01-10', 5721555.2, .00012), T('b', '2026-01-11', 36530264.7, .0003), T('c', '2026-01-12', -42251819.9, .001)]; assert.equal(short(all), null, 'selling all of it isn’t selling too many'); const p = pooled(all); assert.deepEqual([p.units, p.each], [0, null], 'and none are left to have cost anything');
  assert.equal(pooled([T('a', '2026-01-10', .12345678, 50000)]).units, .12345678); assert.deepEqual(pooled([T('a', '2026-01-10', 1, 5), T('b', '2026-01-11', -.999999997)]), { units: 0, each: null, made: null }); assert.equal(short([T('a', '2026-01-10', 100), T('b', '2026-01-11', -100.000001)])!.sale.id, 'b');
});
test('a sale that a change has left short is the one named, where there’s one short already', () => {
  const old = [T('a', '2026-01-10', 10), T('b', '2026-02-10', -15)]; assert.equal(short(old)!.sale.id, 'b');
  assert.equal(short([...old, T('c', '2026-03-10', 5, 6)], old), null, 'a shortfall from before is no reason to refuse one that’s fine');
  const two = [...old, T('c', '2026-03-10', 5), T('d', '2026-04-10', -10)], s = short([...two, T('e', '2026-03-11', -2, 6)], two)!; assert.deepEqual([s.sale.id, s.had], ['d', 3], 'April’s, which is 2 shorter for it, and not February’s');
  assert.equal(short(two.filter((t) => t.id !== 'c'), two)!.sale.id, 'd');
});
test('how many there were on a day, as today’s shares', () => {
  const d = held({ trades: [T('start', '2026-01-10', 12), { id: 'split-2026-06-03', on: '2026-06-03', times: 10 }, T('b', '2026-07-01', -20)] }), splits = [{ on: '2026-06-03', times: 10 }];
  assert.deepEqual(['2026-01-09', '2026-01-10', '2026-06-02', '2026-06-03', '2026-06-30', '2026-07-01'].map((on) => unitsOn(d, on, splits)), [0, 120, 120, 120, 120, 100]);
  assert.equal(unitsOn(d, '2026-02-01', [...splits, { on: '2025-01-01', times: 3 }]), 120, 'one from before it was bought changes nothing');
  assert.equal(unitsOn(held({ units: 12, since: '2026-01-10' }), '2026-01-09', splits), 0); assert.equal(unitsOn(held({ units: 12, since: '2026-01-10' }), '2026-01-10', []), 12); assert.equal(unitsOn(held({ units: 12 }), '2026-01-10', []), null, 'no day to count from');
});
test('how many and what they cost come from the buys and sales, whatever’s sent beside them', () => {
  const t = tidied(held({ units: 999, each: 1, trades: [T('b', '2026-03-10', -4, 8), T('a', '2026-01-10', 10, 5)] })); assert.deepEqual([t.units, t.each, ids(t.trades)], [6, 5, ['a', 'b']], 'and they’re kept in order');
  assert.equal(tidied(held({ each: 4, trades: [T('a', '2026-01-10', 10)] })).each, undefined); assert.equal(tidied(held({ trades: [T('a', '2026-01-10', 10), T('b', '2026-02-10', -10)] })).units, 0, 'sold, and still here');
  assert.deepEqual(tidied(held({ units: 10, each: 5 })), {}); assert.deepEqual({ ...held({ units: 10, trades: [] }), ...tidied(held({ units: 10, trades: [] })) }, { ...held({ units: 10 }), trades: undefined }, 'an empty list is none, and how many is as it’s said');
});
test('two devices each add one offline, and both count; and they both keep what was there before once', () => {
  const base = [T('start', '2025-01-10', 120, 5)], both = [...base, T('mine', '2026-01-10', 40, 6), T('yours', '2026-01-11', 10, 7), T('start', '2025-01-10', 120, 5)]; const t = tidied(held({ trades: both })); assert.deepEqual([t.units, ids(t.trades)], [170, ['start', 'mine', 'yours']]);
  assert.equal(tidied(held({ trades: [T('buy', '2026-01-10', 40, 6), T('start', '2025-01-10', 120)] })).units, 160, '120 held and a first buy of 40');
});

const a = T('g1-1', '2026-01-10', 10, 5), b = T('g1-2', '2026-02-10', 10, 6), n = T('g1-3', '2026-03-10', 5, 7), here = T('trd_1', '2026-03-11', 1, 7), changed = { ...a, price: 5.5 };
test('buys and sales kept in both places: every way the two can differ, and the same again a second time', () => {
  for (const [what, there, ours, theirs, want] of [
    ['new there', [a], [a], [a, n], [a, n]], ['taken off here', [a, b], [a], [a, b], [a]], ['taken off here, with another new there', [a, b], [a], [a, b, n], [a, n]], ['changed here', [a], [changed], [a], [changed]], ['the same here, and gone there', [a, b], [a, b], [a], [a]], ['changed here, and gone there', [a, b], [changed, b], [b], [changed, b]],
    ['written here', [a], [a, here], [a], [a, here]], ['all gone there', [a, b], [a, b], [], []], ['nothing new', [a, b], [a, b], [a, b], [a, b]],
  ] as [string, Trade[], Trade[], Trade[], Trade[]][]) {
    const one = joined({ trades: there }, { trades: ours }, { trades: theirs }); assert.deepEqual(one.now.trades ?? [], want, what); assert.deepEqual(one.there.trades ?? [], theirs, what); assert.deepEqual(one.say, []);
    const two = joined(one.there, one.now, { trades: theirs }); assert.deepEqual(two.now, one.now, `${what}, again`); assert.deepEqual(two.there, one.there);
  }
});
test('one that’s taken off here stays off, however often it’s read, and one that came late does too', () => {
  let s = joined({ trades: [a] }, { trades: [a] }, { trades: [a, n] }), ours: Five = { trades: s.now.trades!.filter((t) => t.id !== n.id) }; for (const theirs of [[a, n], [a, n, b], [a, n]]) { s = joined(s.there, ours, { trades: theirs }); ours = s.now; assert.ok(!ids(ours.trades).includes(n.id)); }
  assert.deepEqual(ids(ours.trades), ['g1-1'], 'and the one that came and went is gone');
});
test('what wasn’t read this time is left as it is', () => {
  const s = joined({ trades: [a], held: 'isa', since: '2025-01-01' }, { trades: [a, here], held: 'isa', since: '2025-01-01' }, { held: 'sipp', since: null }); assert.deepEqual(s.now, { trades: [a, here], held: 'sipp' }); assert.deepEqual(s.there, { trades: [a], held: 'sipp' });
});
test('interest, what it’s held in, when it was bought and an alert: taken if only they changed there', () => {
  const was: Five = { interest: { rate: 4 }, held: 'isa', since: '2025-01-01', alerts: [{ id: 'acc_ada', pct: 5 }] }, now: Five = { interest: { rate: 3 }, held: 'gia', since: '2025-02-01', alerts: [{ id: 'acc_ada', pct: 3 }] };
  assert.deepEqual(joined(was, was, now).now, now); const mine: Five = { interest: { rate: 5 }, held: 'sipp', since: '2024-01-01', alerts: [{ id: 'acc_ada', above: 9 }] }; assert.deepEqual(joined(was, mine, now).now, mine);
  assert.deepEqual(joined(was, { ...was, alerts: [{ id: 'acc_tom', pct: 9 }, ...was.alerts!] }, now).now.alerts, [{ id: 'acc_tom', pct: 9 }, { id: 'acc_ada', pct: 3 }], 'somebody else’s is never touched');
  assert.deepEqual(joined(was, was, { interest: null, held: null, since: null, alerts: null }).now, {}); assert.deepEqual(joined({}, { held: 'isa' }, { held: null }).now, { held: 'isa' });
});
test('there’s one start, though each place makes its own', () => {
  const start = T('start', '2025-01-10', 120, 5), theirs = T('g1-1', '2025-01-10', 120, 5), buy = T('g1-2', '2026-02-10', 40, 6); const s = joined({}, { trades: [start, here] }, { trades: [theirs, buy] }); assert.deepEqual(ids(s.now.trades), ['start', 'g1-2', 'trd_1']); assert.equal(tidied(held(s.now)).units, 161);
  const again = joined(s.there, s.now, { trades: [theirs, buy] }); assert.deepEqual(again.now, s.now);
  const odd = joined({}, { trades: [start] }, { trades: [T('g1-1', '2025-01-10', 100), buy] }); assert.deepEqual(odd.now.trades, [start]); assert.deepEqual(odd.say, ['The older InFlite has 2 buys for this that don’t fit the ones here']); assert.deepEqual(joined(odd.there, odd.now, { trades: [T('g1-1', '2025-01-10', 100), buy] }).say, [], 'said once');
});
test('going back sets aside what was written here, and coming again puts it back', () => {
  const there: Five = { trades: [a, b], held: 'isa', since: '2025-01-01' }, ours = held({ units: 11.5, trades: [changed, here], held: 'isa', interest: { rate: 4 } }), x = aside(there, ours)!;
  assert.deepEqual(x, { trades: { added: [here], changed: [changed], removed: ['g1-2'] }, fields: { interest: { rate: 4 }, since: null }, there });
  const left = asThere(there, ours); assert.deepEqual([ids(left.trades), left.held, left.since, left.interest, left.symbol], [['g1-1', 'g1-2'], 'isa', '2025-01-01', undefined, 'RR.L']); assert.equal(aside(there, held({ ...there })), null, 'nothing to set aside');
  const back = rejoined(x, left); assert.deepEqual([back.now.trades, back.now.interest, back.now.since, back.now.held], [[changed, here], { rate: 4 }, undefined, 'isa']); assert.deepEqual([back.left, back.put, back.say, back.ask], [null, 3, [], null]);
  assert.deepEqual(rejoined(x, back.now).now, back.now, 'a second time does nothing');
});
test('what changed in the older one meanwhile stays, and it says what was here', () => {
  const x = aside({ trades: [a], held: 'isa', since: '2025-01-01', interest: { rate: 3 } }, held({ trades: [changed], held: 'sipp', since: '2024-05-03', interest: { rate: 4.1 } }))!, now = held({ trades: [{ ...a, price: 4 }], held: 'gia', since: '2025-01-02', interest: { rate: 2 } }), r = rejoined(x, now);
  assert.deepEqual(r.now, { ...now, ...tidied(now) }); assert.equal(r.left, null); assert.deepEqual(r.say, ['Kept the older InFlite’s interest rate. Here it was 4.1%', 'Kept where the older InFlite says it’s held. Here it was a pension', 'Kept the day the older InFlite says it was bought. Here it was 3 May 2024', 'Kept the older InFlite’s side of 1 buy or sale changed in both']);
});
test('where the older one never had buys, they go back only if they still come to its number', () => {
  const trades = [T('start', '2025-01-10', 120, 5), T('trd_1', '2026-02-10', 40, 6)], ours = held({ units: 160, each: 5.25, trades }), x = aside({}, ours)!, left = asThere({}, ours); assert.deepEqual([left.trades, left.units, left.each], [undefined, 160, 5.25], 'it shows the right number, without the buys behind it');
  assert.deepEqual(rejoined(x, left).now.trades, trades); const now = held({ units: 130 }), r = rejoined(x, now); assert.deepEqual([r.now, r.ask, r.put], [now, { there: 130, here: 160 }, 0]); assert.deepEqual(r.left, x, 'nothing’s lost while it’s asked');
  assert.deepEqual(rejoined(x, now, 'here').now.trades, trades); const no = rejoined(x, now, 'there'); assert.deepEqual([no.now, no.left, no.ask], [now, null, null]);
  const since = held({ units: 40, trades: [T('g1-9', '2026-05-01', 40)] }); assert.deepEqual(rejoined(x, since).ask, { there: 40, here: 160 }, 'and it has some of its own by now');
});
test('going back twice keeps what was set aside the first time too', () => {
  const one = aside({ trades: [a, b] }, held({ trades: [a, here] }))!, two = aside({ trades: [a, b] }, held({ trades: [changed, b, T('trd_2', '2026-04-01', 2)], held: 'isa' }))!, all = gathered(one, two)!; assert.deepEqual([ids(all.trades.added), ids(all.trades.changed), all.trades.removed, all.fields], [['trd_1', 'trd_2'], ['g1-1'], ['g1-2'], { held: 'isa' }]); assert.deepEqual(gathered(null, two), two); assert.deepEqual(gathered(two, two), two);
});
