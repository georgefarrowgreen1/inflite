// What's changed for each person: all of it, in order, nothing twice, and never less than it should be.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { ADA, all, group, MAYA, NOW, say, TOM, world } from './fakes.ts';
import { changes, drop, goneOf, markId, spread, tidyFeed, type Change } from '../src/feed.ts'; import { DAY } from '../src/env.ts';

const since = async (db: D1Database, a: string, n = 0, limit = 100) => { const x = await changes(db, a, n, limit); assert.equal(x.again, false); return x as { again: false; seq: number; more: boolean; rows: Change[] }; }, ids = (x: { rows: Change[] }) => x.rows.map((r) => `${r.kind} ${r.id}`);

test('each person has their own order, and a thing that changes again is said once, at its newest', async () => {
  const { DB } = await world(), both = { accounts: [MAYA, TOM] };
  await DB.batch([...spread(DB, 'chat', ['cht_1', 'cht_2', 'cht_1'], null, both), ...spread(DB, 'me', '', null, { accounts: [TOM] })]);
  assert.deepEqual(ids(await since(DB, MAYA)), ['chat cht_1', 'chat cht_2']); assert.deepEqual(ids(await since(DB, TOM)), ['chat cht_1', 'chat cht_2', 'me ']); assert.deepEqual(ids(await since(DB, ADA)), []);
  const was = (await since(DB, MAYA)).seq; await DB.batch(spread(DB, 'chat', 'cht_1', null, both)); const now = await since(DB, MAYA, was); assert.deepEqual(ids(now), ['chat cht_1']); assert.equal(now.seq, was + 1);
  assert.deepEqual(ids(await since(DB, MAYA)), ['chat cht_2', 'chat cht_1']); assert.deepEqual(ids(await since(DB, MAYA, now.seq)), []);
});
test('it comes a piece at a time, and where a piece ends is where the next starts', async () => {
  const { DB } = await world(); await DB.batch(spread(DB, 'said', Array.from({ length: 7 }, (_, i) => `msg_${i}`), 'cht_1', { accounts: [MAYA] })); const got: string[] = []; let at = 0, more = true, turns = 0;
  while (more) { const x = await since(DB, MAYA, at, 3); got.push(...ids(x)); ({ seq: at, more } = x); turns++; } assert.equal(turns, 3); assert.deepEqual(got, Array.from({ length: 7 }, (_, i) => `said msg_${i}`));
});
test('what someone loses sight of is said to have gone, its marks with it, and if it comes back only that is said', async () => {
  const { DB } = await world(), c = await group(DB, [MAYA, TOM]), m = await say(DB, c, MAYA, [TOM], NOW);
  await DB.batch([DB.prepare("INSERT INTO marks (msg, \"by\", chat, id, form, body, wraps, \"at\") VALUES (?1, ?2, ?3, 'mrk_1', 2, 'x', '{}', 1)").bind(m, TOM, c), ...spread(DB, 'mark', markId(m, TOM), c, { msg: m })]);
  assert.deepEqual(ids(await since(DB, TOM)), [`said ${m}`, `mark ${markId(m, TOM)}`]); await DB.batch(drop(DB, 'said', m, c, { accounts: [TOM] }, NOW));
  const x = await since(DB, TOM); assert.deepEqual(x.rows.map((r) => [r.kind, goneOf(r.id), r.chat]), [['out', { kind: 'said', id: m }, c]]); assert.equal((await since(DB, MAYA)).rows.length, 2, 'the other still has it');
  await DB.batch(spread(DB, 'said', m, c, { accounts: [TOM] })); assert.deepEqual(ids(await since(DB, TOM)), [`said ${m}`]);
});
test('whoever’s in a chat, or has a wrap, is who’s told', async () => {
  const { DB } = await world(), c = await group(DB, [MAYA, TOM, ADA]); await DB.prepare('UPDATE members SET left = ?2 WHERE account = ?1').bind(ADA, NOW).run(); await DB.batch(spread(DB, 'chat', c, c, { chat: c }));
  assert.deepEqual([(await since(DB, MAYA)).rows.length, (await since(DB, TOM)).rows.length, (await since(DB, ADA)).rows.length], [1, 1, 0]);
});
test('a device that’s too far behind, or ahead of what there is, starts afresh', async () => {
  const { DB } = await world(), just = { accounts: [MAYA] }; await DB.batch(drop(DB, 'ask', 'ask_1', null, just, NOW)); await DB.batch(spread(DB, 'chat', 'cht_1', null, just)); await DB.batch(drop(DB, 'ask', 'ask_2', null, just, NOW + 50 * DAY));
  await DB.batch(tidyFeed(DB, NOW + 89 * DAY)); assert.equal((await changes(DB, MAYA, 0, 10)).again, false); await DB.batch(tidyFeed(DB, NOW + 91 * DAY));
  assert.deepEqual(await changes(DB, MAYA, 0, 10), { again: true, seq: 3 }); assert.deepEqual(ids(await since(DB, MAYA, 1)), ['chat cht_1', 'out ask ask_2']); assert.equal((await changes(DB, MAYA, 99, 10)).again, true); assert.equal((await changes(DB, 'acc_nobody', 0, 10)).again, true);
  assert.equal((await changes(DB, TOM, 0, 10)).again, false, 'nobody else’s is touched');
});
test('no two rows of one person’s share a place, whatever’s done at once', async () => {
  const { DB } = await world(), c = await group(DB, [MAYA, TOM, ADA]); for (let i = 0; i < 20; i++) { const m = await say(DB, c, [MAYA, TOM, ADA][i % 3]!, [MAYA, TOM, ADA], NOW + i); if (i % 4 === 0) await DB.batch(drop(DB, 'said', m, c, { accounts: [TOM] }, NOW)); await DB.batch(spread(DB, 'chat', [c, 'cht_x'], c, { chat: c })); }
  for (const a of [MAYA, TOM, ADA]) { const r = await all<{ n: number; d: number; m: number }>(DB, 'SELECT count(*) n, count(DISTINCT seq) d, max(seq) m FROM feed WHERE account = ?1', a), [p] = await all<{ seq: number }>(DB, 'SELECT seq FROM people WHERE account = ?1', a); assert.equal(r[0]!.n, r[0]!.d); assert.equal(r[0]!.m, p!.seq); }
});
