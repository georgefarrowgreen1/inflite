// Which first-generation account was someone's, so that what it left on this device is found, and nobody else's is.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { testActor } from '@inflite/server/testing.ts';
import { join, who, world } from './support/people.ts';

test('someone’s own id there, and whether it can still be sent things: shut or gone, the id is the same', async () => {
  const w = world(), p = await join(w), tom = await join(w, 'Tom'), a = await who(w, p), row = (await w.db.prepare('SELECT gen1 FROM accounts WHERE id = ?').bind(p.id).first<{ gen1: string }>())!, set = (sql: string) => w.db.prepare(`UPDATE accounts SET ${sql} WHERE id = ?`).bind(p.id).run(), look = () => w.t.ok(a, 'left.look'); assert.ok(row.gen1);
  assert.deepEqual(await look(), { account: row.gen1, on: true }); assert.notEqual((await w.t.ok(await who(w, tom), 'left.look')).account, row.gen1); await set('gen1_shut = 1'); assert.deepEqual(await look(), { account: row.gen1, on: true }); await set('gen1_gone = 1'); assert.deepEqual(await look(), { account: row.gen1, on: false });
});
test('nobody there, and one that was asked for and never made: none', async () => {
  const w = world(), p = await join(w), a = await who(w, p); await w.db.prepare('UPDATE accounts SET gen1_wanted = 1 WHERE id = ?').bind(p.id).run(); assert.deepEqual(await w.t.ok(a, 'left.look'), { account: null, on: false }); await w.db.prepare('UPDATE accounts SET gen1_wanted = 0, gen1 = NULL WHERE id = ?').bind(p.id).run(); assert.deepEqual(await w.t.ok(a, 'left.look'), { account: null, on: false });
});
test('with no first generation joined on, the id is still told, and nothing can be sent', async () => {
  const w = world(), a = await who(w, await join(w)); w.env.GEN1 = undefined; const r = await w.t.ok(a, 'left.look'); assert.ok(r.account); assert.equal(r.on, false);
});
test('only the person themselves is told, or an app of theirs that may see their rides', async () => { const w = world(), p = await join(w), app = await w.t.ok(testActor({ account: p.id, via: 'token', scopes: ['rides:read'] }), 'left.look'); assert.ok(app.account); for (const x of [testActor({ account: p.id, role: 'guest' }), testActor({ account: p.id, via: 'token', scopes: ['items:read'] })]) assert.equal((await w.t.call(x, 'left.look')).ok, false); assert.equal((await w.t.raw(null, 'left.look')).status, 401); });
