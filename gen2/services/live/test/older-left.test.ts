// What live still needs the first one for, and what's kept for the tools.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { PARTS, stillThere } from '@inflite/contract'; import { movers } from '../src/moving.ts'; import { world as live } from './stand.ts';

const DAY = 864e5, AT = '2026-03-03T09:00:00Z', NOW = Date.parse(AT);
async function world() {
  const w = await live({ at: AT }), db = w.env.DB, us = { ...w.ada, account: 'acc_inflite', via: 'system' as const }, run = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(...v).run();
  // (as live has them from 2.4 on)
  if (!await db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'older_seen'").first()) await db.exec('CREATE TABLE left_devices (account TEXT NOT NULL, device TEXT NOT NULL, found INTEGER NOT NULL, sent INTEGER NOT NULL, kept INTEGER NOT NULL, waiting INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (account, device)) WITHOUT ROWID; CREATE TABLE older_seen (part TEXT PRIMARY KEY, n INTEGER NOT NULL, chose INTEGER NOT NULL DEFAULT 0, say TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;');
  return { ...w, run, us, asked: () => w.t.ok(us, 'live.older'), keep: (parts: unknown[]) => w.t.ok(us, 'older.keep', { body: { parts } }), seen: async () => (await db.prepare('SELECT * FROM older_seen ORDER BY part').all()).results,
    moves: (account: string, area: string, part: string, state: string, late = 0) => run("INSERT INTO moves (account, area, part, state, late, was, started) VALUES (?, ?, ?, ?, ?, '{\"keep\":1}', 1) ON CONFLICT (account, area, part) DO UPDATE SET state = excluded.state, late = excluded.late", account, area, part, state, late),
    joined: (account: string, id: string, o: { state?: string; read?: number; last?: number | null; fails?: number } = {}) => run('INSERT OR REPLACE INTO connections (account, id, state, read, last, fails, made) VALUES (?, ?, ?, ?, ?, ?, 1)', account, id, o.state ?? 'on', o.read ?? 3, o.last === undefined ? 5 : o.last, o.fails ?? 0) };
}
test('with nothing of anyone’s there, nothing’s left, and nothing late has come', async () => { const w = await world(); await w.joined('acc_ada', 'cloud'); assert.deepEqual(await w.asked(), { rest: [], asleep: 0, quiet: null, moves: false }); });
test('whether anything may be moved for anybody but whoever runs InFlite', async () => {
  const w = await world(); for (const [moves, may] of [['', false], ['fitness:owner', false], ['nothing:all', false], ['fitness:owner, files:ask', true], ['weather:all', true], ['weather:must', true], ['mail:must', false]] as const) { w.env.MOVES = moves; assert.equal((await w.asked()).moves, may, moves); }
});
test('things on their way, either way, stop both: each person once, however many parts', async () => {
  const w = await world(); await w.moves('acc_ada', 'diary', 'gen1-notes', 'moving'); await w.moves('acc_ada', 'files', 'files', 'returning'); for (const [i, s] of ['waiting', 'moved', 'back', 'stuck'].entries()) await w.moves('acc_tom', 'files', `p${i}`, s);
  assert.deepEqual((await w.asked()).rest, [{ what: 'moves', n: 1, stops: 'both', say: '1 person’s things are on their way.' }]); await w.moves('acc_tom', 'files', 'files', 'moving'); assert.equal((await w.asked()).rest[0]!.say, '2 people’s things are on their way.');
});
test('a connection to it that things still come by stops only stopping it', async () => {
  const w = await world(), left = async () => (await w.asked()).rest; await w.joined('acc_ada', 'gen1-notes'); await w.joined('acc_ada', 'gen1-people', { state: 'failing', fails: 4 });
  assert.deepEqual(await left(), [{ what: 'connections', n: 1, stops: 'shut', say: '1 person’s things still come from the older InFlite.' }]); await w.joined('acc_tom', 'gen1-day', { state: 'ending', read: 0 }); assert.equal((await left())[0]!.say, '2 people’s things still come from the older InFlite.');
  for (const id of ['gen1-notes', 'gen1-people']) await w.joined('acc_ada', id, { state: 'off' }); await w.joined('acc_tom', 'gen1-day', { state: 'off' }); assert.deepEqual(await left(), []);
});
test('one whose part has moved only looks for what comes late, and one that was read and never had anything has nothing to lose', async () => {
  const w = await world(), left = async () => (await w.asked()).rest.length; await w.joined('acc_ada', 'gen1-notes'); await w.moves('acc_ada', 'diary', 'gen1-notes', 'moved'); await w.joined('acc_ada', 'gen1-fitness'); await w.moves('acc_ada', 'fitness', 'activities', 'moved'); await w.joined('acc_ada', 'gen1-day', { read: 0 }); assert.equal(await left(), 0);
  await w.joined('acc_ada', 'gen1-day', { read: 0, last: null }); assert.equal(await left(), 1, 'never read: nobody knows'); await w.joined('acc_ada', 'gen1-day', { read: 0, fails: 1 }); assert.equal(await left(), 1); await w.joined('acc_ada', 'gen1-day', { read: 2 }); assert.equal(await left(), 1);
  await w.joined('acc_ada', 'gen1-day', { read: 0 }); await w.moves('acc_ada', 'diary', 'gen1-notes', 'back'); assert.equal(await left(), 1);
});
test('a calendar that still comes by way of it keeps the connection needed, though the part has moved', async () => {
  const w = await world(), left = async () => (await w.asked()).rest.map((r) => [r.what, r.n]), step = (s: string) => w.run("UPDATE moves SET step = ? WHERE part = 'gen1-calendar'", s); await w.joined('acc_ada', 'gen1-calendar'); await w.moves('acc_ada', 'diary', 'gen1-calendar', 'moved');
  for (const s of ['after', 'links', 'calendars']) { await step(s); assert.deepEqual(await left(), [['connections', 1]], s); } await step('done'); assert.deepEqual(await left(), []);
});
test('a device with something still to send is said with the day it last was', async () => {
  const w = await world(), device = (d: string, waiting: number, at: string) => w.run('INSERT OR REPLACE INTO left_devices VALUES (?, ?, 5, 1, 1, ?, ?)', 'acc_ada', d, waiting, Date.parse(at)); await device('a', 0, '2026-03-05T12:00:00Z'); assert.deepEqual((await w.asked()).rest, []);
  await device('b', 3, '2026-03-02T23:30:00Z'); assert.deepEqual((await w.asked()).rest, [{ what: 'devices', n: 1, stops: 'shut', say: 'A device was still sending things there on 2 March.' }]); await device('c', 1, '2026-03-03T08:00:00Z'); assert.equal((await w.asked()).rest[0]!.say, '2 devices were still sending things there, the last on 3 March.');
});
test('a device nobody has heard from for sixty days is only counted, and stops nothing', async () => {
  const w = await world(), device = (d: string, waiting: number, days: number) => w.run('INSERT OR REPLACE INTO left_devices VALUES (?, ?, 5, 1, 1, ?, ?)', 'acc_ada', d, waiting, NOW - days * DAY), said = async () => { const { rest, asleep } = await w.asked(); return [rest.map((r) => [r.what, r.n]), asleep]; };
  await device('a', 3, 61); assert.deepEqual(await said(), [[], 1]); await device('b', 3, 59); assert.deepEqual(await said(), [[['devices', 1]], 1]); await device('a', 3, 0); assert.deepEqual(await said(), [[['devices', 2]], 0], 'heard from again, it’s waited for again'); await device('c', 0, 90); assert.deepEqual(await said(), [[['devices', 2]], 0]);
});
test('it’s quiet thirty days after the last thing that came late, whichever area it came by', async () => {
  const w = await world(), day = (n: number) => new Date(NOW + n * DAY).toISOString(), quiet = async () => (await w.asked()).quiet; await w.moves('acc_ada', 'files', 'files', 'moved'); assert.equal(await quiet(), null);
  await w.moves('acc_ada', 'files', 'files', 'moved', 2); assert.equal(await quiet(), day(30)); await w.pass(5 * DAY); assert.equal(await quiet(), day(30), 'and nothing more has come since');
  await w.moves('acc_tom', 'diary', 'gen1-notes', 'moved', 1); await w.keep([]); await w.pass(DAY); assert.equal(await quiet(), day(35), 'noticed when the answer’s kept, too, which is every ten minutes');
  // (gone back and moved again: the count begins again, which isn't something coming)
  await w.moves('acc_ada', 'files', 'files', 'moved', 0); await w.moves('acc_tom', 'diary', 'gen1-notes', 'back', 0); assert.equal(await quiet(), day(35)); await w.pass(DAY); await w.moves('acc_ada', 'files', 'files', 'moved', 1); assert.equal(await quiet(), day(37));
  assert.equal((await w.env.DB.prepare("SELECT json_extract(was, '$.keep') AS k FROM moves WHERE account = 'acc_ada'").first<{ k: number }>())!.k, 1, 'what else a move remembers is left as it was');
});
test('what the front door found is kept whole, in place of what was there, with when', async () => {
  const w = await world(), all = stillThere(['acc_ada'], []); await w.keep(all); const rows = await w.seen(); assert.deepEqual(rows.map((r) => r.part), Object.keys(PARTS).sort()); assert.deepEqual(rows.find((r) => r.part === 'files'), { part: 'files', n: 1, chose: 0, say: 'Files: one person’s is still only in the older InFlite.', at: NOW });
  await w.keep([{ part: 'files', n: 0, chose: 1, say: 'Files: nobody’s.' }]); assert.deepEqual(await w.seen(), [{ part: 'files', n: 0, chose: 1, say: 'Files: nobody’s.', at: NOW }], 'a part nobody spoke of is missing, which the tools take as left');
});
test('nobody but the front door asks or tells it', async () => { const w = await world(); for (const [n, a] of [['live.older', {}], ['older.keep', { body: { parts: [] } }]] as const) { const r = await w.t.call({ ...w.ada, role: 'owner' }, n, a); assert.ok(!r.ok && r.error.code === 'not_found', n); } });
test('every part that moves from a connection is a part that’s asked about', () => { for (const m of Object.values(movers)) for (const { id } of m.parts) if (id.startsWith('gen1-')) assert.ok(Object.hasOwn(PARTS, id.slice(5)), id); });
