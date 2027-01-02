// The plan's own example, made up from its payments: Tuesday 22 December 2026, paid by Alder Dental on 30 November, statements read to yesterday.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { costsFor, opensAt, tried } from '../src/index.ts'; import { balance, bill, monthly, paid, sum, yearly } from './life.ts'; import type { Cash } from '../src/types.ts';

const TODAY = '2026-12-22', food = (rows: [string, number][]) => rows.map(([d, n]) => paid(d, 'Market', -n, { cat: 'Groceries' })), home = (d: string, n: number) => paid(d, 'Hardware shop', -n, { cat: 'HOME' });
/** A month's bills, which come to £562: the electricity is what's left. */
const bills = (m: string, gym: number, electric: number) => [paid(`${m}-01`, 'Hollin Lettings', -38000), paid(`${m}-04`, 'Hollin Water', -2300, { cat: 'Bills' }), paid(`${m}-05`, 'Hollin Broadband', -2900), paid(`${m}-20`, 'Electricity', -electric), ...(gym ? [paid(`${m}-28`, 'Alder Gym', -gym)] : [])];
export const example = (): Cash[] => [
  ...['2026-08-28', '2026-09-30', '2026-10-30', '2026-11-30'].map((d) => paid(d, 'Alder Dental', 148000, { cat: 'INCOME' })),
  // September's, 28 August to 29 September: £1,023 day to day, with £300 of food by its 22nd day
  ...bills('2026-09', 2900, 10100), ...food([['2026-08-29', 6000], ['2026-09-02', 5000], ['2026-09-08', 7000], ['2026-09-15', 8000], ['2026-09-18', 4000], ['2026-09-23', 12300]]), home('2026-09-12', 42000), home('2026-09-26', 18000),
  // October's, 30 September to 29 October: £840, and £310
  ...bills('2026-10', 2900, 10100), ...food([['2026-10-01', 5000], ['2026-10-06', 8000], ['2026-10-12', 9000], ['2026-10-18', 2000], ['2026-10-21', 7000], ['2026-10-26', 11000]]), home('2026-10-09', 30000), home('2026-10-25', 12000),
  // November's, 30 October to 29 November: £806, and £335
  ...bills('2026-11', 3200, 9800), ...food([['2026-10-31', 7500], ['2026-11-06', 6000], ['2026-11-12', 11000], ['2026-11-17', 2000], ['2026-11-20', 7000], ['2026-11-25', 8800]]), home('2026-11-08', 26300), home('2026-11-26', 12000),
  // and this one
  ...bills('2026-12', 0, 8000), ...food([['2026-12-02', 5000], ['2026-12-06', 6000], ['2026-12-11', 4900], ['2026-12-16', 9000], ['2026-12-21', 3700]]), paid('2026-12-06', 'Northside Cycles', -19000, { data: { sort: { as: 'Bikes', at: '2026-12-07T09:00:00Z' } } }), home('2026-12-10', 5420), home('2026-12-19', 2580),
  balance('2026-12-21', 61200), bill('Rent', '2027-01-01', -38000, { data: { payee: 'Hollin Lettings', ...monthly } }), bill('Broadband', '2027-01-05', -2900, { data: { payee: 'Hollin Broadband', ...monthly } }), bill('Hollin Plumbing', '2026-12-27', -1800), bill('Gym', '2026-12-28', -3200, { data: { payee: 'Alder Gym', ...monthly } }), bill('Bike insurance', '2027-03-14', -34000, { data: yearly }),
];
test('£412, about £40 a day after bills', () => {
  const p = sum(TODAY, example()); assert.deepEqual([p.in, p.out, p.left, p.seen, p.behind, p.currency], [148000, 106800, 41200, '2026-12-21', 1, 'GBP']); assert.deepEqual(p.span, { is: 'pay', from: '2026-11-30', to: '2026-12-30', long: 31, name: 'December' });
  assert.deepEqual([p.payday!.next, p.payday!.then, p.payday!.rule, p.payday!.by, p.payday!.amount, p.payday!.title], ['2026-12-31', '2027-01-29', 'last', 'found', 148000, 'Alder Dental']); assert.deepEqual(p.due.map((d) => [d.title, d.on, d.amount, d.is]), [['Hollin Plumbing', '2026-12-27', 1800, 'due'], ['Gym', '2026-12-28', 3200, 'due']]);
  assert.deepEqual(p.rate, { day: 4022, days: 9, free: 36200, sure: true }); assert.equal(p.usual, 2800); assert.deepEqual(p.have, { amount: 61200 }); assert.deepEqual([p.aside, p.also, p.moved], [0, [], 0]); assert.deepEqual([p.days.length, p.days[0], p.days.at(-1)], [23, { on: '2026-11-30', left: 148000 }, { on: '2026-12-22', left: 41200 }]); assert.deepEqual(p.days[6]!.most, { title: 'Northside Cycles', amount: 19000 });
});
test('where it went: four sorts, and £24 less than usual on food', () => {
  const p = sum(TODAY, example()), s = p.sorts!; assert.deepEqual(s.map((x) => [x.id, x.label, x.out]), [['bills', 'Bills', 51200], ['food', 'Food', 28600], ['bikes', 'Bikes', 19000], ['home', 'Home', 8000]]); assert.deepEqual(s.map((x) => Math.round(x.out / p.out * 1000) / 1000), [.479, .268, .178, .075]);
  const f = s[1]!; assert.deepEqual([f.beside, f.count, f.days.length, f.days.at(-1), f.was!.name, f.was!.days.length, f.was!.days[21], f.pays[0]!.amount, f.pays[0]!.by, s[0]!.pays.at(-1)!.by, s[2]!.pays[0]!.by], [{ by: -2400, than: 'usual' }, 5, 22, 28600, 'November', 31, 33500, -3700, 'bank', 'bill', 'you']); assert.deepEqual(p.loose, []);
});
test('a cost: £120 is just about, and easy once they’re paid', () => {
  const p = sum(TODAY, example()); assert.deepEqual([10000, 12000, 20000, 40000].map((n) => tried(p, n)), [{ cost: 10000, day: 2911, is: 'easy', wait: false }, { cost: 12000, day: 2689, is: 'just', wait: true }, { cost: 20000, day: 1800, is: 'tight', wait: false }, { cost: 40000, day: 0, is: 'over', wait: false }]); assert.deepEqual(p.next, { free: 148000 - 56200, days: 29 });
  const all = costsFor(p); assert.deepEqual([all.length, all[0], all.at(-1), all[opensAt(p)]], [23, 500, 50000, 12000]);
});
test('what’s gone up, what’s ahead, and £115 from each of the next three paydays', () => {
  const p = sum(TODAY, example()); assert.deepEqual(Object.values(p.up), [{ by: 300, since: '2026-10-28', now: 3200 }]); assert.deepEqual(p.ahead.map((a) => [a.title, a.on, a.amount, a.is]), [['Bike insurance', '2027-03-14', 34000, 'yearly']]); assert.deepEqual([p.by!.each, p.by!.on, p.by!.tasks], [11500, ['2026-12-31', '2027-01-29', '2027-02-26'], []]);
  assert.deepEqual(p.year!.months.map((m) => [m.id, m.name, m.kept]), [['2026-09', 'September', -10500], ['2026-10', 'October', 7800], ['2026-11', 'November', 11200], ['2026-12', 'December', 41200]]); assert.deepEqual([p.year!.kept, p.year!.from, p.year!.sure], [8500, '2026-01', true]); assert.equal(p.offer, null);
});
