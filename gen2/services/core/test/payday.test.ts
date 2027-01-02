// What they've said of their pay is kept on one payment, and nobody's wage is said anywhere but in Money.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { NewItem } from '@inflite/contract'; import { tester } from '@inflite/server/testing.ts'; import { handlers } from '../src/handlers.ts'; import { addDays, dayAt } from '../src/views/when.ts'; import { ada, add, envWith } from './scene.ts';
globalThis.fetch = (async () => new Response('no', { status: 503 })) as typeof fetch;

test('once a payment’s marked as their pay, neither Today nor the morning’s notice says it, on the day it came or the next one’s', async () => {
  const today = dayAt('Europe/London', Date.now()), env = envWith(), c = tester('core', handlers, env); for (const [on, next] of [[today, addDays(today, 30)], [addDays(today, -30), today], [addDays(today, -29), addDays(today, 1)]] as const) await add(env, ada, { type: 'money', title: 'Alder Dental', allDay: on, data: { kind: 'income', amount: 148000, currency: 'GBP', payee: 'Alder Dental', payday: { is: 'month', next, at: new Date().toISOString() } } } as NewItem);
  const told = await c.ok({ ...ada, via: 'system' }, 'day.morning'), said = JSON.stringify([told, await c.ok(ada, 'day.get', { query: { from: today } })]); assert.doesNotMatch(said, /Alder|1,?480/); const { payments } = await c.ok(ada, 'money.get'); assert.equal(payments.length, 3); assert.ok(payments.every((p) => p.type === 'money' && p.data.payday?.is === 'month'), 'and Money has each with what was said of it');
});
