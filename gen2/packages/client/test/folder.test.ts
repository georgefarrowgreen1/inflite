// A folder removed with everything in it, on the real core: gone from every screen at once, connection or not, and back whole.
import test from 'node:test'; import assert from 'node:assert/strict';
import { ada, maya, shared, world } from './both.ts'; import { rest, until } from './core.ts';
import type { AnswerOf } from '@inflite/contract'; import { memoryDb } from '../src/db.ts';
const doc = (title: string, data: object = { kind: 'note', body: '<p>Milk</p>' }, space = 'me') => ({ type: 'document' as const, title, space, data }) as never;
type Bin = AnswerOf<'bin.list'>;
/** House, with Garden in it: a note in each, and one that's in neither. */
async function house(space = 'me', db = memoryDb()) {
  const w = world(); if (space !== 'me') await shared(w.env, space, 'Home', [[ada, 'owner'], [maya, 'edit']]); const a = await w.device(ada, db), make = async (t: string, data?: object) => (await a.items.make(doc(t, data, space)).saved).id;
  const top = await make('House', { kind: 'folder' }), sub = await make('Garden', { kind: 'folder', folder: top }), lease = await make('Lease', { kind: 'note', body: '', folder: top }), beans = await make('Beans', { kind: 'note', body: '', folder: sub }), other = await make('Other');
  const lib = a.route('library.get', { query: {} }), inside = a.route('library.get', { query: { folder: top } }), bin = a.route('bin.list', { query: {} }); for (const r of [lib, inside, bin]) { r.use(); await r.refresh(); }
  const titles = (r: typeof lib) => r.data.value!.items.map((x) => x.title), binned = () => (bin.data.value as Bin).items.map((x) => [x.title, x.inside, x.mine]), here = async () => (await a.items.all()).map((i) => i.title).sort(); await rest();
  return { w, a, top, sub, lease, beans, other, lib, inside, bin, titles, binned, here, ids: [top, sub, lease, beans] };
}
test('with no connection a folder and all that’s in it goes from every screen, is in the Bin as one, and all of it goes there later', async () => {
  const { w, a, top, ids, lib, inside, bin, titles, binned, here } = await house(); a.net.up = false; const c = a.items.remove(top, { all: true }); assert.equal(a.item(top).item.value, null); await until(() => ids.every((id) => a.item(id).item.value === null)); await c.kept; await rest();
  assert.deepEqual([titles(lib), titles(inside), binned(), await here(), a.waiting.value], [['Other'], [], [['House', 3, true]], ['Other'], 1]); assert.deepEqual(bin.data.value!.kinds, [{ kind: 'file', count: 1, mine: 1 }]);
  a.net.up = true; await a.flush(); await c.saved; assert.deepEqual([titles(lib), binned(), await here()], [['Other'], [['House', 3, true]], ['Other']]); await bin.refresh(); assert.deepEqual(binned(), [['House', 3, true]]); assert.deepEqual((await w.list(ada, 'me')).map((i) => i.title), ['Other']); assert.deepEqual(a.problems.value, []);
});
for (const sent of [false, true]) test(`taken back ${sent ? 'after it had gone' : 'before it went'}, everything’s where it was`, async () => {
  const { w, a, top, sub, beans, titles, inside, here, binned } = await house(); a.net.up = sent; const c = a.items.remove(top, { all: true }); await c.kept; await rest(); if (sent) await c.saved; await c.undo(); a.net.up = true; await a.flush(); await until(async () => (await here()).length === 5);
  assert.deepEqual([(await w.get(ada, beans)).data.folder, (await w.get(ada, sub)).data.folder], [sub, top]); assert.equal(a.item(beans).item.value?.title, 'Beans'); await inside.refresh(); assert.deepEqual(titles(inside).sort(), ['Garden', 'Lease']); assert.deepEqual(binned(), []); assert.equal(a.waiting.value, 0);
});
test('closed before it’s sent and opened again: it’s still gone, all of it, and goes once, though the answer’s lost', async () => {
  const db = memoryDb(), { w, a, top, ids } = await house('me', db); a.net.up = false; await a.items.remove(top, { all: true }).kept; await rest(); assert.equal(await a.items.unremove(ids[2]!), false, 'what went with it isn’t a removal of its own');
  const b = await w.device(ada, db, { reachable: () => false }); for (const id of ids) b.item(id); await rest(); assert.deepEqual([(await b.items.all()).map((i) => i.title), ids.map((id) => b.item(id).item.value), b.waiting.value], [['Other'], [null, null, null, null], 1]);
  a.net.lose = 1; a.net.up = true; await a.flush(); await until(() => !a.waiting.value); assert.deepEqual([(await w.list(ada, 'me')).map((i) => i.title), a.problems.value], [['Other'], []]);
});
test('a folder made here and never sent goes with what was put in it, which was there already', async () => {
  const w = world(), a = await w.device(ada), { id } = await a.items.make(doc('Lease')).saved; a.net.up = false; const f = a.items.make(doc('House', { kind: 'folder' })); await f.kept; await a.items.change(id, { data: { folder: f.id } }).kept; await rest(); const c = a.items.remove(f.id, { all: true }); await c.kept; await rest();
  assert.deepEqual([await a.items.all(), a.problems.value], [[], []]); a.net.up = true; await a.flush(); await c.saved; assert.deepEqual([await w.list(ada, 'me'), a.problems.value], [[], []]); await c.undo(); await until(async () => (await w.list(ada, 'me')).length === 2);
});
test('something moved out of it on another device meanwhile stays, here too', async () => {
  const { w, a, top, lease } = await house('spc_home'), m = await w.device(maya); a.net.up = false; const c = a.items.remove(top, { all: true }); await c.kept; await rest(); assert.equal(a.item(lease).item.value, null); m.item(lease); await rest(); await m.items.change(lease, { data: { folder: null } }).saved;
  a.net.up = true; await a.pull(); await until(() => a.item(lease).item.value?.title === 'Lease'); await a.flush(); await c.saved; await a.pull(); assert.equal(a.item(lease).item.value?.title, 'Lease'); assert.deepEqual((await w.list(ada, 'spc_home')).map((i) => i.title).sort(), ['Lease', 'Other']);
});
test('without being told to take it all, a folder with things in it is refused, and nothing’s lost', async () => {
  const { a, top, here } = await house(); a.items.remove(top); await until(() => a.problems.value.length === 1); assert.equal((await here()).length, 5);
});
test('another tab sees all of it go, before it’s sent and after, and come back', async () => {
  const { a, top, lease, beans } = await house(), b = a.tab(); await b.start(); for (const id of [top, lease, beans]) b.item(id); await rest(); const bin = b.route('bin.list', { query: {} }); await bin.refresh(); const is = () => [top, lease, beans].map((id) => b.item(id).item.value?.title ?? null);
  a.net.up = false; const c = a.items.remove(top, { all: true }); await c.kept; await until(() => is().every((x) => !x)); a.net.up = true; await a.flush(); assert.equal((await c.saved).with?.length, 3); await rest(); assert.deepEqual([is(), bin.data.value!.items.map((x) => [x.title, x.inside])], [[null, null, null], [['House', 3]]]);
  await c.undo(); await until(() => is().join() === 'House,Lease,Beans'); assert.deepEqual(bin.data.value!.items, []);
});
test('put back from the Bin with no connection, when it hadn’t gone yet; and nothing to take back once it has', async () => {
  const { a, other, binned, titles, lib } = await house(); a.net.up = false; await a.items.remove(other).kept; await rest(); assert.deepEqual(binned(), [['Other', 0, true]]); assert.equal(await a.items.unremove(other), true); assert.deepEqual([binned(), titles(lib).includes('Other'), a.waiting.value], [[], true, 0]);
  a.net.up = true; await a.items.remove(other).saved; assert.equal(await a.items.unremove(other), false); assert.deepEqual(binned(), [['Other', 0, true]]);
});
for (const up of [true, false]) test(`shared, then removed with everything in it, ${up ? 'while there’s a connection' : 'with none'}: a sealed note that was in it stays where it was, here as it does there`, async () => {
  const w = world(); await shared(w.env, 'spc_home', 'Home', [[ada, 'owner'], [maya, 'edit']]); const a = await w.device(ada), top = (await a.items.make(doc('House', { kind: 'folder' })).saved).id, plain = (await a.items.make(doc('Lease', { kind: 'note', body: '', folder: top })).saved).id;
  const own = (await a.items.make({ type: 'document', title: '', sealed: true, data: { kind: 'note', sealed: 'words', folder: top } } as never).saved).id; await a.items.change(top, { space: 'spc_home' }).saved; await a.items.change(plain, { space: 'spc_home', data: { folder: top } }).saved; await a.pull(); for (const id of [top, plain, own]) a.item(id); await rest(); assert.deepEqual([(await w.get(ada, plain)).space, (await w.get(ada, own)).space], ['spc_home', 'me']);
  a.net.up = up; const c = a.items.remove(top, { all: true }); await c.kept; await rest(); assert.equal(a.item(plain).item.value, null); assert.equal(a.item(own).item.value?.id, own); assert.deepEqual((await a.items.all()).map((i) => i.id), [own]);
  a.net.up = true; await a.flush(); await c.saved; await a.pull(); assert.equal(a.item(own).item.value?.id, own); assert.deepEqual((await a.items.all()).map((i) => i.id), [own]); assert.equal((await w.get(ada, own)).id, own);
});
