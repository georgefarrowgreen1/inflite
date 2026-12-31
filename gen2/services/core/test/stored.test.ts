// Stored bytes, and what may name them: nothing anyone can still open is ever deleted, whatever order things go in, and
// nothing that nobody can open is kept or counted for long. The last of these does it all again on a real D1 and R2.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readdirSync, readFileSync } from 'node:fs'; import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import type { Actor } from '@inflite/contract'; import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { tidy } from '../src/leave.ts'; import { find, make, write, type Row } from '../src/store.ts'; import { emptying, forsaken, known, letGo, strays, swapped, taken, VERSIONS } from '../src/stored.ts';
import { ada, ctx, envWith, maya, shared, tom } from './scene.ts';
const DAY = 864e5, T = Date.now(), quiet = async <T>(run: () => Promise<T>) => { const real = console.error, said: string[] = []; console.error = (s: string) => { said.push(s); }; try { await run(); } finally { console.error = real; } return said; };

/** A bucket that can be told to refuse. */
function bucket() { const kept = new Map<string, string>(), b = { kept, down: false, asked: [] as string[][], put: async (k: string, v: string) => { kept.set(k, v); }, get: async (k: string) => kept.has(k) ? { text: async () => kept.get(k)! } : null, head: async (k: string) => kept.has(k) ? {} : null, list: async () => ({ objects: [...kept.keys()].sort().map((key) => ({ key })) }),
  delete: async (k: string | string[]) => { if (b.down) throw new Error('R2 is away'); b.asked.push([k].flat()); for (const x of [k].flat()) kept.delete(x); }, resumeMultipartUpload: () => ({ abort: async () => { throw new Error('no such upload'); } }) }; return b; }
async function stage(given?: Env) {
  const b = bucket(), env = given ?? envWith({ FILES: b as unknown as R2Bucket }), db = env.DB, core = tester('core', handlers, env); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit'], [tom, 'view']]);
  const all = async <R>(sql: string, ...v: unknown[]) => (await db.prepare(sql).bind(...v).all<R>()).results, data = (key: string, size = 5) => ({ kind: 'file' as const, file: key, mime: 'text/plain', size });
  const s = {
    env, db, core, b, all, row: (id: string) => find(db, ada, id, { gone: true }),
    /** as a version from before `stored` takes one in: an item, and no more */
    old: async (id: string, who: Actor = ada, o: { space?: string; at?: number; size?: number } = {}) => { await env.FILES.put(`files/${id}`, `${id}, as it was`); await db.prepare("INSERT INTO items (id, type, title, space, owner, source, data, seq, created, updated) VALUES (?1, 'document', ?2, ?3, ?4, 'inflite', ?5, 1, ?6, ?6)").bind(id, `${id}.txt`, o.space ?? who.account, who.account, JSON.stringify(data(`files/${id}`, o.size)), o.at ?? T).run(); return id; },
    /** other bytes, just up, take the place of what it has */
    replace: async (id: string, key: string, who: Actor = ada, at = T) => { await env.FILES.put(key, `${key}, new`); await db.prepare("INSERT INTO uploads (id, account, space, name, mime, size, key, upload, parts, at) VALUES (?1, ?2, ?2, 'x', 'text/plain', 7, ?3, '', 1, ?4)").bind(`upl_${key.slice(6)}`, who.account, key, at).run(); const was = await find(db, who, id), done = await write(ctx(env, who, at), was, { ...was, data: JSON.stringify(data(key, 7)) }); await db.prepare('DELETE FROM uploads WHERE key = ?1').bind(key).run(); return done; },
    back: async (id: string, key: string, at = T) => { const was = await find(db, ada, id); return write(ctx(env, ada, at), was, { ...was, data: JSON.stringify(data(key)) }); },
    copy: async (key: string, who: Actor = ada, space = 'me') => (await make(ctx(env, who, T), { type: 'document', title: 'Copy.txt', space, data: data(key) } as never, { file: true })).item.id,
    remove: async (id: string, at = T, who: Actor = ada) => { const { version } = await find(db, who, id); await core.ok(who, 'items.remove', { params: { id }, query: { version } }); await db.prepare('UPDATE items SET deleted = ?2 WHERE id = ?1').bind(id, at).run(); },
    tidy: (days: number, who: Actor = ada) => tidy(env, who.account, T + days * DAY), kept: async () => (await env.FILES.list()).objects.map((o) => o.key.slice(6)), versions: async (id: string) => (await all<{ key: string }>('SELECT key FROM versions WHERE item = ?1 ORDER BY at DESC', id)).map((v) => v.key.slice(6)),
    room: async (who: Actor = ada) => (await db.prepare('SELECT coalesce(sum(size), 0) AS n FROM stored WHERE account = ?1 AND gone IS NULL').bind(who.account).first<number>('n'))!, opens: async (id: string) => { const f = (JSON.parse((await db.prepare('SELECT data FROM items WHERE id = ?1').bind(id).first<string>('data'))!) as { file?: string }).file; return f ? (await env.FILES.get(f))?.text() : undefined; },
  }; return s;
}
type Stage = Awaited<ReturnType<typeof stage>>;
const refused = (p: Promise<unknown>, m: RegExp) => assert.rejects(p, m);

const LIFE: Record<string, (s: Stage) => Promise<void>> = {
  'a file an older version took in is replaced, put back and copied, and never said not to be kept': async (s) => {
    const id = await s.old('itm_lease'); assert.equal(await s.room(), 0); const { journal } = await s.replace(id, 'files/two', ada, T + 1); assert.deepEqual(await s.versions(id), ['itm_lease']); assert.equal(await s.opens(id), 'files/two, new'); assert.equal(await s.room(), 12);
    assert.deepEqual(await s.all('SELECT who, account, size, made FROM stored ORDER BY key'), [{ who: '', account: 'acc_ada', size: 5, made: T }, { who: 'acc_ada', account: 'acc_ada', size: 7, made: T + 1 }], 'who put it there, and when');
    await s.core.ok(ada, 'journal.undo', { params: { id: journal } }); assert.equal(await s.opens(id), 'itm_lease, as it was'); assert.deepEqual(await s.versions(id), ['two'], 'undoing it keeps the newer one too');
    await s.back(id, 'files/two'); assert.deepEqual(await s.versions(id), ['itm_lease']); const other = await s.copy('files/two'); assert.equal(await s.opens(other), 'files/two, new'); assert.equal(await s.room(), 12, 'a copy costs nothing'); await s.tidy(2); assert.deepEqual(await s.kept(), ['itm_lease', 'two']);
  },
  'the same once an older version has been put back and gone from again': async (s) => { const id = await s.old('itm_one'); await s.replace(id, 'files/two'); await s.tidy(0); const later = await s.old('itm_late'); await s.replace(later, 'files/three'); await s.back(later, 'files/itm_late'); assert.equal(await s.opens(later), 'itm_late, as it was'); assert.deepEqual(await s.versions(later), ['three']); assert.deepEqual(await s.versions(id), ['itm_one']); },
  'its size counts once it’s been tidied, and its bytes go with the last thing that has them': async (s) => {
    const id = await s.old('itm_one'); await s.tidy(0); assert.equal(await s.room(), 5); const copy = await s.copy('files/itm_one'); await s.remove(id); await s.tidy(29); assert.equal(await s.room(), 5, 'the Bin counts');
    await s.tidy(31); assert.equal(await s.opens(id), undefined); assert.equal(await s.opens(copy), 'itm_one, as it was', 'the copy still opens'); await s.remove(copy, T + 31 * DAY); await s.tidy(62); assert.deepEqual(await s.kept(), []); assert.equal(await s.room(), 0); await s.tidy(63); assert.deepEqual(await s.all('SELECT * FROM stored'), []);
  },
  'what an item was before goes with it, and so do the words inside it and its place at the top': async (s) => {
    const id = await s.old('itm_one'); await s.replace(id, 'files/two'); const held = await s.old('itm_held'); await s.replace(held, 'files/three');
    for (const i of [id, held]) { await s.db.prepare("INSERT OR REPLACE INTO inside (item, key, words) VALUES (?1, 'k', 'heliotrope')").bind(i).run(); await s.db.prepare("INSERT INTO pins (account, item, at) VALUES ('acc_ada', ?1, 1)").bind(i).run(); } await s.remove(id); await s.remove(held, T + 20 * DAY); await s.tidy(31);
    assert.deepEqual(await s.kept(), ['itm_held', 'three']); for (const t of ['versions', 'inside', 'pins']) assert.deepEqual((await s.all<{ item: string }>(`SELECT item FROM ${t}`)).map((r) => r.item), [held], t);
  },
  'one more than are kept: the oldest goes, unless something else has it': async (s) => {
    const id = await s.old('itm_a'), other = await s.old('itm_b'), copy = await s.copy('files/itm_b'); assert.equal(VERSIONS, 20); for (const i of [id, other]) for (let n = 1; n <= 20; n++) await s.replace(i, `files/${i}${n}`); assert.equal((await s.versions(id)).length, 20); assert.equal((await s.versions(id)).at(-1), 'itm_a');
    const { journal } = await s.replace(id, 'files/last'); await s.replace(other, 'files/last2'); assert.equal((await s.versions(id)).length, 20); assert.deepEqual((await s.all<{ key: string }>('SELECT key FROM stored WHERE gone IS NOT NULL')).map((r) => r.key), ['files/itm_a'], 'it stops counting at once'); await refused(s.back(id, 'files/itm_a'), /That version isn’t kept any more/);
    await s.tidy(0); assert.ok((await s.kept()).includes('itm_a'), 'and its bytes wait a day'); await s.tidy(1); const kept = await s.kept(); assert.ok(!kept.includes('itm_a')); assert.ok(kept.includes('itm_b')); assert.equal(kept.length, 43); assert.equal(await s.opens(copy), 'itm_b, as it was'); await refused(s.back(id, 'files/itm_a'), /isn’t kept any more/);
    await s.core.ok(ada, 'journal.undo', { params: { id: journal } }); assert.equal(await s.opens(id), 'files/itm_a20, new');
  },
  'a file whose first owner has left InFlite still opens for whoever has a copy, and counts against them': async (s) => {
    const id = await s.old('itm_one', ada, { space: 'spc_home' }), mine = await s.old('itm_mine'); await s.replace(id, 'files/two'); await s.db.prepare("UPDATE stored SET who = 'acc_ada'").run(); const copy = await s.copy('files/itm_one', maya); await s.copy('files/itm_mine'); await s.replace(mine, 'files/mine2');
    await s.core.ok(background(ada, 'system'), 'core.remove'); assert.deepEqual(await s.kept(), ['itm_one', 'two']); assert.equal(await s.opens(copy), 'itm_one, as it was'); assert.equal(await s.opens(id), 'files/two, new'); assert.equal(await s.room(maya), 12); await s.tidy(2, maya); assert.deepEqual(await s.kept(), ['itm_one', 'two']);
    for (const { name } of await s.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'found_%'")) assert.ok(!JSON.stringify(await s.all(`SELECT * FROM "${name}"`)).includes('acc_ada'), name);
  },
  'someone who leaves a space stops being counted for what they left in it': async (s) => {
    await s.old('itm_one', maya, { space: 'spc_home' }); await s.tidy(0, maya); assert.deepEqual([await s.room(maya), await s.room()], [5, 0]); await s.core.ok(maya, 'spaces.leave', { params: { id: 'spc_home', account: 'acc_maya' } }); await s.tidy(2, maya); assert.deepEqual([await s.room(maya), await s.room()], [0, 5]); assert.deepEqual(await s.kept(), ['itm_one']);
  },
  'a copy waiting to be switched to is kept, and one that’s been decided against isn’t': async (s) => {
    const cross = (state: string) => s.db.prepare("INSERT INTO crossings (account, area, state, started) VALUES ('acc_ada', 'files', ?1, 1) ON CONFLICT (account, area) DO UPDATE SET state = excluded.state").bind(state).run(), wait = async (key: string, item: string | null, out: number | null) => { await s.env.FILES.put(`files/${key}`, key); await s.db.batch([s.db.prepare("INSERT INTO stored (key, account, size, mime, made) VALUES (?1, 'acc_ada', 1, 'a/b', 1)").bind(`files/${key}`), s.db.prepare("INSERT INTO carried (account, area, ref, item, kind, key, state, out, at) VALUES ('acc_ada', 'files', ?1, ?2, 'file', ?3, 'copied', ?4, 1)").bind(key, item, `files/${key}`, out)]); };
    await s.old('itm_binned'); await s.remove('itm_binned'); await s.old('itm_erased'); await s.remove('itm_erased'); await known(s.env, { account: ada.account }); await s.db.prepare("UPDATE items SET data = '{\"kind\":\"note\"}' WHERE id = 'itm_erased'").run(); await cross('copying');
    await wait('new', null, null); await wait('named', 'itm_soon', null); await wait('again', 'itm_binned', 2); await wait('no', 'itm_erased', null); await letGo(s.env, ['files/new'], T); await s.tidy(3); assert.deepEqual(await s.kept(), ['again', 'itm_binned', 'named', 'new']);
    await cross('back'); await s.tidy(4); assert.deepEqual(await s.kept(), ['itm_binned', 'named', 'new'], 'nothing’s on its way back for it now'); await s.db.prepare("UPDATE carried SET state = 'found', key = NULL WHERE ref = 'new'").run(); await letGo(s.env, ['files/new'], T + 4 * DAY); assert.deepEqual(await s.kept(), ['itm_binned', 'named']);
  },
  'what was taken back, emptied and then asked for again isn’t said to be here': async (s) => {
    const id = await s.old('itm_one'), cross = (state: string) => s.db.prepare("INSERT INTO crossings (account, area, state, started) VALUES ('acc_ada', 'files', ?1, 1) ON CONFLICT (account, area) DO UPDATE SET state = excluded.state").bind(state).run(); await s.remove(id); await cross('back');
    await s.db.prepare("INSERT INTO carried (account, area, ref, item, kind, key, state, out, at) VALUES ('acc_ada', 'files', 'r', ?1, 'file', 'files/itm_one', 'copied', 2, 1)").bind(id).run(); await s.tidy(31); assert.deepEqual(await s.kept(), []);
    // (asked for again, while the older InFlite can't be reached: the mover goes by this row, so it has to say it isn't here, or it's never copied)
    await cross('copying'); await s.tidy(32); assert.deepEqual(await s.all('SELECT key FROM stored WHERE gone IS NULL'), []); assert.equal(await s.room(), 0);
  },
};
for (const [name, run] of Object.entries(LIFE)) test(name, async () => run(await stage()));

test('an item an older version emptied stops counting, and what it deleted isn’t missed', async () => { const s = await stage(); await s.old('itm_one'); await s.tidy(0); assert.equal(await s.room(), 5); await s.db.prepare("UPDATE items SET deleted = 1, title = '', data = '{\"kind\":\"note\"}'").run(); s.b.kept.clear(); await s.tidy(0.5); assert.equal(await s.room(), 5); await s.tidy(1); assert.equal(await s.room(), 0); await s.tidy(2); assert.deepEqual(await s.all('SELECT * FROM stored'), []); });
test('asking again what files there are changes nothing, and brings back nothing that’s been let go of', async () => {
  const s = await stage(), id = await s.old('itm_one'), look = () => s.all('SELECT * FROM stored'); await known(s.env, { item: id }); const first = await look(); assert.equal(first.length, 1); await known(s.env, { item: id }); await known(s.env, { account: ada.account }); assert.deepEqual(await look(), first); await known(s.env, { account: maya.account }); assert.deepEqual(await look(), first);
  await s.db.prepare('UPDATE stored SET gone = 7').run(); await known(s.env, { account: ada.account }); assert.equal((await look() as { gone: number }[])[0]!.gone, 7);
});
test('bytes that can’t be deleted now are deleted by the next tidying, and nothing fails meanwhile', async () => {
  const s = await stage(), id = await s.old('itm_one'); await s.remove(id); s.b.down = true; const said = await quiet(() => s.tidy(31)); assert.equal(said.length, 1); assert.ok(!said[0]!.includes('files/'), 'the log doesn’t name it'); assert.deepEqual(await s.kept(), ['itm_one']); assert.equal(await s.room(), 0); assert.equal(await s.opens(id), undefined);
  await quiet(() => s.tidy(32)); assert.deepEqual(await s.kept(), ['itm_one']); s.b.down = false; await s.tidy(33); assert.deepEqual(await s.kept(), []); assert.deepEqual(await s.all('SELECT * FROM stored'), []);
});
test('someone goes while the bytes can’t be deleted: it’s done all the same, nothing says whose they were, and the next to be tidied finishes it', async () => {
  const s = await stage(); await s.old('itm_one'); await s.replace('itm_one', 'files/two'); await s.b.put('photos/ada', 'x'); await s.b.put('files/wait', 'x'); await s.b.put('files/half', 'x'); await s.b.put('files/lost', 'x'); await s.db.batch([s.db.prepare("INSERT INTO photos (account, key, v, at) VALUES ('acc_ada', 'photos/ada', 'v', 1)"), s.db.prepare("INSERT INTO carried (account, area, ref, kind, key, state, at) VALUES ('acc_ada', 'files', 'r', 'file', 'files/wait', 'copied', 1)"), s.db.prepare("INSERT INTO uploads (id, account, space, name, mime, size, key, upload, parts, at) VALUES ('upl_half', 'acc_ada', 'acc_ada', 'x', 'a/b', 1, 'files/half', 'u1', 1, 1)"), s.db.prepare("INSERT INTO stored (key, account, size, mime, made) VALUES ('files/lost', 'acc_ada', 1, 'a/b', 1)")]);
  s.b.down = true; const said = await quiet(() => s.core.ok(background(ada, 'system'), 'core.remove')); assert.equal(said.length, 1); assert.equal(s.b.kept.size, 6); const left = await s.all<{ account: string; who: string; gone: number | null }>('SELECT account, who, gone FROM stored'); assert.equal(left.length, 6); assert.ok(left.every((r) => r.account === '' && !r.who.includes('ada') && r.gone !== null));
  s.b.down = false; await s.tidy(2, tom); assert.deepEqual([...s.b.kept.keys()], []); assert.deepEqual(await s.all('SELECT * FROM stored'), []);
});
test('someone who goes leaves nothing at all when all’s well, and going twice is no different', async () => { const s = await stage(); await s.old('itm_one'); for (let i = 0; i < 2; i++) await s.core.ok(background(ada, 'system'), 'core.remove'); assert.deepEqual(await s.all('SELECT * FROM stored'), []); assert.deepEqual(await s.kept(), []); });
test('a copy made, or something put back, just as the bytes go is refused, not left with nothing in it', async () => {
  const s = await stage(), id = await s.old('itm_one'), row = await s.row(id); await known(s.env, { item: id }); await s.db.prepare('DELETE FROM items').run(); await letGo(s.env, ['files/itm_one'], T); assert.deepEqual(await s.kept(), []);
  await refused(s.copy('files/itm_one'), /busy/); assert.deepEqual(await s.all('SELECT id FROM items'), []);
  // (put back from the Bin, while it was being emptied for good)
  await s.db.prepare("INSERT INTO items (id, type, title, space, owner, source, data, seq, created, updated, version, deleted) VALUES ('itm_one', 'document', '', 'acc_ada', 'acc_ada', 'inflite', '{\"kind\":\"note\"}', 1, 1, 1, 2, 1)").run(); assert.equal(taken(s.db, [{ was: { ...row, deleted: 1 }, now: { ...row, version: 3 } }]).length, 2); await refused(s.db.batch(taken(s.db, [{ was: { ...row, deleted: 1 }, now: { ...row, version: 3 } }])), /stale/);
  // (and a version, between its being asked about and its being put back)
  const two = await s.old('itm_two'); await s.replace(two, 'files/new'); const was = await s.row(two), also = await swapped(ctx(s.env, ada, T), was, { ...was, data: was.data.replace('files/new', 'files/itm_two') }); await s.db.prepare("UPDATE stored SET gone = 1 WHERE key = 'files/itm_two'").run(); await refused(s.db.batch(also), /stale/); assert.deepEqual(await s.versions(two), ['itm_two']);
});
test('nobody’s file takes another’s bytes by saying so', async () => { const s = await stage(), id = await s.old('itm_one'); await s.b.put('files/hers', 'x'); await s.db.prepare("INSERT INTO uploads (id, account, space, name, mime, size, key, upload, parts, at) VALUES ('upl_x', 'acc_maya', 'acc_maya', 'x', 'a/b', 1, 'files/hers', '', 1, 1)").run(); await refused(s.back(id, 'files/hers'), /isn’t kept any more/); await refused(s.back(id, 'files/nothing'), /isn’t kept any more/); assert.equal(await s.opens(id), 'itm_one, as it was'); assert.deepEqual(await s.versions(id), []); });
test('one put back while it’s being emptied keeps everything', async () => {
  const s = await stage(), id = await s.old('itm_one'); await s.replace(id, 'files/two'); await s.remove(id); const { all, keys } = await emptying(s.db, [await s.row(id)]); assert.deepEqual(keys.sort(), ['files/itm_one', 'files/two']);
  const e = (await s.core.ok(ada, 'journal.list', { query: { item: id } })).entries[0]!; await s.core.ok(ada, 'journal.undo', { params: { id: e.id } }); await s.db.batch(all); await letGo(s.env, keys, T); assert.equal(await s.opens(id), 'files/two, new'); assert.deepEqual(await s.versions(id), ['itm_one']); assert.deepEqual(await s.kept(), ['itm_one', 'two']); assert.deepEqual(await emptying(s.db, []), { all: [], keys: [] });
});
test('emptied for good and then cut short: the bytes still go, even if nothing had ever counted them', async () => {
  const s = await stage(), id = await s.old('itm_one'); await s.remove(id); await s.db.batch((await emptying(s.db, [await s.row(id)], T)).all); assert.deepEqual(await s.kept(), ['itm_one']); await s.tidy(1); assert.deepEqual(await s.kept(), []); assert.deepEqual(await s.all('SELECT * FROM stored'), []);
});
test('something let go of that’s wanted after all is kept, and more than a thousand go at once', async () => {
  const s = await stage(), id = await s.old('itm_one'); await known(s.env, { item: id }); await s.db.prepare("UPDATE stored SET gone = 1, account = ''").run(); await strays(s.env, 'acc_tom', T); assert.equal(await s.room(), 5); assert.deepEqual(await s.kept(), ['itm_one']);
  const many = Array.from({ length: 1001 }, (_, i) => `files/x${i}`); for (const k of many) s.b.kept.set(k, 'x'); await letGo(s.env, [...many, ...many, 'files/itm_one'], T); assert.deepEqual(await s.kept(), ['itm_one'], 'those with no row go too'); assert.deepEqual(s.b.asked.map((a) => a.length), [1000, 1]);
});
test('a copy of everything names each earlier version, wherever it is, and none that can’t be seen', async () => {
  const s = await stage(), a = await s.old('itm_one'), b = await s.old('itm_two', maya, { space: 'spc_home' }), c = await s.old('itm_three'); for (const [i, k] of [[a, 'files/a'], [b, 'files/b'], [c, 'files/c']] as const) await s.replace(i, k); await s.remove(c); const dump = async (who: Actor) => (await s.core.ok(background(who, 'system'), 'core.export') as { versions: { item: string; name: string; made: number; replaced: number; size: number; mime: string }[] }).versions;
  const [one, ...none] = await dump(ada); assert.deepEqual(none, []); assert.deepEqual([one!.item, one!.name, one!.made, one!.size, one!.mime], [a, 'itm_one.txt', T, 5, 'text/plain']); assert.ok(one!.replaced >= T); assert.deepEqual((await dump(maya)).map((v) => v.item), [b]); await s.db.prepare("DELETE FROM members WHERE account = 'acc_maya'").run(); assert.deepEqual(await dump(maya), []);
});
/** What SQLite says it would do for each thing asked here: nothing about a key is found by reading every item. */
async function plans(db: D1Database) {
  const s = await stage(), seen: string[] = [], prepare = s.db.prepare.bind(s.db); s.db.prepare = ((sql: string) => { seen.push(sql); return prepare(sql); }) as typeof s.db.prepare; await letGo(s.env, ['files/x'], T); await strays(s.env, 'acc_ada', T); await forsaken(s.env, 'acc_ada', T, ['files/y']); assert.ok(seen.length >= 9);
  // (going for good looks through what's stored, twice: once in an account's life)
  for (const sql of seen.filter((q) => !/who = CASE|SELECT key FROM stored WHERE account = \?1 UNION/.test(q))) { const plan = (await db.prepare(`EXPLAIN QUERY PLAN ${sql}`).bind(...(/\?2/.test(sql) ? ['[]', 1] : ['[]'])).all<{ detail: string }>()).results.map((r) => r.detail).join('\n'); assert.doesNotMatch(plan, /SCAN (i|v|c|x|s|stored|items|versions|carried)\b/, `${sql}\n${plan}`); assert.doesNotMatch(plan, /SEARCH i USING INDEX items_owner/, sql); }
}
test('what names a key is looked up, never read through', async () => plans((await stage()).db));
test('what somebody’s Google Drive says of itself is only told on when Storage would say something else', async () => {
  const s = await stage(), GB = 1e9, me = background(ada, 'connector'), told = async (body: object) => { const r = await s.core.call(me, 'drive.told', { body: body as never }); assert.ok(r.ok); return (r.touched ?? []).map(({ space, kind, seq }) => [space, kind, seq]); }, NOTE = [['acc_ada', 'items', undefined]], room = async () => (await s.core.ok(ada, 'files.room')).drive!;
  await s.core.ok(me, 'drive.on', { body: { who: 'ada@example.com' } }); assert.deepEqual(await told({ used: 3.21 * GB, most: 15 * GB }), NOTE, 'the first time');
  for (const more of [0, 4e3, 9e5, 2e7]) assert.deepEqual(await told({ used: 3.21 * GB + more, most: 15 * GB }), [], `${more} bytes more`); assert.equal((await room()).used, 3.23 * GB, 'it’s kept all the same');
  assert.deepEqual(await told({ used: 3.26 * GB, most: 15 * GB }), NOTE); assert.deepEqual(await told({ used: 3.26 * GB, most: 100 * GB }), NOTE); assert.deepEqual(await told({ used: 3.26 * GB, most: null }), NOTE, 'no end to it'); assert.deepEqual(await told({ used: 3.27 * GB, most: null }), []); await told({ used: 3.27 * GB, most: 15 * GB });
  assert.deepEqual(await told({ full: true }), NOTE); assert.deepEqual(await told({ full: true }), []); assert.deepEqual(await told({ used: 3.27 * GB + 5e3, most: 15 * GB }), [], 'fuller still'); assert.deepEqual(await told({ used: 3.27 * GB, most: 15 * GB }), NOTE, 'a little room was made, so it isn’t full any more'); assert.deepEqual(await told({ full: false }), []);
  assert.deepEqual(await told({ folder: 'fld_1' }), NOTE, 'its folder is a link there'); assert.deepEqual(await told({ folder: 'fld_1' }), []); assert.deepEqual(await told({ older: 'fld_2' }), []); assert.deepEqual(await told({ changes: [] }), []);
});
test('a few KB more there, and the one file that waits doesn’t fit: Storage says so, so it’s told', async () => {
  const s = await stage(), GB = 1e9, me = background(ada, 'connector'), told = async (used: number) => { const r = await s.core.call(me, 'drive.told', { body: { used, most: 15 * GB } }); assert.ok(r.ok); return (r.touched ?? []).length; }, full = async () => (await s.core.ok(ada, 'files.room')).drive!.full;
  await s.core.ok(me, 'drive.on', { body: { who: 'ada@example.com' } }); await s.db.prepare('UPDATE drives SET after = 0').run(); await s.old('itm_film', ada, { size: 5000 }); await s.tidy(0); await told(15 * GB - 9000);
  assert.equal(await full(), false); assert.equal(await told(15 * GB - 6000), 0); assert.equal(await full(), false); assert.equal(await told(15 * GB - 4000), 1); assert.equal(await full(), true); assert.equal(await told(15 * GB - 3000), 0); assert.equal(await told(15 * GB - 5000), 1); assert.equal(await full(), false);
});
test('all of it again on a real D1 and a real R2', async () => {
  for (const [name, run] of Object.entries(LIFE)) {
    const mf = new Miniflare(convertV4MiniflareOptions({ cf: false, workers: [{ name: 'core', modules: true, script: 'export default { fetch: () => new Response() }', compatibilityDate: '2026-10-01', d1Databases: { DB: 'core' }, r2Buckets: { FILES: 'files' } }] }));
    try {
      const DB = await mf.getD1Database('DB') as unknown as D1Database, FILES = await mf.getR2Bucket('FILES') as unknown as R2Bucket, dir = new URL('../migrations/', import.meta.url);
      for (const f of readdirSync(dir).sort()) for (const q of readFileSync(new URL(f, dir), 'utf8').replace(/--.*$/gm, '').split(/;\s*(?:\n|$)/)) if (q.trim()) await DB.prepare(q).run();
      if (run === Object.values(LIFE)[0]) await plans(DB);
      await run(await stage({ DB, FILES })).catch((e: Error) => { throw new Error(`${name}: ${e.message}`, { cause: e }); });
    } finally { await mf.dispose(); }
  }
});
