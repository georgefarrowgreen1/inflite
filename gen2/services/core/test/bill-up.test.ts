// A bill that's gone up (or down) is still that bill: a statement with it at another amount pays it, and one that was waiting from before comes free.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, NewItem } from '@inflite/contract'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { addDays, dayAt, nextDay } from '../src/views/when.ts';
import { ada, add, envWith, shared, tom } from './scene.ts';
globalThis.fetch = (async () => new Response('no', { status: 503 })) as typeof fetch;
type Line = [on: string, payee: string, pence: number];
const today = dayAt('Europe/London', Date.now()), D = (n: number) => addDays(today, n), all = (env: Env) => tester('core', handlers, env), pause = () => new Promise((r) => setTimeout(r, 3));
// (its first day is one that every month has, two months and a little ago, so that two have gone by and the third is still to come)
const back = D(-64), FIRST = Number(back.slice(8)) > 28 ? `${back.slice(0, 8)}28` : back, month = (d: string, n = 1): string => n ? month(nextDay({ every: 'month', interval: 1 }, FIRST, d)!, n - 1) : d, SECOND = month(FIRST), THIRD = month(FIRST, 2);
const csv = (rows: Line[]) => `Date,Description,Amount\n${rows.map(([d, p, a]) => `${d.split('-').reverse().join('/')},${p},${(a / 100).toFixed(2)}`).join('\n')}\n`;
const read = async (env: Env, rows: Line[], o: { who?: Actor; save?: boolean; account?: string } = {}) => { await pause(); return all(env).ok(o.who ?? ada, 'money.import', { body: { account: o.account ?? 'Joint', save: o.save ?? true, text: csv(rows) } }); };
const phone = (data = {}): NewItem => ({ type: 'money', title: 'Phone', data: { kind: 'bill', amount: -1500, currency: 'GBP', due: FIRST, payee: 'Hollin Phones', repeat: { every: 'month', interval: 1 }, ...data } }), at = (d: string, amount = -1800, payee = 'HOLLIN PHONES'): Line => [d, payee, amount];
const now = async (env: Env, id: string) => { const { item } = await all(env).ok(ada, 'items.get', { params: { id } }); assert.ok(item.type === 'money'); return item.data; };
const down = async (env: Env) => (await env.DB.prepare("SELECT all_day AS day, json_extract(data, '$.pays.on') AS on_, json_extract(data, '$.pays.bill') AS bill FROM items WHERE deleted IS NULL AND source = 'statement' AND json_extract(data, '$.pays') IS NOT NULL ORDER BY all_day").all<{ day: string; on_: string; bill: string }>()).results.map((r) => [r.day, r.on_, r.bill]);
const UP = [{ title: 'Phone', was: -1500, now: -1800, currency: 'GBP' }];

test('a bill that’s gone up is paid by what it came to, and its own amount stays', async () => {
  const env = envWith(), b = await add(env, ada, phone()); for (const save of [false, true]) { const r = await read(env, [at(FIRST)], { save }); assert.deepEqual([r.matched, r.changed], [1, UP], String(save)); }
  const d = await now(env, b.id); assert.deepEqual([d.due, d.amount, d.paid], [SECOND, -1500, undefined]); assert.deepEqual(await down(env), [[FIRST, FIRST, b.id]]); assert.equal((await all(env).ok(ada, 'journal.list', { query: { item: b.id } })).entries[0]!.say, 'Marked “Phone” paid: £18 left your Joint account');
  const same = envWith(); await add(same, ada, phone()); const exact = await read(same, [at(FIRST, -1500)]); assert.deepEqual([exact.matched, exact.changed], [1, []], 'one that hasn’t changed isn’t said to have');
  const less = envWith(); await add(less, ada, phone()); assert.deepEqual((await read(less, [at(addDays(FIRST, 2), -1200)])).changed, [{ ...UP[0]!, now: -1200 }], 'nor has it to be more');
});
test('two thirds more, another name, another way or another week isn’t that bill', async () => {
  for (const [why, line] of [['two thirds more', at(FIRST, -2500)], ['another name', at(FIRST, -1800, 'ALDER DENTAL')], ['money in', at(FIRST, 1800)], ['eight days late', at(addDays(FIRST, 8))], ['eight days early', at(addDays(FIRST, -8))]] as const) { const env = envWith(), b = await add(env, ada, phone()), r = await read(env, [line]); assert.deepEqual([r.matched, r.changed, (await now(env, b.id)).due], [0, [], FIRST], why); }
  const env = envWith(), b = await add(env, ada, phone({ repeat: undefined })); assert.equal((await read(env, [at(FIRST)])).matched, 0, 'nor one that doesn’t come round'); assert.equal((await now(env, b.id)).paid, undefined);
});
test('one that’s been waiting since before comes free with the next statement, and Undo puts all of it back', async () => {
  // (the first month's was read when nothing could pay it: as if the bill had been written down after)
  const env = envWith(); await read(env, [at(FIRST)], { account: 'Current' }); const b = await add(env, ada, phone()), r = await read(env, [at(SECOND)]); assert.deepEqual([r.fresh, r.matched, r.changed, r.passed], [1, 1, UP, []]); assert.equal((await now(env, b.id)).due, THIRD); assert.deepEqual(await down(env), [[FIRST, FIRST, b.id], [SECOND, SECOND, b.id]]);
  assert.equal((await all(env).ok(ada, 'journal.list', { query: { item: b.id } })).entries[0]!.say, 'Marked “Phone” paid: £18, 2 times left your Current account'); await pause();
  await all(env).ok(ada, 'journal.undo', { params: { id: r.journal! } }); assert.equal((await now(env, b.id)).due, FIRST); assert.deepEqual(await down(env), []); assert.equal((await all(env).ok(ada, 'money.get')).payments.length, 1, 'the one from before is still here'); const again = await read(env, [at(SECOND)]); assert.deepEqual([again.fresh, again.matched, (await now(env, b.id)).due], [1, 1, THIRD]);
});
test('it comes free with any statement, even with nothing new of that bill’s in it', async () => {
  const env = envWith(); await read(env, [at(FIRST)]); const b = await add(env, ada, phone()), r = await read(env, [[D(-1), 'Bakery', -320]], { account: 'Card' }); assert.deepEqual([r.matched, r.changed, (await now(env, b.id)).due], [1, UP, SECOND]); assert.equal((await read(env, [[D(-1), 'Bakery', -320]], { account: 'Card' })).matched, 0);
});
test('two that went up in one file are both paid, at the old amount and then the new one too, and the same file twice pays nothing more', async () => {
  for (const [first, second] of [[-1800, -1800], [-1500, -1800]] as const) { const env = envWith(), b = await add(env, ada, phone()), file = [at(FIRST, first), at(SECOND, second)], r = await read(env, file); assert.deepEqual([r.matched, r.changed, (await now(env, b.id)).due], [1, UP, THIRD], String(first)); const again = await read(env, file); assert.deepEqual([again.fresh, again.matched, again.changed, (await now(env, b.id)).due], [0, 0, [], THIRD]); }
});
test('a day gone by with nothing for it is passed over, where the file covers it', async () => {
  const env = envWith(), b = await add(env, ada, phone()), r = await read(env, [[addDays(FIRST, -12), 'Shop', -100], at(SECOND), [D(0), 'Shop', -100]]); assert.deepEqual([r.matched, r.passed, (await now(env, b.id)).due], [1, [{ title: 'Phone', days: [FIRST] }], THIRD]);
});
test('where two payments fit, or two bills do, nothing’s paid; but one that has its own payment isn’t in the way', async () => {
  const two = envWith(), a = await add(two, ada, phone()); assert.equal((await read(two, [at(FIRST), at(addDays(FIRST, 3), -1700)])).matched, 0); assert.equal((await now(two, a.id)).due, FIRST);
  const both = envWith(), b = await add(both, ada, phone()), c = await add(both, ada, { ...phone({ amount: -1600 }), title: 'Phone, Jo' } as NewItem); assert.equal((await read(both, [at(FIRST)])).matched, 0); assert.deepEqual([(await now(both, b.id)).due, (await now(both, c.id)).due], [FIRST, FIRST]);
  const r = await read(both, [at(addDays(FIRST, 1), -1600)]); assert.deepEqual([r.matched, r.changed, (await now(both, b.id)).due, (await now(both, c.id)).due], [2, UP, SECOND, SECOND], 'once the other has its own, this one can only be for the first');
  const sub = envWith(), d = await add(sub, ada, phone()); await add(sub, ada, phone({ kind: 'subscription', amount: -1700 })); assert.equal((await read(sub, [at(FIRST)])).matched, 0, 'nor where a subscription may be what it was for'); assert.equal((await now(sub, d.id)).due, FIRST);
});
test('a shared one is paid by whoever paid it, and the others owe their part of what was paid', async () => {
  const env = envWith(); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [tom, 'edit']]); const b = await add(env, ada, { ...phone({ split: ['acc_ada', 'acc_tom'] }), space: 'spc_home' } as NewItem), r = await read(env, [at(FIRST)], { who: tom }); assert.deepEqual([r.matched, r.changed], [1, UP]); const d = await now(env, b.id); assert.deepEqual([d.due, d.amount, d.owed], [SECOND, -1500, [{ who: 'acc_ada', to: 'acc_tom', amount: 900, on: FIRST }]]);
});
test('taken twice over, or given back and taken again, at the new amount: that one’s paid, and what it’s said to be is each that it was', async () => {
  for (const rows of [[at(FIRST), at(addDays(FIRST, 1))], [at(addDays(FIRST, -2)), at(addDays(FIRST, -1), 1800), at(FIRST)]]) { const env = envWith(), b = await add(env, ada, phone()), r = await read(env, rows); assert.deepEqual([r.matched, r.changed, (await now(env, b.id)).due], [1, UP, SECOND]); const again = await read(env, rows); assert.deepEqual([again.matched, (await now(env, b.id)).due], [0, SECOND], 'and the one that’s over never pays the next'); await read(env, [[D(-1), 'Bakery', -320]], { account: 'Card' }); assert.equal((await now(env, b.id)).due, SECOND); }
  const env = envWith(), b = await add(env, ada, phone()); await read(env, [at(FIRST, -1500), at(SECOND)]); assert.equal((await all(env).ok(ada, 'journal.list', { query: { item: b.id } })).entries[0]!.say, 'Marked “Phone” paid: £15 and £18 left your Joint account');
});
test('a later statement with the same balance in it is a later balance, and Undo makes it the earlier one', async () => {
  const env = envWith(), c = all(env), send = async (d: string, b = '900.00') => { await pause(); return c.ok(ada, 'money.import', { body: { account: 'Joint', save: true, text: `Date,Description,Amount,Balance\n${d.split('-').reverse().join('/')},Shop,-1.00,${b}\n` } }); }, as = async () => (await c.ok(ada, 'money.get')).accounts.map((a) => [a.balance, dayAt('Europe/London', Date.parse(a.asOf))]);
  await send(D(-30)); const r = await send(D(-2)); assert.deepEqual(await as(), [[90000, D(-2)]]); await c.ok(ada, 'journal.undo', { params: { id: r.journal! } }); assert.deepEqual(await as(), [[90000, D(-30)]]);
});
