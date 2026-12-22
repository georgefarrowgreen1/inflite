// Whether the first generation is joined to this InFlite at all, asked in one place; and that what 2.5 keeps for someone is in
// their copy and goes when they do.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { FirstLook, Rest } from '@inflite/contract'; import { hashText, keep } from '@inflite/server'; import { testActor, testDb } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { joined, rejoined } from '../src/first.ts'; import { adoptable, connected } from '../src/gen1.ts'; import { join, migrations, who, world } from './support/people.ts';

const system = (account: string) => testActor({ account, via: 'system', access: '', fresh: false }), says = (env: Env, v: string) => env.DB.prepare("INSERT INTO settings (k, v, at) VALUES ('first', ?1, 1) ON CONFLICT (k) DO UPDATE SET v = ?1").bind(v).run();
test('it’s joined until somebody says otherwise, and then it’s as if it had never been bound', async () => {
  const { env } = world(); assert.equal(await joined(env, 0), env); await says(env, 'on'); assert.equal((await joined(env, 20e3)).GEN1, env.GEN1);
  await says(env, 'shut'); const shut = await joined(env, 40e3); assert.equal(shut.GEN1, undefined); assert.deepEqual([shut.DB, shut.KEEP_KEY, shut.GEN2_KEY], [env.DB, env.KEEP_KEY, env.GEN2_KEY], 'and everything else is as it was'); assert.ok(env.GEN1, 'what was given isn’t touched');
  await says(env, 'on'); assert.equal((await joined(env, 60e3)).GEN1, env.GEN1);
});
test('it’s asked once in ten seconds, and at once when it’s just been changed', async () => {
  const { env } = world(); let asked = 0; const db = env.DB, seen = { ...env, DB: { prepare: (s: string) => { asked++; return db.prepare(s); } } as unknown as D1Database };
  await joined(seen, 0); await says(env, 'shut'); assert.ok((await joined(seen, 9e3)).GEN1); assert.equal(asked, 1); rejoined(seen); assert.equal((await joined(seen, 9e3)).GEN1, undefined); assert.equal((await joined(seen, 18e3)).GEN1, undefined); assert.equal(asked, 2); assert.equal((await joined(seen, 20e3)).GEN1, undefined); assert.equal(asked, 3);
});
test('a database that can’t answer leaves it as it last was: stopped stays stopped, and joined stays joined', async () => {
  const { env } = world(); let broken = false; const db = env.DB, e = { ...env, DB: { prepare: (s: string) => { if (broken) return { first: async () => { throw new Error('D1_ERROR'); } }; return db.prepare(s); } } as unknown as D1Database };
  await says(env, 'shut'); broken = true; assert.ok((await joined(e, 0)).GEN1); broken = false; assert.equal((await joined(e, 1)).GEN1, undefined, 'one bad moment isn’t believed for ten seconds'); broken = true; assert.equal((await joined(e, 40e3)).GEN1, undefined);
});
test('with nothing bound, nothing’s asked', async () => { const env = { DB: { prepare() { throw new Error('asked'); } } } as unknown as Env; assert.equal(await joined(env), env); });
test('once it’s stopped, nothing here can ask it anything', async () => {
  const w = world(); assert.ok(connected(await joined(w.env, 0))); await says(w.env, 'shut'); const env = await joined(w.env, 20e3); assert.ok(!connected(env)); assert.equal(await adoptable(env, { cookie: 'x' }), null, 'nobody there is anybody here');
});

test('what’s put aside for someone, what their apps asked for and their ways back are in their copy, and go with them', async () => {
  const w = world(), maya = await join(w), tom = await join(w, 'Tom'), run = (sql: string, ...v: unknown[]) => w.db.prepare(sql).bind(...v).run();
  await run("INSERT INTO older (account, handle, pub, kept, at) VALUES (?, 'maya_example', 'pub1c', ?, 1)", maya.id, await keep(w.env.KEEP_KEY, 'older', maya.id, JSON.stringify({ salt: 's4lt', vault: 'v4ult', keys: [] })));
  await run("INSERT INTO old_keys (account, epoch, body, until) VALUES (?, 1, ?, 9)", maya.id, JSON.stringify({ box: 'b0x', sign: 's1gn', wraps: [{ id: 'was-a-passkey' }, { id: 'was-a-recovery-key', kind: 'recovery', proof: 'pr00f' }], sealed: [] })); await run("INSERT INTO uses VALUES (?, 'app_1', '2026-12-26', 'day.get', 3)", maya.id);
  await run("INSERT INTO backs (id, account, by, hash, stop, ready, created, expires) VALUES ('bk_1', ?, 'owner', ?, 'st0p', 1, 1, 2)", maya.id, await hashText('123456'));
  const copy = await w.t.ok(system(maya.id), 'identity.export') as Record<string, unknown>, text = JSON.stringify(copy); for (const s of ['maya_example', 'v4ult', 's4lt', 'was-a-passkey', 'was-a-recovery-key', '"route":"day.get","n":3', '"by":"owner"']) assert.ok(text.includes(s), s); for (const s of ['st0p', 'bk_1', 'pr00f', await hashText('123456'), 'k1.']) assert.ok(!text.includes(s), `${s} is a way in, or locked with a key of ours`);
  const none = await w.t.ok(system(tom.id), 'identity.export') as Record<string, unknown>; assert.deepEqual([none.earlierKeys, none.uses, none.waysBack, none.older], [[], [], [], null]);
  await run("UPDATE older SET kept = 'k1.bad.bad' WHERE account = ?", maya.id); assert.deepEqual((await w.t.ok(system(maya.id), 'identity.export') as { older: unknown }).older, { name: 'maya_example', publicKey: 'pub1c', brought: '1970-01-01T00:00:00.001Z', locked: null }, 'one that won’t open doesn’t keep the rest from them');
  await w.t.ok(system(maya.id), 'identity.remove'); for (const t of ['older', 'old_keys', 'uses', 'backs']) assert.equal(await w.row(`SELECT * FROM ${t}`), null, t);
});
test('a way back has to be one of three kinds, and one to an address nobody has belongs to nobody', async () => {
  const db = testDb(migrations), add = (by: string) => db.prepare("INSERT INTO backs (id, account, by, hash, ready, created, expires) VALUES (?1, NULL, ?1, 'h', 1, 1, 2)").bind(by).run(); for (const by of ['self', 'owner', 'key']) await add(by); await assert.rejects(add('friend'));
});
test('what isn’t here yet says so, and changes nothing', async () => {
  const w = world(), p = await join(w), a = { ...await who(w, p), role: 'owner' as const, fresh: true }, was = JSON.stringify((await w.db.prepare('SELECT * FROM accounts').all()).results), Z = 'Europe/London', b64 = 'x'.repeat(8);
  for (const [n, o, by] of [['signin.code', { body: { email: 'maya@home.example' } }, null], ['signin.back', { params: { id: 'bk_1' }, body: { code: '123456', device: 'x', zone: Z } }, null], ['signin.stop', { params: { id: 'bk_1' }, body: { stop: 'x'.repeat(24) } }, null], ['people.all', {}, a], ['people.end', { params: { id: p.id } }, a], ['people.remove', { params: { id: p.id }, body: { sure: true } }, a],
    ['letter.list', {}, a], ['first.bring', {}, a], ['keys.earlier', {}, a], ['keys.join', { body: { epoch: 1, was: { name: 'was', iv: b64, box: b64, epoch: 2 }, proofs: { now: b64, then: b64 } } }, a], ['identity.older', {}, system(p.id)], ['identity.join', { body: { to: 'shut' } }, system(p.id)], ['letter.take', { body: { name: 'Ada', email: 'ada@home.example', words: 'Hello', from: 'x' } }, system(p.id)]] as const) {
    const r = await w.t.call(by, n, o as never); assert.ok(!r.ok && r.error.code === 'cannot' && /can’t do that yet/.test(r.error.message), n);
  }
  assert.equal(JSON.stringify((await w.db.prepare('SELECT * FROM accounts').all()).results), was);
});
test('only whoever runs InFlite is shown its people, and nobody is asked the inside questions', async () => {
  const w = world(), a = await who(w, await join(w)); for (const n of ['people.all', 'letter.list', 'first.bring'] as const) { const r = await w.t.call(a, n, {}); assert.ok(!r.ok && r.error.code === 'not_allowed', n); }
  for (const [n, body] of [['identity.older'], ['identity.join', { to: 'shut' }], ['identity.help', { account: a.account, bare: true }], ['letter.take', { name: 'Ada', email: 'ada@home.example', words: 'Hello', from: 'x' }], ['access.used', { access: 'app_1', route: 'day.get' }]] as const) { const r = await w.t.call({ ...a, role: 'owner', fresh: true }, n, { body } as never); assert.ok(!r.ok && r.error.code === 'not_found', n); }
});
test('whatever a service says still needs the first InFlite, the owner’s page can show', () => {
  const r = Rest.parse({ what: 'w'.repeat(40), say: 'One person has no way back in but the first InFlite.', n: 1, stops: 'shut' }); assert.ok(FirstLook.safeParse({ join: 'on', can: false, move: true, left: [{ part: r.what, say: r.say, n: r.n }], waiting: { found: 0, brought: 0, stuck: [] } }).success);
});
