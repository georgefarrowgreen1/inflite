// A database that fails for a moment, and what's asked of it again.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { faultOf, reads, steady, steadied, together } from '../src/index.ts'; import { testDb } from '../src/testing.ts';

const D1 = (s: string) => new Error(`D1_ERROR: ${s}`), LOST = 'Network connection lost.', FULL = 'D1 DB is overloaded. Requests queued for too long.';
/** A real one that fails in turn with each of these before it does as it's asked, and how often it was asked. */
async function shaky(...fails: string[]) {
  const db = testDb(); await db.exec("CREATE TABLE notes (id TEXT PRIMARY KEY, words TEXT); INSERT INTO notes VALUES ('a', 'Oil'), ('b', 'Lamp')"); const asked: string[] = [], real = { prepare: db.prepare.bind(db), batch: db.batch.bind(db) };
  const next = (what: string) => { asked.push(what); const f = fails.shift(); if (f) throw D1(f); };
  const wrap = (s: D1PreparedStatement, sql: string): D1PreparedStatement => ({ s, bind: (...v: unknown[]) => wrap(s.bind(...v), sql), ...Object.fromEntries((['all', 'run', 'first', 'raw'] as const).map((k) => [k, async (...a: []) => { next(sql); return (s[k] as (...a: unknown[]) => unknown)(...a); }])) }) as unknown as D1PreparedStatement;
  return { asked, db: { ...db, prepare: (sql: string) => wrap(real.prepare(sql), sql), batch: async (all: { s: D1PreparedStatement }[]) => { next('batch'); return real.batch(all.map((x) => x.s)); } } as unknown as D1Database };
}
/** What was logged while it ran. */
async function logged(run: () => Promise<unknown>): Promise<string[]> { const was = console.warn, out: string[] = []; console.warn = (s: string) => { out.push(s); }; try { await run(); } finally { console.warn = was; } return out; }

test('a read that fails for a moment is asked again, and its answer is the answer', async () => {
  const w = await shaky(LOST, 'Internal error in D1 DB storage caused object to be reset.'), said = await logged(async () => { assert.deepEqual((await steady(w.db).prepare('SELECT words FROM notes WHERE id = ?1').bind('a').all()).results, [{ words: 'Oil' }]); });
  assert.equal(w.asked.length, 3); assert.deepEqual(said.map((s) => JSON.parse(s)), [{ where: 'database', d1: 'lost', again: 2 }]);
  for (const ask of [(d: D1Database) => d.prepare('SELECT words FROM notes ORDER BY id').first('words'), (d: D1Database) => d.prepare('SELECT words FROM notes ORDER BY id').raw().then((r) => (r as string[][])[0]![0]), (d: D1Database) => d.batch([d.prepare('SELECT words FROM notes ORDER BY id'), d.prepare('SELECT 1')]).then((r) => (r[0]!.results[0] as { words: string }).words)]) { const x = await shaky(LOST); await logged(async () => assert.equal(await ask(steady(x.db)), 'Oil')); assert.equal(x.asked.length, 2); }
});
test('it’s asked twice more at the most, and once more when it’s full', async () => {
  const w = await shaky(...Array.from({ length: 9 }, () => LOST)); await assert.rejects(steady(w.db).prepare('SELECT 1').all(), /connection lost/); assert.equal(w.asked.length, 3);
  const full = await shaky(FULL, FULL, FULL), from = Date.now(); await assert.rejects(steady(full.db).prepare('SELECT 1').all(), /overloaded/); assert.equal(full.asked.length, 2); assert.ok(Date.now() - from >= 390, 'and not at once');
});
test('nothing that writes is ever asked again', async () => {
  for (const sql of ["INSERT INTO notes VALUES ('c', 'x')", "UPDATE notes SET words = 'x'", 'DELETE FROM notes', "WITH n AS (SELECT 'c' AS id) INSERT INTO notes SELECT id, 'x' FROM n", "INSERT INTO notes VALUES ('d', 'x') RETURNING id"]) { const w = await shaky(LOST); await assert.rejects(steady(w.db).prepare(sql).run(), /connection lost/); assert.equal(w.asked.length, 1, sql); assert.equal(reads(sql), false); }
  const w = await shaky(LOST), d = steady(w.db); await assert.rejects(d.batch([d.prepare('SELECT 1'), d.prepare('DELETE FROM notes')]), /connection lost/); assert.equal(w.asked.length, 1); assert.equal((await d.prepare('SELECT count(*) AS n FROM notes').first('n')), 2);
  assert.ok(reads('\n  with a as (select 1) select * from a')); assert.ok(reads("SELECT replace(words, 'a', 'b') FROM notes")); assert.equal(reads('PRAGMA optimize'), false);
});
test('with nothing to change there’s nothing to ask: a database refuses an empty list', async () => {
  const { db, asked } = await shaky(), d = steady(db); await assert.rejects(testDb().batch([]), /No SQL statements/); assert.deepEqual([await d.batch([]), await together(d, [null, false]), await together(db, [])], [[], [], []]); assert.equal(asked.length, 0);
});
test('what would only fail again isn’t asked again', async () => { for (const s of ['D1 DB exceeded its CPU time limit and was reset.', 'no such table: things', 'too many SQL variables']) { const w = await shaky(s); await assert.rejects(steady(w.db).prepare('SELECT 1').all()); assert.equal(w.asked.length, 1, s); } });
test('when everything’s failing, only so many wait to ask again', async () => { const all = await Promise.all(Array.from({ length: 30 }, () => shaky(LOST, LOST, LOST))); await Promise.all(all.map((w) => assert.rejects(steady(w.db).prepare('SELECT 1').all()))); assert.equal(all.filter((w) => w.asked.length === 1).length, 10); });
test('the same database and the same service’s things are always the same ones', async () => {
  const { db } = await shaky(), env = { DB: db, KEY: 'k' }; assert.equal(steady(db), steady(db)); assert.equal(steady(steady(db)), steady(db)); const e = steadied(env); assert.equal(steadied(env), e); assert.equal(e.DB, steady(db)); assert.equal(e.KEY, 'k'); const none = { KEY: 'k' }; assert.equal(steadied(none), none);
});
test('the log says which kind of failure it was, in our own words and never in the message’s', () => {
  const of = (s: string) => faultOf(D1(s)).d1;
  assert.deepEqual([FULL, 'D1 DB is overloaded. Too many requests queued.', 'D1 DB storage operation exceeded timeout which caused object to be reset.', 'D1 DB exceeded its CPU time limit and was reset.', 'D1 DB reset because its code was updated.', 'Internal error while starting up D1 DB storage caused object to be reset.', 'Internal error in D1 DB storage caused object to be reset.', LOST, 'Cannot resolve D1 DB due to transient issue on remote node.', 'Replica disconnected from primary.', 'Can’t read from request stream because client disconnected.', 'Maya’s note'].map(of),
    ['overloaded', 'overloaded', 'timed out', 'too long', 'updated', 'starting', 'reset', 'lost', 'unreached', 'replica', 'left', 'other']);
  assert.doesNotMatch(JSON.stringify(faultOf(D1('Maya’s note'))), /Maya’s note/); assert.equal(faultOf(new Error(LOST)).d1, undefined, 'somebody else’s connection'); assert.equal(of('UNIQUE constraint failed: items.id: SQLITE_CONSTRAINT'), undefined);
});
