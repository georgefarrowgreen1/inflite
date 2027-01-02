// Lives that were said wrong once: each of these was made to catch one fault.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { balance, bill, monthly, paid, pays, steady, sum } from './life.ts';

/** The same, with the card read to two days ago. */
const near = (pay: ReturnType<typeof pays>) => [...two('2026-12-22', '2026-12-20', pay), balance('2026-12-20', -5000, 'Card')];
/** The current account's read to today, and the card's only to a week ago. */
const two = (joint: string, card: string, pay: ReturnType<typeof pays>) => [...pay, ...steady('2026-05-01', joint, 1500), ...steady('2026-05-01', card, 2500, { in: 'Card', title: 'Hardware shop' })];
test('pay that’s on one account’s statement isn’t waited for because another’s is behind', () => {
  const p = sum('2026-12-04', two('2026-12-04', '2026-11-27', pays('2026-05-01', '2026-11-30'))); assert.equal(p.behind, 7); assert.deepEqual([p.span.name, p.span.to, p.span.waits], ['November', '2026-11-29', undefined]); assert.equal(p.days.at(-1)!.on, '2026-11-27'); assert.deepEqual([p.payday?.next, p.payday?.then], ['2026-12-31', '2027-01-29']);
  // (the account that's read to today isn't the one to ask for: and nothing's asked for till the other's a fortnight behind)
  assert.equal(p.offer?.is, undefined); const q = sum('2026-12-12', two('2026-12-12', '2026-11-27', pays('2026-05-01', '2026-11-30'))); assert.equal(q.offer?.is === 'statement' && q.offer.account, 'Card');
  // (come ten days early, it's still that one: the next is the one after)
  const early = sum('2026-12-24', two('2026-12-24', '2026-12-17', [...pays('2026-05-01', '2026-11-30'), paid('2026-12-21', 'Alder Dental', 148000)])); assert.deepEqual([early.span.waits, early.payday?.next], [undefined, '2027-01-29']);
  // (and where it isn't on any of them, it's still waited for)
  const not = sum('2026-12-04', two('2026-12-04', '2026-11-27', pays('2026-05-01', '2026-10-30'))); assert.deepEqual([not.span.waits, not.payday?.next], [true, '2026-11-30']);
});
test('the day they’ve said is next counts from a statement that another account hasn’t caught up with', () => {
  const said = (on: string, next: string) => paid(on, 'Alder Dental', 148000, { data: { payday: { is: 'month', at: `${on}T12:00:00.000Z`, next } } }), p = sum('2026-12-04', two('2026-12-04', '2026-11-27', [...pays('2026-05-01', '2026-09-30'), said('2026-10-30', '2026-12-10'), said('2026-11-30', '2026-12-24')])); assert.equal(p.payday?.next, '2026-12-24');
});
test('one lunch abroad doesn’t turn Money to euros for somebody with their bills in pounds', () => {
  const p = sum('2026-12-22', [bill('Hollin Plumbing', '2026-12-28', -1800, { data: monthly }), bill('Gym', '2026-12-29', -3200, { data: monthly }), paid('2026-12-20', 'Gelateria', -900, { hand: true, data: { currency: 'EUR' } })]); assert.equal(p.currency, 'GBP'); assert.equal(p.due.length, 2);
});
test('two sorts that are only a picture each are two', () => {
  const as = (word: string) => ({ data: { sort: { as: word, at: '2026-12-20T09:00:00.000Z' } } }), p = sum('2026-12-22', [...steady('2026-12-01', '2026-12-20', 1000), paid('2026-12-10', 'Northside Cycles', -9000, as('🚲')), paid('2026-12-11', 'Harbour Films', -4000, as('🎬'))]); assert.deepEqual(p.sorts?.filter((s) => /\p{So}/u.test(s.label)).map((s) => [s.label, s.out]), [['🚲', 9000], ['🎬', 4000]]);
});
test('a payment that only went between their own accounts is known to have, so its own sheet can say so', () => {
  const out = paid('2026-12-10', 'To card', -25000), into = paid('2026-12-11', 'Payment received', 25000, { in: 'Card' }), all = [...two('2026-12-21', '2026-12-21', pays('2026-05-01', '2026-11-30')), out, into], p = sum('2026-12-22', all); assert.deepEqual(p.between?.toSorted(), [out.id, into.id].sort());
  // (what they've said of it, or the bank has, is what it is: and with none there's nothing to say)
  const said = { ...out, data: { ...out.data, sort: { as: 'Gifts', at: '2026-12-12T09:00:00.000Z' } } }; assert.deepEqual(sum('2026-12-22', [...all.slice(0, -2), said, into]).between, [into.id]); assert.equal(sum('2026-12-22', all.slice(0, -2)).between, undefined);
});
test('rent that’s gone is off once, and not again because another account is a day or two behind', () => {
  const rent = ['2026-08-21', '2026-09-21', '2026-10-21', '2026-11-21', '2026-12-21'].map((d) => paid(d, 'Hollin Lettings', -60000)), pay = pays('2026-05-01', '2026-11-30'), one = sum('2026-12-22', [...two('2026-12-22', '2026-12-22', pay), ...rent]), p = sum('2026-12-22', [...near(pay), ...rent]); assert.deepEqual(one.due, []); assert.equal(p.behind, 2); assert.deepEqual(p.due, []);
  // (and where it hasn't gone, it's still to go)
  assert.deepEqual(sum('2026-12-22', [...near(pay), ...rent.slice(0, -1)]).due.map((d) => [d.title, d.on, d.is]), [['Hollin Lettings', '2026-12-21', 'regular']]);
});
test('what usually comes in and has come isn’t still to come, for the same reason', () => {
  const lodger = ['2026-08-21', '2026-09-21', '2026-10-21', '2026-11-21', '2026-12-21'].map((d) => paid(d, 'Ben Nolan', 30000)), p = sum('2026-12-22', [...near(pays('2026-05-01', '2026-11-30')), ...lodger]); assert.deepEqual(p.also, []);
});
