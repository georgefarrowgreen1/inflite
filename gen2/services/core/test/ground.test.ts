// What 2.1 stands on in core, before any of it is built: a part of someone's life that lives here now is written to as
// theirs, never sent back to where it came from, and all that's new goes when they do.
import test from 'node:test'; import assert from 'node:assert/strict'; import type { Actor } from '@inflite/contract'; import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { partsHere } from '../src/homes.ts'; import { roomIn } from '../src/room.ts'; import { commit } from '../src/store.ts'; import { addDays, dayAt } from '../src/views/when.ts'; import { ada as someone, envWith, meteo, online } from './scene.ts';
const ada: Actor = { ...someone, gen1: { id: 'g1', cookie: 'c' } }, sys: Actor = { ...ada, via: 'system' };
const stage = () => { const env = envWith(), core = tester('core', handlers, env), db = env.DB; return { env, core, db, note: async (title: string) => (await core.ok(ada, 'items.make', { body: { type: 'document', title, data: { kind: 'note', body: '<p>x</p>' } } })).item,
  home: (back: number | null = null) => db.prepare("INSERT INTO homes (account, part, at, back) VALUES ('acc_ada', 'gen1-notes', 1, ?1) ON CONFLICT (account, part) DO UPDATE SET back = ?1").bind(back).run(), out: async () => (await db.prepare('SELECT count(*) n FROM outbox').first<{ n: number }>())!.n }; };

test('a new note goes to the first generation until notes live here, and again if they go back', async () => {
  const s = stage(); assert.equal((await s.note('one')).source, 'gen1-notes'); assert.equal(await s.out(), 1); assert.equal((await partsHere(s.db, 'acc_ada')).size, 0);
  await s.home(); assert.deepEqual([...await partsHere(s.db, 'acc_ada')], ['gen1-notes']); assert.equal((await s.note('two')).source, 'inflite'); assert.equal(await s.out(), 1, 'nothing more is on its way there');
  await s.home(5); assert.equal((await s.note('three')).source, 'gen1-notes'); assert.equal(await s.out(), 2);
});
test('one that was being written as notes moved isn’t: it’s stopped, and made again as theirs', async () => {
  const s = stage(), n = await s.note('one'), was = (await s.db.prepare('SELECT * FROM items WHERE id = ?1').bind(n.id).first<Record<string, unknown>>())!; await s.home();
  const now = { ...was, id: 'itm_late', version: 1, ref: null }; await assert.rejects(commit(s.db, [{ was: null, now } as never])); assert.equal(await s.db.prepare("SELECT 1 FROM items WHERE id = 'itm_late'").first(), null);
  // (and asked for in the ordinary way, with the move landing just before it's written)
  const batch = s.db.batch.bind(s.db); await s.db.prepare('DELETE FROM homes').run(); let moved = false; s.db.batch = (async (all: D1PreparedStatement[]) => { if (!moved) { moved = true; await s.home(); } return batch(all); }) as typeof s.db.batch;
  const sent = await s.out(); assert.equal((await s.note('two')).source, 'inflite'); assert.equal(moved, true); assert.equal(await s.out(), sent); assert.equal((await s.db.prepare("SELECT count(*) n FROM items WHERE title = 'two'").first<{ n: number }>())!.n, 1);
});
test('copying across is only asked for by InFlite itself, and an area nobody has built says so', async () => {
  const s = stage(), r = await s.core.call(ada, 'carry.run', { body: { area: 'files', to: 'copy' } }); assert.ok(!r.ok && r.error.code === 'not_found'); for (const area of ['files', 'fitness'] as const) { const x = await s.core.call(background(ada, 'system'), 'carry.run', { body: { area, to: 'copy' } }); assert.ok(!x.ok && x.error.code === 'cannot', area); }
});
test('how much each person may keep is the environment’s to say', () => { assert.equal(roomIn({ ...envWith(), ROOM_GB: '1' }), 2 ** 30); assert.equal(roomIn(envWith()), 2 ** 30); });
test('files that were here already have their rows once the tables are made, and one bad record elsewhere stops nothing', async () => {
  const s = stage(), sql = (await import('node:fs')).readFileSync(new URL('../migrations/0003_files.sql', import.meta.url), 'utf8'); const put = s.db.prepare("INSERT INTO items (id, type, title, space, owner, source, data, seq, created, updated) VALUES (?1, ?2, 'x', 'acc_ada', 'acc_ada', 'inflite', ?3, 1, 7, 7)");
  await put.bind('itm_f', 'document', '{"kind":"file","file":"files/a","mime":"text/plain","size":8}').run(); await put.bind('itm_b', 'event', '{"repeat":').run(); await s.db.prepare(/INSERT OR IGNORE INTO stored[^;]+/.exec(sql)![0]).run();
  assert.deepEqual({ ...await s.db.prepare('SELECT key, account, size, mime, made, gone FROM stored').first() }, { key: 'files/a', account: 'acc_ada', size: 8, mime: 'text/plain', made: 7, gone: null });
});
test('a file to take another’s place is refused until that can be done, and nothing is begun', async () => {
  const s = stage(); { const r = await s.core.call(ada, 'file.start', { body: { name: 'a.txt', size: 0, mime: 'text/plain', from: 'x' } }); assert.ok(!r.ok && r.error.code === 'cannot', 'nor is one sent twice from the first generation kept twice'); }
  for (const replaces of [(await s.note('one')).id, 'itm_nothing']) { const r = await s.core.call(ada, 'file.start', { body: { name: 'a.txt', size: 0, mime: 'text/plain', replaces } }); assert.ok(!r.ok && r.error.code === 'cannot' && /can’t do that yet/.test(r.error.message)); }
  assert.deepEqual((await s.db.prepare('SELECT * FROM uploads').all()).results, []); await s.core.ok(ada, 'file.start', { body: { name: 'a.txt', size: 0, mime: 'text/plain' } });
});
test('the forecast is said in the units someone chose, unless it’s asked for in others', async () => {
  const env = envWith(), core = tester('core', handlers, env), day = dayAt('Europe/London', Date.now()), units = { temp: 'f', speed: 'mph', rain: 'mm', distance: 'mi', pressure: 'hpa' } as const;
  await online((u) => u.pathname === '/v1/forecast' ? meteo('Europe/London', addDays(day, -1), 17, { gust: 72, temp: () => 10 }) : undefined, async () => {
    const say = async (who: Actor, query = {}) => (await core.ok(who, 'weather.get', { query })).say; assert.match(await say(ada), /10°.*72 km\/h/); assert.match(await say({ ...ada, units }), /50°.*45 mph/);
    assert.match(await say({ ...ada, units }, { temp: 'c' }), /10°.*45 mph/); assert.match(await say({ ...ada, units }, { speed: 'kmh' }), /50°.*72 km\/h/);
  });
});
test('all that’s new goes when they do, and nobody else’s', async () => {
  const s = stage(), kept = new Set(['photos/ada', 'photos/tom']); s.env.FILES = { delete: async (k: string | string[]) => { for (const x of [k].flat()) kept.delete(x); } } as unknown as R2Bucket; const n = await s.note('one'); await s.home(); const all = { came: "(account, source, ref, item, version, at) VALUES (?1, 'gen1-notes', 'r', 'itm_x', 1, 1)", stored: "(key, account, size, mime, made) VALUES ('k' || ?1, ?1, 1, 'a/b', 1)", photos: "(account, v, at) VALUES (?1, 'v', 1)", crossings: "(account, area, state, started) VALUES (?1, 'files', 'on', 1)", carried: "(account, area, ref, kind, state, at) VALUES (?1, 'files', 'r', 'file', 'copied', 1)", weather_choices: "(account, data, updated) VALUES (?1, '{}', 1)", weather_told: "(account, id, place, kind, offered, until) VALUES (?1, 'rain:home:1', 'home', 'rain', 1, 1)" };
  for (const [t, v] of Object.entries(all)) for (const who of ['acc_ada', 'acc_tom']) await s.db.prepare(`INSERT INTO ${t} ${v}`).bind(who).run(); await s.db.prepare("UPDATE photos SET key = 'photos/' || substr(account, 5)").run(); await s.db.prepare("INSERT INTO pins (account, item, at) VALUES ('acc_ada', ?1, 1)").bind(n.id).run(); await s.db.prepare("INSERT INTO versions (id, item, key, at) VALUES ('v1', ?1, 'k', 1)").bind(n.id).run();
  const dump = await s.core.ok(sys, 'core.export') as { homes: unknown[]; pins: unknown[]; versions: unknown[] }; assert.deepEqual([dump.homes.length, dump.pins.length, dump.versions.length], [1, 1, 1]); await s.core.ok(sys, 'core.remove'); assert.deepEqual([...kept], ['photos/tom'], 'their photo’s bytes too');
  for (const t of [...Object.keys(all), 'homes', 'pins', 'versions']) { const { results } = await s.db.prepare(`SELECT * FROM ${t}`).all<{ account?: string }>(); assert.deepEqual(results.map((r) => r.account), t in all ? ['acc_tom'] : [], t); }
});
