// What a device still had for the first InFlite, sent after someone's diary has moved here: it goes there, and comes here at once as something late.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { LeftThing } from '@inflite/contract';
import { moving } from './older.ts';

const hex = (n: number) => n.toString(16).padStart(32, '0');
test('sent after their diary has moved, it’s here in seconds and only once, and nothing goes back', async () => {
  const x = await moving(); await x.visit(); await x.pass(2000); assert.deepEqual(new Set(Object.values(await x.states())), new Set(['moved'])); const other = x.w.env.GEN1!, had = new Set<string>();
  x.w.env.GEN1 = { fetch: async (r, init) => {
    const path = new URL(typeof r === 'string' ? r : r.url).pathname, b = init?.body ? JSON.parse(String(init.body)) as Record<string, never> & { operationId: string; id: string; title: string; dueAt: number; value: { title: string } } : null; if (!b?.operationId) return other.fetch(r, init);
    const record = path.endsWith('record'), ref = record ? b.id : hex(77); if (!had.has(b.operationId)) { had.add(b.operationId); if (record) x.old.edit('gen1-notes', ref, { title: b.value.title }); else x.old.edit('gen1-reminders', ref, { title: b.title, due: b.dueAt, on: true }); }
    return Response.json({ [record ? 'record' : 'action']: { id: ref, version: 1, updatedAt: x.w.now() } });
  } };
  const things: LeftThing[] = [{ as: 'record', key: hex(1), kind: 'notes', id: hex(5), version: 0, value: { title: 'written on the train', text: '', checklist: [], links: [] }, deleted: false }, { as: 'action', key: hex(2), make: true, action: null, version: null, body: { title: 'collect the bike', notes: '', dueAt: x.w.now() + 864e5, notify: true } }];
  for (let turn = 0; turn < 2; turn++) { const { done } = await x.w.t.ok(x.ada(), 'left.send', { body: { things } }); assert.ok(done.every((d) => d.state === 'sent' || d.state === 'had'), JSON.stringify(done)); await x.pass(20e3); }
  for (const t of ['written on the train', 'collect the bike']) assert.equal(x.item(t).source, 'inflite', t); assert.equal((await x.part('gen1-notes')).late, 1); assert.deepEqual(x.journal, []); assert.deepEqual(x.old.asked('push'), []);
});
