// Events people were asked to by email that have changed: mail is told of each person's own, and only what was told is done with.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { world } from './stand.ts';

const now = (id: string, account: string, due = 5) => ({ id, account, due, gone: false, title: 'Ride', starts: '2026-12-22T09:30:00Z' });
test('each person’s go to mail as theirs, then they’re done with; one person’s that can’t be told holds up nobody else’s', async () => {
  let down = true; const waiting = [now('itm_a1', 'acc_ada'), now('itm_t1', 'acc_tom'), now('itm_a2', 'acc_ada')], moved: { who: string; ids: string[] }[] = [], error = console.error; console.error = () => {};
  const w = await world({ core: { 'asked.due': () => ({ items: waiting }), 'asked.told': (c) => { for (const i of (c.body as unknown as { items: { id: string; due: number }[] }).items) { const n = waiting.findIndex((x) => x.id === i.id && x.due === i.due); if (n >= 0) waiting.splice(n, 1); } return { ok: true }; } },
    mail: { 'mail.moved': (c) => { const who = c.actor!.account; if (down && who === 'acc_ada') throw new Error('down'); const { items } = c.body as unknown as { items: object[] }; assert.ok(items.every((i) => !('account' in i) && !('due' in i))); moved.push({ who, ids: items.map((i) => (i as { id: string }).id) }); return { ok: true }; } } });
  try { await w.env.JOBS.send({ do: 'asked' } as never); await w.pass(1000); assert.deepEqual(moved, [{ who: 'acc_tom', ids: ['itm_t1'] }]); assert.deepEqual(waiting.map((x) => x.id), ['itm_a1', 'itm_a2'], 'hers wait for the next look');
    down = false; await w.env.JOBS.send({ do: 'asked' } as never); await w.pass(1000); assert.deepEqual(moved.at(-1), { who: 'acc_ada', ids: ['itm_a1', 'itm_a2'] }); assert.deepEqual(waiting, []); } finally { console.error = error; }
});
