// This month, a day and a sort at a time (`month.by` in money.get): of every payment there is and not only the last sixty, each currency by itself, and only what whoever's asking may see.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, AnswerOf, NewItem } from '@inflite/contract'; import { routes } from '@inflite/contract'; import type { Handlers } from '@inflite/server';
import type { Env } from '../src/env.ts'; import { moneyViews } from '../src/views/money.ts'; import { ada, add, addAll, alter, ctx, envWith, maya, shared } from './scene.ts';
globalThis.fetch = (async () => new Response('no', { status: 503 })) as typeof fetch;

const NOON = '2026-12-22T12:00:00Z', on = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
/** As it's answered at a moment of the test's own. */
const money = async (env: Env, who: Actor = ada, now = NOON): Promise<AnswerOf<'money.get'>> => routes['money.get'].output.parse(JSON.parse(JSON.stringify(await (moneyViews as unknown as Pick<Handlers<'core', Env>, 'money.get'>)['money.get'](ctx(env, who, now) as never)))) as AnswerOf<'money.get'>;
const paid = (title: string, day: string, amount: number, data: object = {}): NewItem => ({ type: 'money', title, allDay: day, data: { kind: amount < 0 ? 'payment' : 'income', amount, currency: 'GBP', ...data } });
/** What has to be so of any answer: the days, the sorts and the month are the same payments, added up three ways. */
function adds(m: AnswerOf<'money.get'>): NonNullable<AnswerOf<'money.get'>['month']['by']> {
  const by = m.month.by!; assert.ok(by); for (const c of new Set(by.days.map((d) => d.currency))) { const its = by.days.filter((d) => d.currency === c), month = m.months.find((x) => x.month === by.month && x.currency === c)!, sum = (k: 'in' | 'out') => its.reduce((n, d) => n + d[k], 0); assert.deepEqual([sum('in'), sum('out')], [month.in, month.out], c); assert.ok(by.sorts.filter((s) => s.currency === c).reduce((n, s) => n + s.out, 0) <= month.out, 'more sorted than there was'); }
  assert.deepEqual([m.month.in, m.month.out], ['in', 'out'].map((k) => by.days.filter((d) => d.currency === m.month.currency).reduce((n, d) => n + d[k as 'in'], 0))); assert.deepEqual(by.days, by.days.toSorted((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : a.currency < b.currency ? -1 : 1)); assert.ok(by.days.every((d) => d.in >= 0 && d.out >= 0 && (d.in || d.out || !d.most))); return by;
}

test('a month of seventy payments is all there, by day and by sort, where the last sixty of them aren’t', async () => {
  const env = envWith(), all = Array.from({ length: 70 }, (_, i) => paid(`Shop ${i}`, on(1 + i % 20), -100 - i, { category: i % 2 ? 'Groceries' : 'Shopping' })), out = all.reduce((n, x) => n - (x.data as { amount: number }).amount, 0); await addAll(env, ada, [paid('Pay', on(1), 300000), ...all]);
  const m = await money(env), by = adds(m); assert.equal(m.payments.length, 60); assert.ok(m.payments.reduce((n, x) => n - Math.min(0, (x.data as { amount: number }).amount), 0) < out); assert.deepEqual([m.month.in, m.month.out, by.month, by.days.length], [300000, out, '2026-12', 20]);
  assert.deepEqual(by.sorts.map((s) => s.name), ['Groceries', 'Shopping']); assert.equal(by.sorts.reduce((n, s) => n + s.out, 0), out); assert.deepEqual(by.days[0]!.most, { title: 'Shop 60', amount: 160 }, 'the most that went out that day, by name'); assert.equal(by.days[0]!.in, 300000);
});
test('sixty, sixty-one, and none: it’s always all of the month, or an empty one', async () => {
  for (const n of [0, 1, 60, 61]) { const env = envWith(); if (n) await addAll(env, ada, Array.from({ length: n }, (_, i) => paid(`P${i}`, on(1 + i % 22), -101))); const m = await money(env), by = adds(m); assert.equal(by.days.reduce((x, d) => x + d.out, 0), n * 101); assert.equal(m.month.out, n * 101); assert.equal(m.month.currency, 'GBP'); if (!n) assert.deepEqual(by, { month: '2026-12', days: [], sorts: [] }); }
});
test('a refund came in: it takes nothing off what went out, nor off its sort', async () => {
  const env = envWith(); await addAll(env, ada, [paid('Coat', on(4), -9000, { category: 'Shopping' }), paid('Coat, sent back', on(4), 9000, { kind: 'payment', category: 'Shopping' }), paid('Boots', on(4), -9500, { category: 'Shopping' }), paid('Only a refund', on(6), 400, { kind: 'payment', category: 'Travel' })]);
  const by = adds(await money(env)); assert.deepEqual(by.days, [{ on: on(4), currency: 'GBP', in: 9000, out: 18500, most: { title: 'Boots', amount: 9500 } }, { on: on(6), currency: 'GBP', in: 400, out: 0 }]); assert.deepEqual(by.sorts, [{ name: 'Shopping', currency: 'GBP', out: 18500 }], 'a sort with nothing out isn’t one');
});
test('each currency is by itself, and two accounts are one month, as the month’s own sums have them', async () => {
  const env = envWith(); await addAll(env, ada, [paid('Tram', on(3), -300, { currency: 'EUR', category: 'Travel', account: 'Card' }), paid('Hotel', on(3), -20000, { currency: 'EUR', category: 'Travel', account: 'Card' }), paid('Bread', on(3), -250, { category: 'Groceries', account: 'Joint' }), paid('Milk', on(3), -150, { category: 'Groceries', account: 'Card' }), paid('Pay', on(2), 100000, { account: 'Joint' })]);
  const m = await money(env), by = adds(m); assert.deepEqual(by.days, [{ on: on(2), currency: 'GBP', in: 100000, out: 0 }, { on: on(3), currency: 'EUR', in: 0, out: 20300, most: { title: 'Hotel', amount: 20000 } }, { on: on(3), currency: 'GBP', in: 0, out: 400, most: { title: 'Bread', amount: 250 } }]);
  assert.deepEqual(by.sorts, [{ name: 'Travel', currency: 'EUR', out: 20300 }, { name: 'Groceries', currency: 'GBP', out: 400 }]); assert.deepEqual(m.month, { in: 100000, out: 400, currency: 'GBP', by });
});
test('with as many payments in one currency as in another, the month is in the first by its letters, whichever was paid in first', async () => {
  for (const [first, last] of [['GBP', 'EUR'], ['EUR', 'GBP']] as const) { const env = envWith(); await addAll(env, ada, [paid('One', on(1), first === 'EUR' ? -100 : -200, { currency: first }), paid('Two', on(2), last === 'EUR' ? -100 : -200, { currency: last })]); const m = await money(env); adds(m); assert.deepEqual([m.month.currency, m.month.out], ['EUR', 100], first); }
  const env = envWith(); await addAll(env, ada, [paid('One', on(1), -200), paid('Two', on(2), -300), paid('Three', on(2), -100, { currency: 'EUR' })]); assert.deepEqual((await money(env)).month.currency, 'GBP', 'and otherwise it’s whichever has the more');
});
test('what has no sort is in the days and isn’t called anything; spaces round one make no other of it', async () => {
  const env = envWith(); await addAll(env, ada, [paid('A', on(1), -100), paid('B', on(1), -200, { category: '  ' }), paid('C', on(1), -300, { category: 'Bills' }), paid('D', on(2), -400, { category: ' Bills ' })]); const by = adds(await money(env)); assert.deepEqual(by.sorts, [{ name: 'Bills', currency: 'GBP', out: 700 }]); assert.equal(by.days[0]!.out, 600);
});
test('the month begins and ends at midnight where they are', async () => {
  const env = envWith(); await addAll(env, ada, [paid('Last of November', '2026-11-30', -100), paid('First', on(1), -200), paid('Last', on(31), -300), paid('New year', '2027-01-01', -400)]);
  const at = async (now: string, zone = 'Europe/London') => { const by = adds(await money(env, { ...ada, zone }, now)); return [by.month, by.days.map((d) => d.out)]; };
  assert.deepEqual(await at('2026-11-30T23:59:59Z'), ['2026-11', [100]]); assert.deepEqual(await at('2026-12-01T00:00:00Z'), ['2026-12', [200, 300]]); assert.deepEqual(await at('2026-12-31T23:59:59Z'), ['2026-12', [200, 300]]); assert.deepEqual(await at('2027-01-01T00:00:00Z'), ['2027-01', [400]]);
  // (it's tomorrow there already, or not yet)
  assert.deepEqual(await at('2026-12-31T12:00:00Z', 'Pacific/Auckland'), ['2027-01', [400]]); assert.deepEqual(await at('2026-12-01T03:00:00Z', 'America/New_York'), ['2026-11', [100]]); assert.deepEqual(await at('2026-07-31T23:30:00Z'), ['2026-08', []], 'an hour on, in the summer');
});
test('only what they may see is in it: not somebody else’s, nor what’s been removed, nor a bill that isn’t a payment', async () => {
  const env = envWith(); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); await add(env, ada, paid('Ada’s own', on(5), -1111, { category: 'Private' })); await add(env, maya, { ...paid('For the house', on(5), -700, { category: 'House' }), space: 'spc_home' } as NewItem);
  await add(env, ada, { type: 'money', title: 'Gym', allDay: on(5), data: { kind: 'bill', amount: -3200, currency: 'GBP', due: on(5) } }); const gone = await add(env, ada, paid('Gone', on(5), -50)); await env.DB.prepare('UPDATE items SET deleted = 1 WHERE id = ?1').bind(gone.id).run();
  assert.deepEqual(adds(await money(env)).days, [{ on: on(5), currency: 'GBP', in: 0, out: 1811, most: { title: 'Ada’s own', amount: 1111 } }]); const hers = await money(env, maya); assert.deepEqual(adds(hers).days, [{ on: on(5), currency: 'GBP', in: 0, out: 700, most: { title: 'For the house', amount: 700 } }]); assert.doesNotMatch(JSON.stringify(hers), /Ada’s own|Private|1111/);
  // (an app that's only let into some of what they share hears of those, and their own)
  await shared(env, 'spc_club', 'Club', [[ada, 'owner'], [maya, 'edit']]); await add(env, maya, { ...paid('Club kit', on(5), -900, { category: 'Club' }), space: 'spc_club' } as NewItem); assert.equal((await money(env)).month.out, 2711); const app: Actor = { ...ada, via: 'app', spaces: ['spc_home'] } as Actor, its = await money(env, app); assert.deepEqual(adds(its).sorts.map((s) => s.name), ['Private', 'House']); assert.equal(its.month.out, 1811); assert.doesNotMatch(JSON.stringify(its), /Club/);
});
test('one that’s changed is told of as it is now', async () => {
  const env = envWith(), i = await add(env, ada, paid('Shoes', on(9), -5000)); assert.deepEqual(adds(await money(env)).sorts, []); await alter(env, ada, i.id, { version: 1, data: { category: 'Shopping', amount: -5500 } }); const by = adds(await money(env)); assert.deepEqual([by.sorts, by.days[0]!.most], [[{ name: 'Shopping', currency: 'GBP', out: 5500 }], { title: 'Shoes', amount: 5500 }]);
});
test('an answer from before there was any of it is still one', () => { const m = { in: 1, out: 2, currency: 'GBP' }, was = routes['money.get'].output.shape.month; assert.deepEqual(was.parse(m), m); });
