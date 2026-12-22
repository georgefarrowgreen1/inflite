// What this device has changed, laid over what core last said about a day.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { Item } from '@inflite/contract'; import { overlay } from '../src/overlay.ts';

const late = (data: object, title = 'Renew the passport') => ({ id: 'itm_1', type: 'task', title, space: 'me', owner: 'acc_m', source: 'inflite', links: [], version: 1, created: '', updated: '', data: { due: '2026-12-20', ...data } }) as unknown as Item;
const day = { days: [{ date: '2026-12-21', zone: 'Europe/London', weather: null, moments: [{ id: 'itm_1', item: 'itm_1', type: 'task', slot: 'to-do', title: 'Renew the passport', detail: 'Was due yesterday', space: 'me', source: 'inflite', actions: [], past: false }] }], now: '', missing: [] };
const lines = (item: Item | null) => overlay('day.get', {}, day, new Map([['itm_1', { item, made: false, was: late({}) }]])).days[0]!.moments.map((m) => `${m.title}: ${m.detail}`);
test('what’s late stays on today when only its name is changed, and goes when it’s done, moved or removed', () => {
  assert.deepEqual(lines(late({}, 'Send off the passport')), ['Send off the passport: Was due yesterday']); assert.deepEqual(lines(late({ done: '2026-12-21T09:00:00Z' })), []); assert.deepEqual(lines(late({ due: '2026-12-24' })), []); assert.deepEqual(lines(null), []);
});
test('what runs past midnight has no time of its own the next day, only when it ends, as core has it', () => {
  const choir = { id: 'itm_2', type: 'event', title: 'Choir', space: 'me', source: 'inflite', links: [], version: 1, starts: '2026-12-21T23:30:00Z', ends: '2026-12-22T00:30:00Z', data: {} } as unknown as Item, dates = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'], view = { days: dates.map((date) => ({ date, zone: 'Europe/London', weather: null, moments: [] })), now: '', missing: [] };
  const on = (item: Item) => (overlay('day.get', {}, view, new Map([['itm_2', { item, made: true }]])) as unknown as { days: { moments: { slot: string; detail?: string }[] }[] }).days.map((d) => d.moments.map((m) => [m.slot, m.detail]));
  assert.deepEqual(on(choir), [[], [['timed', undefined]], [['all-day', 'Until 00:30']], []]); assert.deepEqual(on({ ...choir, ends: '2026-12-23T00:00:00Z' } as Item), [[], [['timed', undefined]], [['all-day', undefined]], []], 'ending at midnight isn’t being on the next day');
});
