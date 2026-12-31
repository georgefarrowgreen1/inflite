// What 2.1 stands on in core, before any of it is built: a part of someone's life that lives here now is written to as
// theirs, never sent back to where it came from, and all that's new goes when they do.
import test from 'node:test'; import assert from 'node:assert/strict'; import type { Actor, Item } from '@inflite/contract'; import { background, notYet } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { movers, type Area } from '../src/carry/run.ts'; import { handlers } from '../src/handlers.ts'; import { partsHere } from '../src/homes.ts'; import { roomIn } from '../src/room.ts'; import { commit, type Row } from '../src/store.ts'; import { around } from '../src/views/library.ts'; import { addDays, dayAt } from '../src/views/when.ts'; import { ada as someone, envWith, maya, meteo, online, shared, tom } from './scene.ts';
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
  const s = stage(), r = await s.core.call(ada, 'carry.run', { body: { area: 'files', to: 'copy' } }); assert.ok(!r.ok && r.error.code === 'not_found'); for (const area of (Object.keys(movers) as Area[]).filter((a) => movers[a] === notYet)) { const x = await s.core.call(background(ada, 'system'), 'carry.run', { body: { area, to: 'copy' } }); assert.ok(!x.ok && x.error.code === 'cannot', area); }
});
test('how much each person may keep is the environment’s to say', () => { assert.equal(roomIn({ ...envWith(), ROOM_GB: '1' }), 1e9); assert.equal(roomIn(envWith()), 1e9); });
test('files that were here already have their rows once the tables are made, and one bad record elsewhere stops nothing', async () => {
  const s = stage(), sql = (await import('node:fs')).readFileSync(new URL('../migrations/0003_files.sql', import.meta.url), 'utf8'); const put = s.db.prepare("INSERT INTO items (id, type, title, space, owner, source, data, seq, created, updated) VALUES (?1, ?2, 'x', 'acc_ada', 'acc_ada', 'inflite', ?3, 1, 7, 7)");
  await put.bind('itm_f', 'document', '{"kind":"file","file":"files/a","mime":"text/plain","size":8}').run(); await put.bind('itm_b', 'event', '{"repeat":').run(); await s.db.prepare(/INSERT OR IGNORE INTO stored[^;]+/.exec(sql)![0]).run();
  assert.deepEqual({ ...await s.db.prepare('SELECT key, account, size, mime, made, gone FROM stored').first() }, { key: 'files/a', account: 'acc_ada', size: 8, mime: 'text/plain', made: 7, gone: null });
});
test('only a file’s place can be taken by another, and nothing is begun for anything else', async () => {
  const s = stage();
  for (const replaces of [(await s.note('one')).id, 'itm_nothing']) { const r = await s.core.call(ada, 'file.start', { body: { name: 'a.txt', size: 0, mime: 'text/plain', replaces } }); assert.ok(!r.ok && r.error.code === 'not_found'); }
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
  const s = stage(), kept = new Set(['photos/ada', 'photos/tom']); s.env.FILES = { list: s.env.FILES.list, delete: async (k: string | string[]) => { for (const x of [k].flat()) kept.delete(x); } } as unknown as R2Bucket; const n = await s.note('one'); await s.home(); const all = { came: "(account, source, ref, item, version, at) VALUES (?1, 'gen1-notes', 'r', 'itm_x', 1, 1)", stored: "(key, account, size, mime, made) VALUES ('k' || ?1, ?1, 1, 'a/b', 1)", photos: "(account, v, at) VALUES (?1, 'v', 1)", crossings: "(account, area, state, started) VALUES (?1, 'files', 'on', 1)", carried: "(account, area, ref, kind, state, at) VALUES (?1, 'files', 'r', 'file', 'copied', 1)", weather_choices: "(account, data, updated) VALUES (?1, '{}', 1)", weather_told: "(account, id, place, kind, offered, until) VALUES (?1, 'rain:home:1', 'home', 'rain', 1, 1)" };
  for (const [t, v] of Object.entries(all)) for (const who of ['acc_ada', 'acc_tom']) await s.db.prepare(`INSERT INTO ${t} ${v}`).bind(who).run(); await s.db.prepare("UPDATE photos SET key = 'photos/' || substr(account, 5)").run(); await s.db.prepare("INSERT INTO pins (account, item, at) VALUES ('acc_ada', ?1, 1)").bind(n.id).run(); await s.db.prepare("INSERT INTO versions (id, item, key, at) VALUES ('v1', ?1, 'k', 1)").bind(n.id).run();
  const dump = await s.core.ok(sys, 'core.export') as { homes: unknown[]; pins: unknown[]; versions: unknown[] }; assert.deepEqual([dump.homes.length, dump.pins.length, dump.versions.length], [1, 1, 1]); await s.core.ok(sys, 'core.remove'); assert.deepEqual([...kept], ['photos/tom'], 'their photo’s bytes too');
  for (const t of [...Object.keys(all), 'homes', 'pins', 'versions']) { const { results } = await s.db.prepare(`SELECT * FROM ${t}`).all<{ account?: string }>(); assert.deepEqual(results.map((r) => r.account), t in all ? ['acc_tom'] : [], t); }
});

/* ---- questions that mustn't read everything to say a little ---- */
/** The same database, with what's asked of it noted, and `as` to ask it another way. */
const heard = (db: D1Database, as = (q: string) => q) => { const seen: string[] = []; return { seen, take: () => seen.splice(0), db: new Proxy(db, { get: (o, k) => k === 'prepare' ? (q: string) => { seen.push(q); return o.prepare(as(q)); } : Reflect.get(o, k) as unknown }) }; };
const planOf = async (db: D1Database, q: string) => (await db.prepare(`EXPLAIN QUERY PLAN ${q}`).bind(...Array.from({ length: Math.max(0, ...[...q.matchAll(/\?(\d+)/g)].map((m) => Number(m[1]))) }, () => '[]')).all<{ detail: string }>()).results.map((r) => r.detail).join('\n');
interface Thing { id: string; type: string; title: string; space: string; data: Record<string, unknown>; sealed?: 1; deleted?: 1; also?: string }
/** Put straight in, as many as are wanted. Several are made at one moment, as those of a list that's been brought in are, and changed at others. */
async function put(db: D1Database, all: Thing[]) {
  const rows = all.map((t, i) => ({ ...t, data: JSON.stringify(t.data), seq: i + 1, created: 1000 + Math.floor(i / 60) % 7, updated: 2000 + (i * 7919) % 1009, links: [t.data.folder, t.data.list, t.also].filter(Boolean) }));
  await db.prepare("INSERT INTO items (id, type, title, space, owner, data, sealed, deleted, seq, created, updated, links) SELECT value ->> 'id', value ->> 'type', value ->> 'title', value ->> 'space', 'acc_ada', value ->> 'data', coalesce(value ->> 'sealed', 0), value ->> 'deleted', value ->> 'seq', value ->> 'created', value ->> 'updated', value -> 'links' FROM json_each(?1)").bind(JSON.stringify(rows)).run();
  await db.prepare('INSERT OR IGNORE INTO links (item, other) SELECT i.id, l.value FROM items i, json_each(i.links) l').run(); await db.prepare('INSERT INTO spaces_seq (space, seq) SELECT space, max(seq) FROM items WHERE true GROUP BY space ON CONFLICT (space) DO UPDATE SET seq = excluded.seq').run();
}
/** Folders in folders and lists, in their own space and a shared one, with `n` things in and about them: some sealed, some removed, some that only point there, and some that name what's in another space. */
function shelf(n: number): Thing[] {
  const where = ['acc_ada', 'spc_home'], w = (i: number) => where[i % 2]!, kinds = ['note', 'file', 'route'];
  const folders = Array.from({ length: 24 }, (_, i): Thing => ({ id: `itm_f${i}`, type: 'document', title: `Folder ${i}`, space: w(i), data: { kind: 'folder', ...i > 7 && { folder: `itm_f${i - 8}` } } }));
  const lists = Array.from({ length: 10 }, (_, i): Thing => ({ id: `itm_l${i}`, type: 'document', title: `List ${i}`, space: w(i), ...i > 7 ? { sealed: 1 as const, data: { kind: 'list', sealed: 'abc' } } : { data: { kind: 'list', ...i % 3 === 0 && { folder: `itm_f${i}` } } } }));
  // (`at`: which it's in. One in eleven names one of the other space's, which isn't where it is)
  const rest = Array.from({ length: n }, (_, i): Thing => { const at = Math.floor(i / 4) % 22, off = i % 11 === 0 ? 1 : 0, o = { id: `itm_x${(i * 31 % 9973).toString(36)}_${i}`, title: `Thing ${i}`, space: w(at + off), ...i % 13 === 0 && { deleted: 1 as const } };
    return i % 4 === 3 ? { ...o, type: 'task', data: { ...i % 3 && { list: `itm_l${at % 10}` }, ...i % 5 === 0 && { done: '2026-12-01' } } } : i % 4 === 2 ? { ...o, type: 'event', data: {}, also: `itm_f${at}` } : { ...o, type: 'document', ...i % 17 === 0 && { sealed: 1 as const }, data: { kind: kinds[i % 3], ...i % 5 && { folder: `itm_f${at}` } } }; });
  return [...folders, ...lists, ...rest];
}
for (const n of [0, 40, 6000]) test(`what’s in each folder and on each list, with ${n} things, found from what points at them and never by reading everything`, async () => {
  const s = stage(); await shared(s.env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); const all = shelf(n); await put(s.db, all); const rows = (await s.db.prepare("SELECT * FROM items WHERE type = 'document' AND deleted IS NULL").all<Row>()).results, by = new Map(rows.map((r) => [r.id, r]));
  const h = heard(s.db), a = await around(h.db, ada, rows, Date.now()), q = h.seen.find((x) => /FROM links l/.test(x))!, b = await around(heard(s.db, (x) => x.replace('CROSS JOIN', 'JOIN')).db, ada, rows, Date.now()); assert.deepEqual([...a.inside], [...b.inside]); assert.deepEqual([...a.tasks], [...b.tasks], 'and each one’s things in the same order');
  // (and as it's worked out from the things themselves)
  const inside = new Map<string, number>(), tasks = new Map<string, { done: number; left: string[] }>(), made = (await s.db.prepare('SELECT * FROM items WHERE deleted IS NULL ORDER BY created, updated, n').all<Row>()).results;
  for (const r of made) { const d = JSON.parse(r.data) as { folder?: string; list?: string; done?: string }, to = by.get(d.folder ?? d.list ?? ''); if (!to || to.space !== r.space || to.sealed) continue; if (r.type !== 'task') { inside.set(to.id, (inside.get(to.id) ?? 0) + 1); continue; } const t = tasks.get(to.id) ?? { done: 0, left: [] }; if (d.done) t.done++; else t.left.push(r.title); tasks.set(to.id, t); }
  const sorted = <T>(m: Map<string, T>) => [...m].sort(([x], [y]) => x < y ? -1 : 1); assert.deepEqual(sorted(a.inside), sorted(inside)); assert.deepEqual(sorted(a.tasks), sorted(tasks)); if (n > 1000) assert.ok(inside.size === 22 && tasks.size === 8 && [...tasks.values()].some((t) => t.left.length > 20));
  const plan = await planOf(s.db, q); assert.match(plan, /SEARCH l USING COVERING INDEX links_other \(other=\?\)/); assert.doesNotMatch(plan, /items_type|items_owner|items_seq|SCAN (i|l|o)\b/, plan);
  // (and on the shelf, a page at a time: each folder as it reads there, and all that's in it when it's opened)
  const shelved = async (query: object) => { const out: string[][] = []; let cursor: string | undefined; do { const r = await s.core.ok(ada, 'library.get', { query: { limit: 100, ...query, cursor } }); out.push(...r.items.map((i) => [i.id, i.detail ?? ''])); cursor = r.next ?? undefined; } while (cursor); return out; };
  for (const f of ['itm_f0', 'itm_f1', 'itm_f9']) assert.deepEqual((await shelved({ folder: f })).map(([id]) => id).sort(), rows.filter((r) => (JSON.parse(r.data) as { folder?: string }).folder === f).map((r) => r.id).sort());
  for (const [id, detail] of await shelved({ kind: 'file' })) if (id!.startsWith('itm_f')) { const k = inside.get(id!) ?? 0; assert.equal(detail, k ? `${k} ${k === 1 ? 'thing' : 'things'}` : 'Empty', id); }
});

/** One device: what it has kept, and how far it had got in each space. Each time it asks, it's told what it would be if every space were read through. */
function device(s: ReturnType<typeof stage>, who: Actor) {
  const at = new Map<string, number>(), kept = new Map<string, Item>(), h = heard(s.db), here = tester('core', handlers, { ...s.env, DB: h.db }), whole = tester('core', handlers, { ...s.env, DB: heard(s.db, (q) => q.replace('SELECT space, seq FROM spaces_seq', 'SELECT space, -1 AS seq FROM spaces_seq')).db });
  const ask = async () => { const query = { since: [...at].map(([x, n]) => `${x}:${n}`).join() }; h.take(); const r = await here.ok(who, 'sync.pull', { query }), asked = h.take(); assert.deepEqual(r, await whole.ok(who, 'sync.pull', { query })); return { r, asked, read: asked.filter((q) => /FROM items WHERE space = \?1 AND seq > \?2 ORDER/.test(q)).length }; };
  const take = (r: Awaited<ReturnType<typeof ask>>['r']) => { for (const x of r.spaces) { if (x.reset) for (const [id, i] of kept) if (i.space === x.space) kept.delete(id); for (const id of x.gone) kept.delete(id); for (const i of x.items) kept.set(i.id, i); if (x.reset && !x.seq) at.delete(x.space); else at.set(x.space, x.seq); } };
  return { at, kept, ask, async pull() { for (let n = 1; ; n++) { const got = await ask(); take(got.r); if (!got.r.more) return { pages: n, read: got.read, asked: got.asked }; assert.ok(n < 40, 'it ends'); } },
    /** the same as what's there: every one they may see, as it is, and nothing else */
    async same() { const there = (await s.db.prepare('SELECT id, version, space FROM items WHERE deleted IS NULL AND (space = ?1 OR space IN (SELECT space FROM members WHERE account = ?1)) ORDER BY id').bind(who.account).all<{ id: string; version: number; space: string }>()).results; assert.deepEqual([...kept.values()].map((i) => [i.id, i.version, i.space]).sort(), there.map((r) => [r.id, r.version, r.space === who.account ? 'me' : r.space]).sort()); } };
}
const three = async () => { const s = stage(); for (const [id, name] of [['spc_home', 'Home'], ['spc_club', 'Club'], ['spc_new', 'New']] as const) await shared(s.env, id, name, [[ada, 'owner'], [maya, 'edit']]); return { ...s, event: async (title: string, space = 'me', who = ada) => (await s.core.ok(who, 'items.make', { body: { type: 'event', title, starts: '2026-12-24T19:00:00Z', space, data: {} } })).item }; };
const FAR = 'SELECT space, seq FROM spaces_seq WHERE space IN (SELECT value FROM json_each(?1))';
test('catching up with nothing new is one question for how far every space has got, and only a space that has moved is read', async () => {
  const s = await three(), d = device(s, ada); const mine = await s.event('Dinner'), theirs = await s.event('Bins', 'spc_home'); await s.event('Quiz', 'spc_club');
  assert.equal((await d.pull()).read, 4, 'a device that has seen none reads each'); await d.same(); assert.deepEqual([...d.at.keys()].sort(), ['me', 'spc_club', 'spc_home', 'spc_new'], 'even one with nothing in it');
  const none = await d.ask(); assert.deepEqual(none.r, { spaces: [], more: false }); assert.equal(none.asked.length, 2, none.asked.join('\n')); assert.equal(none.asked[1], FAR); assert.match(await planOf(s.db, FAR), /SEARCH spaces_seq USING PRIMARY KEY \(space=\?\)/);
  await s.event('Ferry', 'spc_club', maya); const one = await d.ask(); assert.equal(one.read, 1); assert.deepEqual(one.r.spaces.map((x) => [x.space, x.items.map((i) => i.title)]), [['spc_club', ['Ferry']]]); await d.pull(); await d.same();
  // (the first thing ever in a space that had nothing; and one that goes)
  await s.event('First', 'spc_new', maya); assert.equal((await d.pull()).read, 1); await s.core.ok(ada, 'items.remove', { params: { id: mine.id }, query: { version: 1 } }); assert.deepEqual((await d.ask()).r.spaces.map((x) => [x.space, x.gone]), [['me', [mine.id]]]); await d.pull(); await d.same();
  // (one that moved from a space to another isn't gone; for somebody who's in only the first, it is)
  const m = device(s, maya); await m.pull(); await s.core.ok(ada, 'items.change', { params: { id: theirs.id }, body: { version: 1, space: 'spc_club' } }); const moved = await d.ask(); assert.equal(moved.read, 2); assert.deepEqual(moved.r.spaces.map((x) => [x.space, x.gone, x.items.length]).sort(), [['spc_club', [], 1], ['spc_home', [], 0]]); await d.pull(); await d.same();
  await s.core.ok(ada, 'items.change', { params: { id: theirs.id }, body: { version: 2, space: 'me' } }); assert.deepEqual((await m.ask()).r.spaces.map((x) => [x.space, x.gone]).sort(), [['spc_club', [theirs.id]], ['spc_home', [theirs.id]]]); for (const x of [m, d]) { await x.pull(); await x.same(); }
});
test('a space left, one joined, one the device never named, and a database put back to an earlier day', async () => {
  const s = await three(), d = device(s, maya); await s.event('Bins', 'spc_home'); await s.event('Quiz', 'spc_club'); await d.pull(); await d.same();
  await s.core.ok(ada, 'spaces.leave', { params: { id: 'spc_home', account: maya.account } }); const left = await d.ask(); assert.deepEqual(left.r.spaces, [{ space: 'spc_home', seq: 0, items: [], gone: [], reset: true }]); assert.equal(left.read, 0); await d.pull(); await d.same(); assert.equal(d.at.has('spc_home'), false);
  await s.db.prepare("INSERT INTO members (space, account, name, role, joined) VALUES ('spc_home', 'acc_maya', 'Maya', 'edit', 9)").run(); const back = await d.ask(); assert.deepEqual(back.r.spaces.map((x) => [x.space, x.items.length, x.reset]), [['spc_home', 1, false]]); assert.equal(back.read, 1); await d.pull(); await d.same();
  d.at.set('spc_club', 9999); const early = await d.ask(); assert.deepEqual(early.r.spaces.map((x) => [x.space, x.items.length, x.reset]), [['spc_club', 1, true]]); await d.pull(); await d.same(); assert.deepEqual((await d.ask()).r.spaces, []);
  // (somebody who's in none of them, and has nothing)
  const t = device(s, tom); assert.deepEqual((await t.ask()).asked.filter((q) => q === FAR), [], 'nothing’s named, so nothing’s asked'); await t.pull(); await t.same(); assert.deepEqual((await t.ask()).r, { spaces: [], more: false });
});
test('more than a page, in several spaces at once, comes page after page, whole and nothing left out', async () => {
  const s = await three(); await put(s.db, Array.from({ length: 2300 }, (_, i): Thing => ({ id: `itm_p${i}`, type: 'event', title: `Thing ${i}`, space: ['acc_ada', 'spc_home', 'spc_club'][i % 7 ? 0 : i % 3]!, data: {}, ...i % 9 === 0 && { deleted: 1 as const } })));
  const d = device(s, ada), first = await d.pull(); assert.ok(first.pages >= 5, `${first.pages} pages`); await d.same(); assert.deepEqual((await d.ask()).r, { spaces: [], more: false });
  // (most of them move together, while another space has one new thing)
  await s.db.prepare("UPDATE items SET seq = seq + 5000, version = version + 1 WHERE space = 'acc_ada' AND deleted IS NULL").run(); await s.db.prepare("UPDATE spaces_seq SET seq = seq + 5000 WHERE space = 'acc_ada'").run(); await s.event('Last', 'spc_club', maya); assert.ok((await d.pull()).pages >= 4); await d.same();
});
test('two devices catching up now and then while three spaces change by all manner of means are never told anything different', async () => {
  const s = await three(), a = device(s, ada), m = device(s, maya), all: string[] = [], where = ['me', 'spc_home', 'spc_club', 'spc_new']; let k = 5; const n = (of: number) => (k = (k * 1103515245 + 12345) % 2147483648) % of;
  for (let i = 0; i < 160; i++) {
    const id = all[n(all.length || 1)], now = id ? await s.db.prepare('SELECT version, deleted, owner FROM items WHERE id = ?1').bind(id).first<{ version: number; deleted: number | null }>() : null, did = n(10);
    if (did < 4 || !now) all.push((await s.event(`Thing ${i}`, where[n(4)])).id); else if (now.deleted !== null) continue; else if (did < 7) await s.core.ok(ada, 'items.change', { params: { id: id! }, body: { version: now.version, title: `Changed ${i}` } }); else if (did < 9) await s.core.ok(ada, 'items.change', { params: { id: id! }, body: { version: now.version, space: where[n(4)] } }); else await s.core.ok(ada, 'items.remove', { params: { id: id! }, query: { version: now.version } });
    if (!n(3)) { await a.pull(); await a.same(); } if (!n(11)) { await m.pull(); await m.same(); }
  }
  for (const d of [a, m]) { await d.pull(); await d.same(); assert.deepEqual((await d.ask()).r, { spaces: [], more: false }); }
});
