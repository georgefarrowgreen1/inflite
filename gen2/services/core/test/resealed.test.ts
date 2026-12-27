// A sealed note sealed again with a new account key: nothing the older key opens is left, and nothing brings it back.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { lockNote, newAccountKey } from '@inflite/crypto'; import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { ada, envWith } from './scene.ts';
test('sealing a note again with a newer key takes what the older one opened out of the history, and it can’t be put back', async () => {
  const env = envWith(), core = tester('core', handlers, env as never), id = 'itm_reseal0001', a = newAccountKey(), b = newAccountKey(), seal = (k: Uint8Array, e: number, body: string) => lockNote(k, e, { id, title: 'T', body }), one = await seal(a, 1, 'one'), two = await seal(a, 1, 'two'), three = await seal(b, 2, 'two'), four = await seal(b, 2, 'four');
  const change = (version: number, sealed: string) => core.call(ada, 'items.change', { params: { id }, body: { version, data: { sealed } } }), done = async (r: Awaited<ReturnType<typeof change>>) => { if (!r.ok) throw new Error(r.error.message); return r.body as { journal: string; item: { data: { sealed: string } } }; };
  await core.ok(ada, 'items.make', { body: { id, type: 'document', title: '', sealed: true, data: { kind: 'note', sealed: one } } }); await done(await change(1, two)); const r = await done(await change(2, three)), held = async () => JSON.stringify((await (env as unknown as { DB: D1Database }).DB.prepare('SELECT before, after, say FROM journal WHERE item = ?').bind(id).all()).results);
  for (const old of [one, two]) assert.ok(!(await held()).includes(old)); assert.match(await held(), /Sealed a note with your new key/); assert.ok(!(await core.call(ada, 'journal.undo', { params: { id: r.journal } })).ok);
  assert.equal((await core.call(ada, 'items.change', { params: { id }, body: { version: 3, data: { sealed: two } } })).ok, false, 'nor sealed with the older one again');
  // (and with the same key it's a change like any other, which can be undone)
  const n = await done(await change(3, four)); const u = await core.ok(ada, 'journal.undo', { params: { id: n.journal } }); assert.equal((u.item as unknown as { data: { sealed: string } }).data.sealed, three);
});
