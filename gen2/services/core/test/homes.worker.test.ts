// The same moves on a real D1: that it takes every statement, and as many records as anyone has.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { C, N, all, event, feed, here, live, note, stage } from './older.ts';
let mf: Miniflare, db: D1Database; const dir = fileURLToPath(new URL('../migrations/', import.meta.url));
before(async () => {
  mf = new Miniflare(convertV4MiniflareOptions({ port: 0, cf: false, workers: [{ name: 'core', modules: true, script: 'export default {}', compatibilityDate: '2026-10-01', d1Databases: { DB: 'core' } }] })); db = await mf.getD1Database('DB', 'core') as unknown as D1Database;
  for (const f of readdirSync(dir).sort()) for (const s of readFileSync(dir + f, 'utf8').replace(/--.*$/gm, '').split(/;\s*(?:\n|$)/)) if (s.trim()) await db.prepare(s).run();
});
after(() => mf?.dispose());
test('notes and a calendar move, are changed on both sides, sealed, and go back', async () => {
  const s = stage(db), L = 'calendar-link~1a2b'; await s.apply(C, [event('e'), feed('1', 'Club'), feed('2', 'School')]); await s.apply(N, ['a', 'b', 'c', 'd', 'f'].map((r) => note(r, { links: [`${C}:e`] }))); assert.deepEqual(await s.move(N, all('a', 'b')), { moved: false, here: 5, waiting: 0, differ: ['c', 'd', 'f'] }); assert.deepEqual(await s.move(N, all('a', 'b', 'c', 'd', 'f')), { ...here, here: 5 }); assert.deepEqual(await s.move(C, all('e'), { own: ['feed:1'] }), { ...here, here: 1 });
  await s.edit(await s.named('Note a'), { data: { sealed: 'AAAA' } }); assert.deepEqual((await s.take(N)).map((x) => [x.did, x.item.ref]), [['removed', 'a']]); await s.edit(await s.named('Note b'), { data: { body: '<p>Mine</p>' } }); const r = await s.apply(N, [note('b', { updated: 'b.2', data: { kind: 'note', body: '<p>Theirs</p>' } }), note('c', { updated: 'c.2', title: 'Renamed' }), note('z')], { links: true }); assert.deepEqual([r.added, r.changed, r.late.length], [2, 1, 3]); assert.equal((await s.apply(N, [], { gone: ['c', 'd', 'f', 'z'] })).held, 4); assert.deepEqual(await s.core.ok(live, 'source.missing', { body: { connector: N, do: 'remove' } }), { count: 4 });
  await s.edit(await s.named('Event 2'), { data: { alerts: [30] } }); await s.apply(L, [{ ...feed('2', 'School'), ref: 'x' }], { whole: true }); assert.deepEqual(await s.core.ok(live, 'source.carry', { body: { from: C, chip: 'School', to: L } }), { carried: 1, left: 0 }); await s.core.ok(live, 'source.mark', { body: { connector: N, marks: [['b', 'b.2', 'b.3']] } }); assert.ok((await s.back(N)).sent >= 1); await s.back(C); assert.deepEqual((await s.core.ok(live, 'source.homes')).homes, []);
  await s.core.ok(live, 'source.end', { body: { connector: L, keep: true } }); assert.equal((await s.apply(L, [{ ...feed('2', 'School'), ref: 'x' }], { whole: true })).added, 0);
});
test('ten thousand records move in one batch', async () => {
  const s = stage(db), refs = Array.from({ length: 10000 }, (_, i) => i.toString(16).padStart(32, '0')); await db.prepare("INSERT INTO items (id, type, title, space, owner, source, ref, data, mark, seq, created, updated) SELECT 'per_' || value, 'person', 'Tom', 'acc_ada', 'acc_ada', 'gen1-people', value, '{\"kind\":\"person\",\"emails\":[],\"phones\":[]}', '{\"u\":\"2026-12-01T09:00:00.000Z\"}', 1, 1, 1 FROM json_each(?1)").bind(JSON.stringify(refs)).run();
  assert.deepEqual(await s.move('gen1-people', refs.map((r) => [r, '2026-12-01T09:00:00.000Z'])), { ...here, here: 10000 }); assert.deepEqual(await s.move('gen1-people', []), { ...here, here: 10000 });
});
