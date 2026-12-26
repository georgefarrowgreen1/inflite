// What was written here about investments, for someone gone back to the older InFlite: each in a line, and all of it in a spreadsheet.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { linesOf, sheetOf, type Aside } from '../src/screens/money/aside.ts'; import { csv } from '../src/screens/money/earn.ts';

const none = { added: [], changed: [], removed: [], fields: [] }, jar: Aside = { ...none, id: 'itm_b', title: '=Savings, "rainy"', fields: ['interest', 'held'] };
const apple: Aside = { ...none, id: 'itm_a', title: 'Apple', quoted: 'USD', added: [{ id: 'b2', on: '2027-01-08', units: -2, price: 200 }, { id: 'b1', on: '2027-01-04', units: 10, price: 188.5 }], changed: [{ id: 'b0', on: '2026-11-02', times: 4 }], removed: [{ id: 'b9', on: '2026-10-01', units: 6 }], fields: ['alerts'] };
test('each in the words Money has for it, the first of them first', () => {
  assert.deepEqual(linesOf(apple, '2027-01-12'), ['Bought 10 at $188.50 on 4 January', 'Sold 2 at $200 on 8 January', 'Split 4 for 1 on 2 November, changed here', 'Bought 6 on 1 October, taken off here', 'Its price alerts, as you have them here']); assert.deepEqual(linesOf(jar, '2027-01-12'), ['Its interest and what it’s held in, as you have them here']);
});
test('what it’s sold in isn’t known, so no number of it is called pounds', () => {
  const { quoted: _, ...bare } = apple; assert.deepEqual(linesOf(bare, '2027-01-12').slice(0, 2), ['Bought 10 at 188.5 on 4 January', 'Sold 2 at 200 on 8 January']); assert.deepEqual(sheetOf([bare])[1]!.slice(4, 6), [188.5, null]);
});
test('and all of it is in the spreadsheet, a line each', () => {
  const rows = sheetOf([apple, jar]); assert.equal(rows.length, 7); assert.ok(rows.every((r) => r.length === rows[0]!.length)); assert.deepEqual(rows[1], ['2027-01-04', 'Apple', 'Bought', 10, 188.5, 'USD', 'Written here']); assert.deepEqual(rows[2], ['2027-01-08', 'Apple', 'Sold', 2, 200, 'USD', 'Written here']); assert.deepEqual(rows[3], ['2026-11-02', 'Apple', 'Split, each one becoming 4', null, null, 'USD', 'Changed here']); assert.deepEqual(rows[4]!.slice(3), [6, null, 'USD', 'Taken off here']);
  assert.ok(csv(rows).includes('"\'=Savings, ""rainy""",Its interest and what it’s held in'), 'a title is never a formula');
});
