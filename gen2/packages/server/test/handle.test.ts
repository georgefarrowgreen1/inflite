import { test } from 'node:test'; import assert from 'node:assert/strict';
import { testActor, testDb, tester } from '../src/testing.ts'; import { ONCE_TABLE, faultOf, keep, reveal, same, type Handlers } from '../src/index.ts'; import { Refused } from '@inflite/contract';
const db = async () => { const d = testDb(); await d.exec(ONCE_TABLE); return d; };
const stub = (more: object) => more as unknown as Handlers<'core', { DB: D1Database }>;
test('the clock is at UTC, as a Worker’s is, wherever the tests are run', () => { assert.equal(process.env.TZ, 'UTC'); assert.equal(new Date(Date.UTC(2026, 6, 12)).getHours(), 0); });
test('a write sent twice with one key happens once and answers the same', async () => {
  let n = 0; const t = tester('core', stub({ 'plans.dismiss': async () => { n++; return { ok: true }; } }), { DB: await db() }), a = testActor(), go = { params: { id: 'pln_1' }, key: 'k1' };
  assert.deepEqual((await t.call(a, 'plans.dismiss', go)).ok, true); assert.equal((await t.call(a, 'plans.dismiss', go)).ok, true); assert.equal(n, 1);
  const other = await t.call(a, 'plans.dismiss', { params: { id: 'pln_2' }, key: 'k1' }); assert.equal(!other.ok && other.error.code, 'bad_request');
  assert.equal((await t.call(testActor({ account: 'acc_other' }), 'plans.dismiss', go)).ok, true); assert.equal(n, 2, 'another account’s key is its own');
});
test('a password typed to connect a service leaves no trace, and it’s still done once', async () => {
  let n = 0; const d = await db(), t = tester('live', { 'connections.start': async () => { n++; return { state: 'on' }; } } as unknown as Handlers<'live', { DB: D1Database }>, { DB: d }), a = testActor({ fresh: true }), go = (password: string, key: string, id = 'imap') => t.call(a, 'connections.start', { params: { id }, body: { fields: { email: 'ada@post.example', password } }, key }), hashes = async () => (await d.prepare('SELECT hash FROM once ORDER BY key').all<{ hash: string }>()).results.map((r) => r.hash);
  assert.equal((await go('one', 'k1')).ok, true); assert.equal((await go('two', 'k2')).ok, true); assert.equal(new Set(await hashes()).size, 1, 'the same, whatever was typed'); const again = await go('one', 'k1'); assert.equal(!again.ok && again.error.code, 'already_done'); assert.equal(n, 2);
  const other = await go('one', 'k1', 'icloud'); assert.equal(!other.ok && other.error.code, 'bad_request');
});
test('a write that fails may be tried again with the same key', async () => {
  let n = 0; const t = tester('core', stub({ 'plans.dismiss': async () => { if (!n++) throw new Refused('busy'); return { ok: true }; } }), { DB: await db() }), go = { params: { id: 'pln_1' }, key: 'k1' };
  assert.equal((await t.call(testActor(), 'plans.dismiss', go)).ok, false); assert.equal((await t.call(testActor(), 'plans.dismiss', go)).ok, true);
});
test('who may call: signed out, stale, guest, token without the scope, internal', async () => {
  const t = tester('core', stub({ 'plans.dismiss': async () => ({ ok: true }), 'spaces.remove': async () => ({ ok: true }), 'spaces.make': async () => ({}), 'day.get': async () => ({}), 'item.apply': async () => ({ added: 0, changed: 0, removed: 0 }) }), { DB: await db() });
  const code = async (a: Parameters<typeof t.call>[0], r: Parameters<typeof t.call>[1], x = {}) => { const y = await t.call(a, r, x); return y.ok ? 'ok' : y.error.code; };
  assert.equal(await code(null, 'plans.dismiss', { params: { id: 'pln_1' } }), 'signed_out');
  assert.equal(await code(testActor({ fresh: false }), 'spaces.remove', { params: { id: 'spc_1' } }), 'confirm');
  assert.equal(await code(testActor({ role: 'guest' }), 'spaces.make', { body: { name: 'x', kind: 'group' } }), 'not_allowed');
  assert.equal(await code(testActor({ via: 'token', scopes: ['mail:read'] }), 'day.get', { query: { from: '2026-12-21' } }), 'not_allowed');
  assert.equal(await code(testActor({ via: 'token', scopes: ['items:write'] }), 'plans.dismiss', { params: { id: 'pln_1' } }), 'not_allowed', 'a route with no scope is for sessions');
  const apply = { body: { connector: 'x', items: [], gone: [], cursor: null } }; assert.equal(await code(testActor(), 'item.apply', apply), 'not_found'); assert.equal(await code(testActor({ via: 'connector' }), 'item.apply', apply), 'ok');
});
test('what broke is logged without a word of what was being read', async () => {
  const said: string[] = [], was = console.error, t = tester('core', stub({ 'plans.dismiss': async () => { JSON.parse('Maya’s note about the clinic'); } }), { DB: await db() }); console.error = (...x: unknown[]) => { said.push(x.map((y) => typeof y === 'string' ? y : JSON.stringify(y)).join(' ')); };
  try { const r = await t.call(testActor(), 'plans.dismiss', { params: { id: 'pln_1' } }); assert.equal(!r.ok && r.error.code, 'broken'); } finally { console.error = was; }
  assert.equal(said.length, 1); assert.match(said[0]!, /SyntaxError/); assert.match(said[0]!, /handle\.test\.ts/); assert.doesNotMatch(said[0]!, /Maya|clinic/);
  assert.equal(faultOf(new Error('D1_ERROR: UNIQUE constraint failed: items.id: SQLITE_CONSTRAINT')).about, 'UNIQUE constraint failed: items.id'); assert.deepEqual(faultOf(null), { name: 'Error' });
  const f = faultOf(new TypeError('Could not read:\n  at the clinic with Maya\n    at noon')); assert.doesNotMatch(JSON.stringify(f), /Maya|clinic|noon/, 'a message of several lines isn’t where it was'); assert.match(f.at![0]!, /handle\.test\.ts/);
});
test('what broke never reaches the answer', async () => { const t = tester('core', stub({ 'plans.dismiss': async () => { throw new Error('SELECT secret'); } }), { DB: await db() }), old = console.error; console.error = () => {}; const r = await t.call(testActor(), 'plans.dismiss', { params: { id: 'pln_1' } }); console.error = old; assert.ok(!r.ok); assert.doesNotMatch(JSON.stringify(r), /secret/); });
test('kept values open only for whose they are and what they’re for', async () => { const k = 'k'.repeat(40), v = await keep(k, 'strava', 'acc_1', 'tok'); assert.equal(await reveal(k, 'strava', 'acc_1', v), 'tok'); await assert.rejects(reveal(k, 'strava', 'acc_2', v)); await assert.rejects(reveal(k, 'garmin', 'acc_1', v)); await assert.rejects(keep('short', 'a', 'b', 'c')); assert.ok(same('abc', 'abc') && !same('abc', 'abd') && !same('abc', '') && !same('', 'a')); });
test('what changed is told once for each space and kind, and someone typing is never joined to it, or to someone else', async () => {
  const stubbed = (go: (touch: (space: string, kind?: 'items' | 'chat', seq?: number, soon?: { chat: string; who: string; typing: boolean }) => void) => void) => tester('core', stub({ 'plans.dismiss': async (c: { touch: Parameters<typeof go>[0] }) => { go(c.touch); return { ok: true }; } }), { DB: testDb() });
  const told = async (go: Parameters<typeof stubbed>[0]) => { const r = await stubbed(go).call(testActor(), 'plans.dismiss', { params: { id: 'pln_1' } }); assert.ok(r.ok); return JSON.parse(JSON.stringify(r.touched)); };
  const on = { chat: 'cht_1', who: 'acc_maya', typing: true }, off = { ...on, typing: false };
  assert.deepEqual(await told((touch) => { touch('acc_a', 'chat', 3); touch('acc_a', 'chat', 5); touch('acc_a', 'chat'); touch('acc_a'); }), [{ space: 'acc_a', kind: 'chat', seq: 5 }, { space: 'acc_a', kind: 'items' }]);
  assert.deepEqual(await told((touch) => { touch('acc_a', 'chat', 3); touch('acc_a', 'chat', undefined, on); touch('acc_a', 'chat', undefined, { ...on }); touch('acc_a', 'chat', undefined, { ...on, who: 'acc_tom' }); touch('acc_a', 'chat', undefined, off); touch('acc_a', 'chat', 4); }),
    [{ space: 'acc_a', kind: 'chat', seq: 4 }, { space: 'acc_a', kind: 'chat', soon: on }, { space: 'acc_a', kind: 'chat', soon: { ...on, who: 'acc_tom' } }, { space: 'acc_a', kind: 'chat', soon: off }]);
});
test('a change with a number and one without are told as two, and each still joins its own', async () => {
  const t = tester('core', stub({ 'plans.dismiss': async (c: { touch(space: string, kind?: 'items', seq?: number): void }) => { c.touch('acc_a', 'items', 4); c.touch('acc_a'); c.touch('acc_a', 'items', 7); c.touch('acc_a'); c.touch('acc_a', 'items', 5); c.touch('spc_b'); c.touch('spc_b', 'items', 2); return { ok: true }; } }), { DB: testDb() });
  const r = await t.call(testActor(), 'plans.dismiss', { params: { id: 'pln_1' } }); assert.ok(r.ok);
  assert.deepEqual(JSON.parse(JSON.stringify(r.touched)), [{ space: 'acc_a', kind: 'items', seq: 7 }, { space: 'acc_a', kind: 'items' }, { space: 'spc_b', kind: 'items' }, { space: 'spc_b', kind: 'items', seq: 2 }]);
});
test('a link to chat isn’t kept with the answers to be given again, because whoever has it may use it', async () => {
  let n = 0; const d = await db(), t = tester('chat', { 'chat.link': async () => { n++; return { url: 'https://2.inflite.ai/people/ask#a-code-that-is-shown-once', until: '2026-12-29T09:00:00Z' }; } } as unknown as Handlers<'chat', { DB: D1Database }>, { DB: d }), a = testActor();
  assert.equal((await t.call(a, 'chat.link', { key: 'k1' })).ok, true); const again = await t.call(a, 'chat.link', { key: 'k1' }); assert.equal(!again.ok && again.error.code, 'already_done'); assert.equal(n, 1);
  assert.doesNotMatch(JSON.stringify((await d.prepare('SELECT * FROM once').all()).results), /shown-once/);
});
