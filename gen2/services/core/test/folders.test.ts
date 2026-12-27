// Folders inside folders, one removed with all that's in it, and what someone keeps at the top of their Library.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, ItemPatch } from '@inflite/contract';
import { code, stage, type Stage } from './shelf-bin.ts'; import { ada, maya, tom } from './scene.ts';
const move = async (s: Stage, id: string, folder: string | null, more: Partial<ItemPatch> = {}, who: Actor = ada) => { const { version } = await s.item(id); return s.core.ok(who, 'items.change', { params: { id }, body: { version, data: { folder }, ...more } }); };
const inside = async (s: Stage, id: string) => (JSON.parse((await s.item(id)).data) as { folder?: string }).folder;
const chain = async (s: Stage, n: number, name: string, into?: string) => { const all: string[] = []; for (let i = 0; i < n; i++) all.push(await s.folder(`${name}${i + 1}`, { folder: all.at(-1) ?? into })); return all; };

test('a folder can’t go in itself, or in something inside it', async () => {
  const s = await stage(), [a, b, c] = await chain(s, 3, 'F') as [string, string, string]; for (const to of [a, b, c]) await assert.rejects(move(s, a, to), /cannot: A folder can’t go inside itself\./); assert.equal(await inside(s, a), undefined); await move(s, c, a); await move(s, b, c); assert.deepEqual([await inside(s, b), await inside(s, c)], [c, a]); await move(s, b, null); assert.equal(await inside(s, b), undefined);
});
test('not even when two devices each do half of it at once', async () => {
  const s = await stage(), a = await s.folder('A'), b = await s.folder('B'), batch = s.db.batch.bind(s.db); let first = true; s.db.batch = (async (all: D1PreparedStatement[]) => { if (first) { first = false; await move(s, b, a); } return batch(all); }) as typeof s.db.batch;
  assert.equal(await code(move(s, a, b)), 'changed_elsewhere'); assert.deepEqual([await inside(s, a), await inside(s, b)], [undefined, a]); await assert.rejects(move(s, a, b), /inside itself/); assert.deepEqual(await s.shelf(), ['A']); assert.deepEqual((await s.all('SELECT * FROM guard')), []);
});
test('sixteen deep, and not seventeen, counting what’s in it', async () => {
  const s = await stage(), all = await chain(s, 16, 'F'); await assert.rejects(s.folder('F17', { folder: all[15] }), /That’s too many folders deep\. Sixteen is the most\./); const [x] = await chain(s, 3, 'X'); for (const [at, ok] of [[13, false], [12, true]] as const) { const r = move(s, x!, all[at]!); if (ok) await r; else await assert.rejects(r, /too many folders deep/); }
  assert.equal(await inside(s, x!), all[12]); await s.note('A note goes in the last one', { folder: all[15] });
});
test('only in a folder, in the same space, that’s here', async () => {
  const s = await stage(), a = await s.folder('A'), note = await s.note('N'), ours = await s.folder('Ours', { space: 'spc_home' }), hers = await s.folder('Hers', { who: maya }), gone = await s.folder('Gone'); await s.remove(gone);
  await assert.rejects(move(s, a, note), /That isn’t a folder/); await assert.rejects(move(s, a, ours), /That folder is in another space/); for (const id of [gone, hers, 'itm_never']) await assert.rejects(move(s, a, id), /not_found: That folder isn’t here any more/); await move(s, a, ours, { space: 'spc_home' }); assert.equal(await inside(s, a), ours);
  // (one made with no connection, in a folder that's gone since: it's kept, and it's in the Library)
  const late = await s.folder('Late', { folder: gone }); assert.ok((await s.shelf()).includes('Late')); assert.equal(await inside(s, late), gone); await assert.rejects(s.folder('X', { folder: note }), /That isn’t a folder/);
});
test('a folder that went into the Bin in a loop with one that’s left is never lost', async () => {
  const s = await stage(), a = await s.folder('A'), b = await s.folder('B', { folder: a }); await s.db.batch([s.db.prepare("UPDATE items SET data = json_set(data, '$.folder', ?2) WHERE id = ?1").bind(a, b)]); await s.remove(a, 1); assert.deepEqual((await s.list()).items.map((i) => [i.title, i.inside]), [['A', 1]]); assert.equal((await s.back(a)).count, 2); assert.deepEqual(await s.shelf(), ['A']); assert.deepEqual(await s.shelf({ folder: a }), ['B']);
});
test('removed with everything in it, however far down, in one go', async () => {
  const s = await stage(), [a, b, c] = await chain(s, 3, 'F') as [string, string, string], n = await s.note('Deep', { folder: c }), t = await s.put({ type: 'task', title: 'Ring', data: { from: n } }), was = await s.item(a);
  assert.equal(await code(s.core.ok(ada, 'items.remove', { params: { id: a }, query: { version: was.version } })), 'cannot', 'only when that’s what was asked'); const r = await s.core.ok(ada, 'items.remove', { params: { id: a }, query: { version: was.version, all: '1' } }); assert.equal(r.count, 4);
  const rows = await Promise.all([a, b, c, n].map(s.item)); assert.equal(new Set(rows.map((x) => x.deleted)).size, 1); assert.equal(new Set(rows.map((x) => x.seq)).size, 4); assert.equal((await s.item(t)).deleted, null); assert.deepEqual((await s.core.ok(ada, 'search', { query: { q: 'deep' } })).results, []);
  const sync = await s.core.ok(ada, 'sync.pull', { query: { since: 'me:1' } }); assert.deepEqual(sync.spaces[0]!.gone.sort(), [b, c, n, a].filter((x) => rows.some((y) => y.id === x && y.seq > 1)).sort()); assert.equal((await s.core.ok(ada, 'items.remove', { params: { id: t }, query: { version: 1 } })).count, 1);
});
test('five hundred things go, and one more is refused with nothing removed', async () => {
  const s = await stage(), a = await s.folder('Lots'), fill = async (n: number) => { const v = [a, JSON.stringify(Array.from({ length: n }, (_, i) => i))]; await s.db.prepare(`INSERT INTO items (id, type, title, space, owner, data, seq, created, updated) SELECT 'itm_x' || value, 'document', 'x', 'acc_ada', 'acc_ada', json_object('kind', 'note', 'folder', ?1), 1, 1, 1 FROM json_each(?2)`).bind(...v).run(); await s.db.prepare("INSERT INTO links (item, other) SELECT 'itm_x' || value, ?1 FROM json_each(?2)").bind(...v).run(); }; await fill(501);
  await assert.rejects(s.remove(a), /cannot: That folder has more than 500 things in it\. Remove some of what’s inside first\./); assert.deepEqual(await s.all('SELECT id FROM items WHERE deleted IS NOT NULL'), []); await s.db.prepare("DELETE FROM items WHERE id = 'itm_x500'").run(); assert.equal((await s.remove(a, 1)).count, 501); assert.equal((await s.back(a)).count, 501); assert.deepEqual(await s.names(), []);
});
test('nothing goes that can’t: something its source keeps, someone who can only look, or a version that’s moved on', async () => {
  const s = await stage(), a = await s.folder('A', { space: 'spc_home' }), n = await s.note('Fixed', { folder: a, space: 'spc_home' }); await assert.rejects(s.remove(a, 0, tom), /not_allowed/); await s.db.prepare('UPDATE items SET readonly = 1 WHERE id = ?1').bind(n).run(); await assert.rejects(s.remove(a), /cannot: “Fixed” comes from somewhere else, and can’t be removed here\. Move it out of the folder first\./); assert.equal((await s.item(a)).deleted, null);
  await s.db.prepare('UPDATE items SET readonly = 0 WHERE id = ?1').bind(n).run(); assert.equal(await code(s.core.ok(ada, 'items.remove', { params: { id: a }, query: { version: 9, all: '1' } })), 'changed_elsewhere');
  // (something in it is changed just as it goes: it goes as it is by then)
  const batch = s.db.batch.bind(s.db); let first = true; s.db.batch = (async (all: D1PreparedStatement[]) => { if (first) { first = false; await s.core.ok(maya, 'items.change', { params: { id: n }, body: { version: 1, title: 'Changed' } }); } return batch(all); }) as typeof s.db.batch; assert.equal((await s.remove(a, 1)).count, 2); await s.back(a); assert.deepEqual(await s.shelf({ folder: a }), ['Changed']);
});
test('put back where it no longer fits, a folder is in the Library', async () => {
  const s = await stage(), all = await chain(s, 15, 'F'), top = await chain(s, 2, 'X'), [a] = await chain(s, 2, 'A', top[1]); await s.remove(a!, 1); await move(s, top[0]!, all[13]!); const r = await s.back(a!); assert.deepEqual([r.folder, r.count], [false, 2]); assert.ok((await s.shelf()).includes('A1'));
});

test('kept at the top: theirs alone, the last one first, and only what they can still see', async () => {
  const s = await stage(), pin = (id: string, on = true, who = ada) => s.core.ok(who, 'items.pin', { params: { id }, body: { on } }), top = async (query: Record<string, unknown> = {}, who = ada) => (await s.core.ok(who, 'library.get', { query })).pinned.map((i) => i.title);
  const house = await s.folder('House'), lease = await s.file('Lease.pdf', 'files/l', { folder: house }), note = await s.note('Plan', { space: 'spc_home' }), trip = await s.put({ type: 'trip', title: 'Whitby', data: { parts: [] } }), dinner = await s.put({ type: 'place', title: 'Hall', data: { lat: 1, lon: 1 } }), secret = await s.note('Secret');
  for (const [i, id] of [lease, note, trip, house].entries()) { await pin(id); await s.db.prepare('UPDATE pins SET at = ?2 WHERE item = ?1').bind(id, i + 1).run(); } await pin(lease); assert.deepEqual(await top(), ['House', 'Whitby', 'Plan', 'Lease.pdf'], 'pinned again, it stays where it was'); assert.deepEqual(await top({}, tom), []); await pin(note, true, tom); assert.deepEqual(await top({}, tom), ['Plan'], 'someone who can only look may');
  assert.deepEqual(await top({ kind: 'file' }), ['House', 'Lease.pdf']); assert.deepEqual(await top({ kind: 'note' }), ['Plan']); assert.deepEqual(await top({ folder: house }), ['Lease.pdf']); assert.deepEqual(await top({ space: 'spc_home' }), ['Plan']); const page = await s.core.ok(ada, 'library.get', { query: { limit: 1 } }); assert.equal(page.pinned.length, 4); assert.deepEqual((await s.core.ok(ada, 'library.get', { query: { limit: 1, cursor: page.next! } })).pinned, [], 'with the first page only');
  assert.equal(await code(pin(dinner)), 'cannot'); assert.equal(await code(pin(secret, true, tom)), 'not_found'); assert.equal((await s.core.ok(ada, 'library.get')).pinned.find((i) => i.title === 'House')!.detail, '1 thing');
  await s.remove(trip, 1); assert.deepEqual(await top(), ['House', 'Plan', 'Lease.pdf']); await s.back(trip); assert.deepEqual(await top(), ['House', 'Whitby', 'Plan', 'Lease.pdf'], 'put back, it’s where it was'); await pin(trip, false); await pin(trip, false); assert.deepEqual(await top(), ['House', 'Plan', 'Lease.pdf']);
  await s.core.ok(tom, 'spaces.leave', { params: { id: 'spc_home', account: tom.account } }); assert.deepEqual(await top({}, tom), []); await pin(note, false, tom);
});
test('a hundred things at the top is the most', async () => {
  const s = await stage(); await s.db.prepare("INSERT INTO items (id, type, title, space, owner, data, seq, created, updated) SELECT 'itm_x' || value, 'document', 'x', 'acc_ada', 'acc_ada', '{\"kind\":\"note\"}', 1, 1, 1 FROM json_each(?1)").bind(JSON.stringify(Array.from({ length: 100 }, (_, i) => i))).run(); await s.db.prepare("INSERT INTO pins (account, item, at) SELECT 'acc_ada', id, 1 FROM items").run();
  const one = await s.note('One more'); await assert.rejects(s.core.ok(ada, 'items.pin', { params: { id: one }, body: { on: true } }), /cannot: You have a hundred things at the top already\. Take one away first\./); await s.core.ok(ada, 'items.pin', { params: { id: 'itm_x1' }, body: { on: true } }); await s.core.ok(ada, 'items.pin', { params: { id: 'itm_x1' }, body: { on: false } }); await s.core.ok(ada, 'items.pin', { params: { id: one }, body: { on: true } });
});
