// What's kept of an answer, so that a write sent twice is done once: never what it gave the front door alone.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Handlers } from '../src/handle.ts'; import { ONCE_TABLE } from '../src/once.ts'; import { testActor, testDb, tester } from '../src/testing.ts';
test('a letter’s code, and a space to be let in to, aren’t kept with the answer, and it’s the same otherwise', async () => {
  const db = testDb(); await db.exec(ONCE_TABLE); let n = 0;
  const t = tester('identity', { 'invite.accept': async () => { n++; return { space: { name: 'Home', kind: 'household' }, already: false, enter: { space: 'spc_home', role: 'edit', by: 'acc_tom' } }; }, 'email.change': async () => { n++; return { to: 'maya@home.example', expires: '2026-12-23T09:30:00.000Z', post: { to: 'maya@home.example', kind: 'email-code', values: { code: '271828' } } }; } } as unknown as Handlers<'identity', { DB: D1Database }>, { DB: db }), a = testActor();
  const accept = () => t.ok(a, 'invite.accept', { body: { code: 'a-code-of-theirs' }, key: 'once-1' }), change = () => t.ok(a, 'email.change', { body: { email: 'maya@home.example' }, key: 'once-2' });
  assert.ok((await accept()).enter); assert.equal((await change()).post!.values.code, '271828'); assert.doesNotMatch(JSON.stringify((await db.prepare('SELECT * FROM once').all()).results), /271828|spc_home/);
  assert.deepEqual(await accept(), { space: { name: 'Home', kind: 'household' }, already: false }); assert.deepEqual(await change(), { to: 'maya@home.example', expires: '2026-12-23T09:30:00.000Z' }); assert.equal(n, 2);
});
