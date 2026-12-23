// What's kept of a look: all of it or none, once, however many runs there are at a time.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { MIN } from '../src/env.ts'; import { shown } from '../src/list.ts'; import { add, save, seen, type Look, type Seen } from '../src/save.ts'; import { NOW, world } from './clock.ts';

const all = (down: string[] = []): Look[] => shown.map((p) => ({ part: p.id, state: down.includes(p.id) ? 'down' : 'fine', ms: down.includes(p.id) ? null : 80, why: null })), checks = async (db: D1Database) => (await db.prepare('SELECT at, sum(counted) AS counted, count(*) AS n FROM checks GROUP BY at ORDER BY at').all()).results;

test('two runs at once: one is kept', async () => {
  const { h, env, db } = world(); const none = await seen(db); assert.deepEqual((await Promise.all([save(env, none, all(), NOW, true), save(env, none, all(['chat']), NOW + 1, true)])).sort(), [false, true]); assert.equal((await checks(db)).length, 1); assert.equal(await db.prepare("SELECT n FROM days WHERE part = 'mail'").first('n'), 1);
  // (and where each would open one, there's one, told of once)
  const was = await seen(db), first = Math.max(...was.map((s) => s.at)); await save(env, was, all(['chat']), first + 5 * MIN, true); const bad = await seen(db); assert.deepEqual((await Promise.all([1, 2].map((s) => save(env, bad, all(['chat']), first + 6 * MIN + s, false)))).sort(), [false, true]); assert.deepEqual([await h.count('incidents'), await h.count('updates'), await h.count('tell')], [1, 1, 3]);
});
test('one that took so long that another has been and gone is dropped, and so is the same look again', async () => { const { env, db } = world(), was = await seen(db); assert.equal(await save(env, was, all(), NOW + MIN, true), true); assert.equal(await save(env, was, all(['chat']), NOW, true), false); const now = await seen(db); assert.equal(await save(env, now, all(['chat']), NOW + MIN, true), false); assert.equal(await save(env, now, all(['chat']), NOW, true), false); assert.ok((await seen(db)).every((s: Seen) => s.state === 'fine')); });
test('a part that’s taken off the list while it was the last looked at doesn’t stop the clock', async () => { const { h, env, db } = world(); await h.tick(); await db.prepare("INSERT INTO parts (part, state, at, bad) VALUES ('gone', 2, ?1, 9)").bind(NOW + 4 * MIN).run(); await h.pass(5); assert.equal((await checks(db)).length, 2); assert.equal(await save(env, await seen(db), all(), NOW + 6 * MIN, false), true); });
test('looks between the fives aren’t counted, but are kept', async () => {
  const { h, db } = world(); await h.tick(); h.down.add('chat'); await h.pass(9); const at = await checks(db); assert.deepEqual(at.map((c) => [((c.at as number) - NOW) / MIN, (c.counted as number) > 0]), [[0, true], [5, true], [6, false], [7, false], [8, false], [9, false]]); assert.deepEqual(at.map((c) => c.n), [shown.length, shown.length, 1, 1, 1, 1]); assert.deepEqual(await db.prepare("SELECT n, down FROM days WHERE part = 'chat'").first(), { n: 2, down: 1 });
});
test('an incident can’t open without a row in `tell`, nor close', async () => {
  const { h, env, db } = world(); await h.tick(); h.down.add('chat'); await h.pass(5); const was = await seen(db), real = db.batch.bind(db), rows = async () => [await h.count('incidents'), await h.count('updates'), await h.count('tell'), await h.count('checks')];
  // (the last thing in the batch goes wrong, after everything else has been written)
  const before = await rows(); db.batch = (x: D1PreparedStatement[]) => real(x.length > 2 ? [...x, db.prepare('INSERT INTO nowhere VALUES (1)')] : x) as never; await assert.rejects(save(env, was, all(['chat']), NOW + 6 * MIN, false), /nowhere/); assert.deepEqual(await rows(), before); db.batch = real as never; assert.equal(await save(env, was, all(['chat']), NOW + 6 * MIN, false), true);
  const { results } = await db.prepare('SELECT way, note FROM tell ORDER BY way').all<{ way: string; note: string }>(); assert.deepEqual(results.map((r) => r.way), ['email', 'own', 'subs']); assert.equal((JSON.parse(results[0]!.note) as { title: string }).title, 'Chat isn’t working');
});
test('what the owner says meanwhile isn’t written over: that look’s dropped, and the next one knows', async () => {
  const { h, env, db } = world(); await h.tick(); h.down.add('chat'); await h.pass(6); h.down.clear(); await h.pass(1); const was = await seen(db), [x] = await h.incidents(), real = db.batch.bind(db); let once = true;
  db.batch = (async (all: D1PreparedStatement[]) => { if (all.length > 2 && once) { once = false; await add(db, x!.id, { at: h.now(), kind: 'found', words: 'A disk was full.', own: true }).run(); } return real(all); }) as never;
  assert.equal(await save(env, was, all(), h.now() + 1, false), false); assert.equal((await h.incidents())[0]!.ended, null); assert.equal(await save(env, was, all(), h.now() + 2, false), true); assert.deepEqual((await h.incidents())[0]!.updates.map((u) => u.kind), ['over', 'found', 'spotted']);
});
test('why a look was bad is kept for the owner’s log, and nothing of it is in what’s told', async () => { const { h, db } = world(); await h.tick(); h.down.add('x-strava'); await h.pass(6); assert.equal((await seen(db)).find((s) => s.part === 'x-strava')!.why, 'HTTP 503'); assert.doesNotMatch(JSON.stringify([h.mails, await h.incidents()]), /HTTP|\b503\b/); });
