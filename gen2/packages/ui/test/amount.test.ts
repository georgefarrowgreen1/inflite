// What's behind the parts in more/money.tsx: an amount as people write one, and a number a step at a time. What the field says it understood is
// what's kept, so both come from here.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { numberFrom, numberSaid, read, stepped, typedOf, type Amount } from '../src/more/amount.ts';

const pounds = { currency: 'GBP' }, each = { currency: 'GBP', price: true }, all = (of: typeof pounds, cases: [string, Amount, string?][]) => { for (const [typed, value, said] of cases) { const r = read(typed, of); assert.equal(r.value, value, `“${typed}”: ${r.why}`); if (said !== undefined) assert.equal(r.said, said, `“${typed}”`); assert.equal(!!r.why, value === 'unclear', `“${typed}” says why, or has no need to`); } };

test('an amount is taken as people write one', () => all(pounds, [
  ['£1,200', 120000, '£1,200'], ['52p', 52, '52p'], ['3.4k', 340000, '£3,400'], ['42.10', 4210, '£42.10'], ['42.1', 4210, '£42.10'], ['1200', 120000, '£1,200'], ['.5', 50, '50p'], ['5.', 500, '£5'], ['0', 0, '£0'], ['0.00', 0, '£0'], ['0p', 0, '£0'],
  [' £ 12 ', 1200, '£12'], ['12 £', 1200], ['12 GBP', 1200], ['gbp12.50', 1250], ['1 200', 120000], ['1\u00a0200.50', 120050], ['1,234,567.89', 123456789, '£1,234,567.89'], ['£1.2m', 120000000, '£1,200,000'], ['3 thousand', 300000], ['3.4K', 340000], ['1.2345k', 123450], ['1.23456k', 123456], ['5 pence', 5, '5p'], ['1p', 1, '1p'], ['120p', 120, '£1.20'], ['1,250p', 1250, '£12.50'], ['１２', 1200],
]));
test('a comma is what some keypads have for a point', () => all(pounds, [['3,50', 350, '£3.50'], ['3,5', 350], ['1,200', 120000], ['1.200,50', 120050], ['3,4k', 340000], ['1 200,50', 120050]]));
test('nothing written is nothing, and never nought', () => all(pounds, [['', null, ''], ['   ', null, '']]));
test('what can’t be told is never guessed at', () => {
  all(pounds, ['lots', '£', 'k', '1,2,3', '1,20,000', '1, 200', '1 200,300', '12.34.56', '1e5', '1.200', '42.105', '52.4p', '£52p', '0.52£p', '5kk', '4 2', 'NaN', '=1+1', '12/34', '1-2', '1.234567k'].map((t) => [t, 'unclear', '']));
  assert.match(read('lots', pounds).why, /number, like 42\.10/); assert.match(read('42.105', pounds).why, /^Two figures after the point at most, like 42\.10\.$/); assert.match(read('9'.repeat(20), pounds).why, /more than/);
  // (what's wrong is said of what was written: pence of pence, and thousandths of a thousand)
  assert.equal(read('52.4p', pounds).why, 'Write it in whole pence, like 52p.'); assert.equal(read('52.4c', { currency: 'EUR' }).why, 'Write it in whole cents, like 52c.'); assert.equal(read('1.234567k', pounds).why, 'Five figures after the point at most.'); assert.equal(read('1.123456789m', pounds).why, 'That has too many figures after the point.'); assert.equal(read('52.43219p', each).why, 'Four figures after the point at most.');
});
test('money that isn’t this money is said, not taken for it', () => {
  assert.deepEqual(read('$50', pounds), { value: 'unclear', said: '', why: 'This is in £, not $.' }); assert.equal(read('€50', { currency: 'USD' }).why, 'This is in $, not €.'); assert.equal(read('£1,200', { currency: 'EUR' }).why, 'This is in €, not £.'); assert.equal(read('52p', { currency: 'EUR' }).value, 'unclear'); assert.equal(read('50 usd', pounds).why, 'This is in £, not USD.');
});
test('it’s never less than nothing', () => { for (const t of ['-3', '−3', '£-3', '-£3', '(3)', '3-']) { const r = read(t, pounds); assert.equal(r.value, 'unclear', t); assert.match(r.why, /minus|number/, t); } assert.match(read('−£3', pounds).why, /without the minus/); });
test('each currency has its own small units', () => {
  assert.deepEqual(read('1500', { currency: 'JPY' }), { value: 1500, said: '¥1,500', why: '' }); assert.match(read('10.50', { currency: 'JPY' }).why, /whole number/); assert.equal(read('52c', { currency: 'USD' }).value, 52); assert.equal(read('52¢', { currency: 'USD' }).said, '$0.52'); assert.equal(read('50 kr', { currency: 'SEK' }).value, 5000); assert.equal(read('1.5k CHF', { currency: 'CHF' }).value, 150000);
  assert.equal(read('12', { currency: 'zzzz' }).value, 1200, 'one nobody knows has hundredths');
});
test('a price is in pounds, and may have parts of a penny', () => {
  all(each, [['9.14', 9.14, '£9.14'], ['914p', 9.14, '£9.14'], ['52.4p', .524, '52.4p'], ['914.25p', 9.1425, '£9.1425'], ['0.5', .5, '50p'], ['914', 914, '£914'], ['1.2k', 1200, '£1,200'], ['0.000001', .000001], ['0.0000001', 'unclear'], ['2,000,000,000', 'unclear']]); assert.match(read('0.0000001', each).why, /^Six figures/);
  assert.equal(read('190.555', { currency: 'USD', price: true }).said, '$190.555');
});
test('what’s given is written so that it reads back the same', () => {
  for (const [v, t] of [[120000, '1200'], [4210, '42.10'], [50, '0.50'], [5, '0.05'], [0, '0'], [null, ''], ['unclear', '']] as const) { assert.equal(typedOf(v, pounds), t); if (v !== 'unclear') assert.equal(read(t, pounds).value, v); }
  for (const [v, t] of [[9.14, '9.14'], [9.1, '9.10'], [.524, '0.524'], [914, '914'], [.1 + .2, '0.30']] as const) { assert.equal(typedOf(v, each), t); assert.ok(Math.abs(read(t, each).value as number - v) < 1e-9); }
  assert.equal(typedOf(1500, { currency: 'JPY' }), '1500'); for (let n = 1; n < 2_000_000; n = n * 3 + 7) assert.equal(read(typedOf(n, pounds), pounds).value, n);
});

test('a step goes to the next whole step, and stops at either end', () => {
  for (const [from, dir, step, to] of [[2, 1, 1, 3], [2, -1, 1, 1], [1, -1, 1, 1], [10, 1, 1, 10], [3.1, 1, .5, 3.5], [3.1, -1, .5, 3], [1.5, 1, 1, 2], [9.8, 1, .5, 10]] as const) assert.equal(stepped(from, dir, { step, min: 1, max: 10 }), to, `${from} ${dir > 0 ? 'up' : 'down'} by ${step}`);
  let n = 0; for (let i = 0; i < 100; i++) n = stepped(n, 1, { step: .1 }); assert.equal(n, 10, 'a hundred tenths are ten'); assert.equal(stepped(-.5, 1, { step: .5 }), 0); assert.equal(Object.is(stepped(-.5, 1, { step: .5 }), -0), false); assert.equal(stepped(1, 10, { step: 5, min: 1, max: 100 }), 50); assert.equal(stepped(5, -1, { step: 5, min: 1 }), 1);
});
test('a number is read as it’s written, and said back with a minus that looks like one', () => {
  for (const [t, n] of [['2', 2], ['1.5', 1.5], ['1,5', 1.5], ['1,000', 1000], ['3%', 3], ['-5', -5], ['−2.5 %', -2.5], ['3 parts', 3], ['1.23456', 1.2346], ['-', null], ['', null], ['.', null], ['two', null], ['1.2.3', null], ['3 apples', null]] as const) assert.equal(numberFrom(t, t.includes('part') || t.includes('apples') ? ['part', 'parts'] : '%'), n, `“${t}”`);
  assert.equal(numberSaid(-2.5), '−2.5'); assert.equal(numberSaid(1000), '1,000'); assert.equal(numberSaid(2, ['part', 'parts']), '2 parts'); assert.equal(numberSaid(1, ['part', 'parts']), '1 part'); assert.equal(numberSaid(3.1, '%'), '3.1%'); assert.equal(numberSaid(3, 'years'), '3 years');
  assert.equal(numberFrom(numberSaid(-1234.5, '%'), '%'), -1234.5);
});
