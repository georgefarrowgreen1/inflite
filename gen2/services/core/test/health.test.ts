// How core says it is: whether it can keep things, what's stuck, and how full it's getting. Never whose, or what.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { healthy } from '../src/health.ts'; import { ada, add, envWith } from './scene.ts';

const NOW = Date.parse('2026-12-22T14:20:00Z'), DAY = 864e5;
const stage = () => { let up = true; const env = envWith({ FILES: { head: async () => { if (!up) throw new Error('storage is down'); return null; } } as unknown as R2Bucket }), run = (sql: string, ...v: unknown[]) => env.DB.prepare(sql).bind(...v).run();
  return { env, run, down() { up = false; }, look: () => healthy(env, NOW), n: async (label: string) => (await healthy(env, NOW)).numbers.find((x) => x.label === label)?.n, stored: (key: string, size: number, gone: number | null = null) => run("INSERT INTO stored (key, account, size, mime, made, gone) VALUES (?1, 'acc_ada', ?2, 'text/plain', 1, ?3)", key, size, gone) }; };
const quietly = async <T>(f: () => Promise<T>) => { const was = console.error; console.error = () => {}; try { return await f(); } finally { console.error = was; } };

test('with nothing here yet it’s well, and only InFlite itself may ask', async () => {
  const s = stage(), core = tester('core', handlers, s.env), h = await core.ok(background(ada, 'system'), 'core.health'); assert.equal(h.ok, true); assert.deepEqual(h.jobs, []); assert.ok(h.numbers.length >= 7 && h.numbers.every((x) => x.n === 0)); for (const x of h.numbers) assert.ok(x.label.length <= 80);
  const r = await core.call(ada, 'core.health'); assert.ok(!r.ok && r.error.code === 'not_found');
});
test('it counts what’s kept and what’s on its way, and says nothing of whose it is', async () => {
  const s = stage(); await add(s.env, ada, { type: 'event', title: 'Dinner with Maya', starts: '2026-12-23T19:00:00Z', data: {} }); await add(s.env, ada, { type: 'event', title: 'Lunch', allDay: '2026-12-24', data: {} }); await s.stored('files/a', 2.4e6); await s.stored('files/b', 1e6); await s.stored('files/c', 9e6, NOW - DAY);
  for (const [id, at] of [['o1', NOW - 60e3], ['o2', NOW - 2 * DAY]]) await s.run("INSERT INTO outbox (id, account, connector, item, did, version, due, at) VALUES (?1, 'acc_ada', 'caldav', ?1, 'changed', 1, ?2, ?2)", id, at);
  for (const [ref, state] of [['r1', 'stuck'], ['r2', 'copied']]) await s.run("INSERT INTO carried (account, area, ref, kind, state, at) VALUES ('acc_ada', 'files', ?1, 'file', ?2, 1)", ref, state);
  const h = await s.look(); assert.equal(h.ok, true); assert.deepEqual(h.numbers.map((x) => x.n), [2, 2, 3, 0, 2, 1, 1]); assert.doesNotMatch(JSON.stringify(h), /acc_|Ada|Maya|Dinner|files\//);
});
test('a store that isn’t answering, and deleted files that never go, aren’t well', async () => {
  const s = stage(); await s.stored('files/old', 5, NOW - 8 * DAY); assert.deepEqual((await s.look()).jobs, [{ name: 'Clearing deleted files', at: '2026-12-22T14:20:00.000Z', ok: false, say: 'Some deleted files should have been cleared days ago.' }]);
  s.down(); const h = await quietly(s.look); assert.equal(h.ok, false); assert.equal(h.jobs!.length, 2); assert.equal(h.jobs![0]!.say, 'Where files are kept isn’t answering.'); assert.equal(h.numbers.length, 7, 'and the numbers are still there');
});
test('a database over half full is said before it’s full', async () => {
  const s = stage(), all = s.env.DB.batch.bind(s.env.DB); let size = 8.4e6; s.env.DB.batch = (async (x: D1PreparedStatement[]) => (await all(x)).map((r) => ({ ...r, meta: { ...r.meta, size_after: size } }))) as typeof s.env.DB.batch;
  assert.equal(await s.n('Size of its database, in MB'), 8); assert.equal((await s.look()).ok, true); size = 5.1e9; assert.equal((await s.look()).jobs![0]!.say, 'The database for items is over half full.');
});
