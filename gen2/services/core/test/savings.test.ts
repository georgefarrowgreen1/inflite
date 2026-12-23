// What savings earn and when it's next paid, with the cases the app's copy is tested with too.
import test from 'node:test'; import assert from 'node:assert/strict';
import cases from '../../../tools/test/cases/income.json' with { type: 'json' };
import { bandsOf, interestOf, nextPaid } from '../src/views/savings.ts';
import { dayAt } from '../src/views/when.ts';

type D = Parameters<typeof interestOf>[0]; type P = Parameters<typeof nextPaid>[0];
for (const c of cases.interest) test(`interest: ${c.it}`, () => { const d = { amount: c.amount, interest: c.interest } as D, was = structuredClone(d); assert.equal(interestOf(d), c.year); assert.deepEqual(d, was, 'an estimate never touches the balance'); });
for (const c of cases.paid) test(`next paid: ${c.it}`, () => assert.equal(nextPaid(c.paid as P, c.today), c.next));
test('each rate is only for its own part of the balance', () => {
  const d = (amount: number): D => ({ amount, interest: { rate: 3.96, above: { limit: 500000, rate: .7 } } });
  assert.deepEqual(bandsOf(d(1000000)), [{ amount: 500000, rate: 3.96 }, { amount: 500000, rate: .7 }]); assert.deepEqual(bandsOf(d(100)), [{ amount: 100, rate: 3.96 }, { amount: 0, rate: .7 }]); assert.deepEqual(bandsOf({ amount: 100 }), []);
});
test('nothing says when it’s paid: no day is made up. Late on 30 June in London is 1 July', () => { assert.equal(nextPaid(undefined, '2026-11-09'), null); assert.equal(nextPaid({ on: '2026-07-01', every: 'once' }, dayAt('Europe/London', Date.UTC(2026, 5, 30, 23, 30))), '2026-07-01'); });
