// Bills between people, in the app: the same sums as core's, and what's said of them and of what paid them before.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import cases from '../../tools/test/cases/shares.json' with { type: 'json' };
import * as core from '../../services/core/src/views/shares.ts'; import { paidPatch as corePatch } from '../../services/core/src/views/day.ts';
import { offSaid, paidSaid, placedSaid, sharesFrom, splitName } from '../src/screens/money/before.ts'; import { offOf, owedAfter, paidPatch, sharesOf } from '../src/screens/money/shares.ts'; import { newSaid, type Cash } from '../src/screens/money/sums.ts'; import { factsOf } from '../src/parts/facts.ts';
const cash = (data: object) => ({ id: 'itm_1', type: 'money', title: 'Water', data: { kind: 'bill', amount: -6000, currency: 'GBP', ...data } }) as unknown as Cash;

for (const c of cases) test(`who pays what: ${c.it}`, () => { assert.deepEqual(sharesOf(c.amount, c.who, c.shares).map((s) => s.amount), c.is); assert.equal(offOf(c.amount, c.who, c.shares), c.off); });
test('the app and core never differ about a bill, however it’s shared and whoever pays', () => {
  let seed = 5; const roll = (n: number) => (seed = seed * 48271 % 2147483647) % n; for (let i = 0; i < 3000; i++) {
    const split = ['a', 'b', 'c', 'd'].slice(0, 2 + roll(3)), amount = (roll(3) ? -1 : 1) * roll(roll(2) ? 90000 : 9), shares = split.filter(() => roll(3)).map((id) => roll(2) ? { id, amount: roll(Math.abs(amount) + 4) } : { id, parts: [1, 2, 3, .5, 1.1][roll(5)]! }), who = ['a', 'b', 'z'][roll(3)]!, i2 = cash({ amount, split, due: '2026-12-20', ...(shares.length ? { shares } : {}), ...(roll(2) ? { repeat: { every: 'month', interval: 1 } } : {}) });
    assert.deepEqual(sharesOf(amount, split, shares), core.sharesOf(amount, split, shares)); assert.deepEqual(owedAfter(i2, who, '2026-12-21'), core.owedAfter(i2.data, { who, on: '2026-12-21' }).owed ?? []); const now = Date.parse('2026-12-21T12:00:00Z'); assert.deepEqual(paidPatch(i2, who, '2026-12-21', now), corePatch(i2, '2026-12-20', now, 'last', { who, on: '2026-12-21' }));
  }
});
test('how it’s split is said in a few words', () => {
  const say = (shares?: object[], amount = -6000, split = ['a', 'b']) => splitName(cash({ amount, split, shares }).data); assert.equal(say(), 'Split evenly'); assert.equal(say([{ id: 'a', parts: 2 }]), 'Split 2 to 1'); assert.equal(say([{ id: 'a', parts: 2 }, { id: 'b', parts: 2 }]), 'Split evenly'); assert.equal(say([{ id: 'b', parts: 3 }], -6000, ['a', 'b', 'c']), 'Split 1 to 3 to 1'); assert.equal(say([{ id: 'b', parts: 3 }], -6000, ['a', 'b', 'c', 'd', 'e']), 'Split by parts');
  const both = [{ id: 'a', amount: 4500 }, { id: 'b', amount: 1500 }]; assert.equal(say(both), 'Split by amount'); assert.equal(say([both[0]!]), 'Split by amount'); assert.equal(say(both, -7200), 'Check who pays what'); assert.equal(offSaid(cash({ split: ['a', 'b'], shares: both }).data), '');
  assert.match(offSaid(cash({ amount: -7200, split: ['a', 'b'], shares: both }).data), /^£12 isn’t in anyone’s part\./); assert.match(offSaid(cash({ amount: -5000, split: ['a', 'b'], shares: both }).data), /^Their parts come to £10 more than it is\./);
});
test('a bill’s own page says how it’s split, and never that everyone pays the same when they don’t', () => {
  const said = (o: object) => factsOf({ ...cash({ amount: -6000, split: ['a', 'b'], ...o }), links: [] } as never, { zone: 'Europe/London', now: Date.parse('2026-12-21T10:00:00Z') }).find((f) => f.name === 'Shared by')?.text;
  assert.equal(said({}), '£30 each'); assert.equal(said({ shares: [{ id: 'a', parts: 2 }] }), 'split 2 to 1'); assert.equal(said({ shares: [{ id: 'a', amount: 4500 }] }), 'split by amount'); assert.equal(said({ shares: [{ id: 'a', amount: 4500 }, { id: 'b', amount: 1000 }] }), 'check who pays what'); assert.equal(said({ split: [] }), undefined);
});
test('money that comes in is from somebody, and what goes out is to them', () => {
  const said = (o: object) => factsOf({ ...cash({ payee: 'Acme', ...o }), links: [] } as never, { zone: 'Europe/London', now: Date.parse('2026-12-21T10:00:00Z') }).find((f) => f.text === 'Acme')?.name;
  assert.equal(said({}), 'To'); assert.equal(said({ amount: 6000 }), 'Comes from');
});
test('what’s new in a statement is said of one as of many', () => {
  assert.equal(newSaid(1, 2), 'One is new. 2 are here already and won’t be added again.'); assert.equal(newSaid(1200, 1), '1,200 are new. One is here already and won’t be added again.'); assert.equal(newSaid(3, 0), 'None of them are here yet.'); assert.equal(newSaid(1, 0), 'It isn’t here yet.');
});
test('while amounts are typed it says what’s still to place, and what’s too much', () => {
  const say = (...a: (number | undefined)[]) => placedSaid(-6000, 'GBP', a.map((amount, i) => ({ id: 'abc'[i]!, ...(amount === undefined ? {} : { amount }) })), (id) => ({ a: 'you', b: 'Tom', c: 'Ada' })[id]!);
  assert.deepEqual(say(4000, 800), { say: '£12 still to place', ok: false }); assert.deepEqual(say(4000, 2400), { say: '£4 too much', ok: false }); assert.deepEqual(say(4500, 1500), { say: 'That comes to £60.', ok: true }); assert.deepEqual(say(4000, undefined), { say: '£20 left, for Tom.', ok: true }); assert.deepEqual(say(4001, undefined, undefined), { say: '£19.99 left, shared by Tom and Ada.', ok: true });
  assert.deepEqual(say(6000, undefined), { say: 'That comes to £60, so Tom pays nothing.', ok: true }); assert.deepEqual(say(undefined, 6000), { say: 'That comes to £60, so you pay nothing.', ok: true }); assert.deepEqual(say(6100, undefined), { say: '£1 too much', ok: false }); assert.deepEqual(say(0, 6000), { say: 'That comes to £60.', ok: true });
  // (money that comes in is got, not paid)
  const got = cash({ amount: 9000, split: ['a', 'b'], shares: [{ id: 'a', amount: 3000 }, { id: 'b', amount: 4000 }] }).data; assert.equal(splitName(got), 'Check who gets what'); assert.match(offSaid(got), /everyone gets more in the same proportion\.$/); assert.equal(placedSaid(6000, 'GBP', [{ id: 'a', amount: 6000 }, { id: 'b' }], () => 'Tom').say, 'That comes to £60, so Tom gets nothing.');
});
test('only what isn’t even is kept', () => {
  const on = ['a', 'b']; assert.equal(sharesFrom('even', on, { a: 2 }, { a: 5 }), null); assert.equal(sharesFrom('parts', on, {}, {}), null); assert.equal(sharesFrom('parts', on, { a: 3, b: 3 }, {}), null); assert.deepEqual(sharesFrom('parts', on, { a: 2, z: 9 }, {}), [{ id: 'a', parts: 2 }, { id: 'b', parts: 1 }]); assert.equal(sharesFrom('amount', on, {}, { a: null, b: 'unclear' }), null); assert.deepEqual(sharesFrom('amount', on, {}, { a: 0, z: 4 }), [{ id: 'a', amount: 0 }]);
});
test('what it’s cost before is said from what was paid', () => {
  const k = (on: string, amount: number) => ({ on, payment: { data: { amount: -amount, currency: 'GBP' } } }), today = '2026-12-21', months = (n: number, cost: (i: number) => number) => Array.from({ length: n }, (_, i) => k(`${i < 12 ? 2026 : 2025}-${String(12 - i % 12).padStart(2, '0')}-01`, cost(i)));
  assert.equal(paidSaid([], today), ''); assert.equal(paidSaid([k('2026-12-01', 4200)], today), 'Paid once: £42, for 1 December.'); assert.equal(paidSaid(months(2, () => 4200), today), 'Paid twice, £42 each time.'); assert.equal(paidSaid(months(9, (i) => i ? 3800 : 4200), today), 'Paid 9 times. £42 last time, £38 on 1 April.'); assert.equal(paidSaid(months(14, (i) => i > 6 ? 3800 : 4200), today), 'Paid 14 times. £42 last time, £38 a year ago.');
});
