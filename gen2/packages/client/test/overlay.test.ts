// What this device has changed, laid over what core last said about a day.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { Item } from '@inflite/contract'; import { overlay } from '../src/overlay.ts';

const late = (data: object, title = 'Renew the passport') => ({ id: 'itm_1', type: 'task', title, space: 'me', owner: 'acc_m', source: 'inflite', links: [], version: 1, created: '', updated: '', data: { due: '2026-12-20', ...data } }) as unknown as Item;
const day = { days: [{ date: '2026-12-21', zone: 'Europe/London', weather: null, moments: [{ id: 'itm_1', item: 'itm_1', type: 'task', slot: 'to-do', title: 'Renew the passport', detail: 'Was due yesterday', space: 'me', source: 'inflite', actions: [], past: false }] }], now: '', missing: [] };
const lines = (item: Item | null) => overlay('day.get', {}, day, new Map([['itm_1', { item, made: false, was: late({}) }]])).days[0]!.moments.map((m) => `${m.title}: ${m.detail}`);
test('what’s late stays on today when only its name is changed, and goes when it’s done, moved or removed', () => {
  assert.deepEqual(lines(late({}, 'Send off the passport')), ['Send off the passport: Was due yesterday']); assert.deepEqual(lines(late({ done: '2026-12-21T09:00:00Z' })), []); assert.deepEqual(lines(late({ due: '2026-12-24' })), []); assert.deepEqual(lines(null), []);
});
