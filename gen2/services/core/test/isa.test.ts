// What someone has paid into ISAs this tax year, and what a tax year allows.
import test from 'node:test'; import assert from 'node:assert/strict';
import type { ItemOf } from '@inflite/contract';
import { dividendAllowance, isaAllowance, isaOf } from '../src/views/isa.ts';
import { ada, add, addAll, envWith, shared, tom } from './scene.ts';
import type { NewItem } from '@inflite/contract';

type Cash = ItemOf<'money'>; const paid = (allDay: string, amount: number, category?: string, more: object = {}): NewItem => ({ type: 'money', title: 'Paid into your ISA', allDay, data: { kind: 'isa', amount, currency: 'GBP', ...(category ? { category } : {}) }, ...more } as NewItem);
test('an allowance is this year’s, or isn’t known: never last year’s for want of one', () => {
  assert.deepEqual([2013, 2014, 2015, 2016, 2017, 2025, 2026, 2027, 2090].map(isaAllowance), [null, 1500000, 1524000, 1524000, 2000000, 2000000, 2000000, null, null]);
  assert.deepEqual([2015, 2016, 2017, 2018, 2022, 2023, 2024, 2026, 2027].map(dividendAllowance), [null, 500000, 500000, 200000, 200000, 100000, 50000, 50000, null]);
});
test('5 April is last year’s and 6 April is this one’s; cash and shares, and all of it', async () => {
  const env = envWith(), all = await addAll(env, ada, [paid('2026-04-05', 900000, 'cash'), paid('2026-04-06', 100000, 'cash'), paid('2027-04-05', 250000, 'shares'), paid('2027-04-06', 700000, 'shares'), paid('2026-09-01', 5000)]) as Cash[];
  assert.deepEqual(isaOf(all, 'acc_ada', '2026-12-23'), { name: '2026–27', from: '2026-04-06', to: '2027-04-05', allowance: 2000000, paid: 355000, cash: 100000, shares: 250000 }, 'one that doesn’t say which is in the whole alone');
  assert.equal(isaOf(all, 'acc_ada', '2026-04-05')!.paid, 900000); const next = isaOf(all, 'acc_ada', '2027-04-06')!; assert.deepEqual([next.paid, next.name, next.allowance], [700000, '2027–28', null], 'a year whose allowance isn’t known still says what was paid');
  assert.equal(isaOf(all, 'acc_ada', '2028-04-06'), null, 'a new year starts with nothing said, which isn’t nought');
});
test('an allowance is one person’s: a housemate’s payment on something shared isn’t yours, and money taken out makes no more room', async () => {
  const env = envWith(); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [tom, 'edit']]);
  const his = await add(env, tom, paid('2026-05-01', 800000, 'cash', { space: 'spc_home' })), mine = await add(env, ada, paid('2026-05-02', 300000, 'cash', { space: 'spc_home' })), out = await add(env, ada, paid('2026-06-01', -100000, 'cash')), all = [his, mine, out] as Cash[];
  assert.equal(isaOf(all, 'acc_ada', '2026-12-23')!.paid, 300000); assert.equal(isaOf(all, 'acc_tom', '2026-12-23')!.paid, 800000); assert.equal(isaOf([his] as Cash[], 'acc_ada', '2026-12-23'), null);
});
test('nothing but an ISA payment is one: not a holding kept in an ISA, nor another country’s money', async () => {
  const env = envWith(), all = await addAll(env, ada, [{ type: 'money', title: 'Acme', allDay: '2026-05-01', data: { kind: 'holding', amount: 100, currency: 'GBP', held: 'isa' } }, { type: 'money', title: 'Roth', allDay: '2026-05-01', data: { kind: 'isa', amount: 100, currency: 'USD' } }]) as Cash[]; assert.equal(isaOf(all, 'acc_ada', '2026-12-23'), null);
  const nought = await add(env, ada, paid('2026-05-01', 0)); assert.equal(isaOf([nought as Cash], 'acc_ada', '2026-12-23')!.paid, 0, 'said to be nothing so far is something said');
});
