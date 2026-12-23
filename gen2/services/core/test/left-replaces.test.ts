// A file the first InFlite hadn't sent, where files have earlier versions and only so much room: one that takes another's place does it once.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { ada, maya } from './scene.ts'; import { shelf } from './shelf.ts';
const from = 'op-1234567890abcdef';
const stage = async () => { const s = await shelf(), start = (v: string, to: object = {}, who = maya) => s.core.ok(who, 'file.start', { body: { name: 'Lease.txt', size: v.length, mime: 'text/plain', from, ...to } }), rest = async (u: { upload: string; part: number; parts: number }, who = maya) => { assert.deepEqual([u.part, u.parts], [0, 1]); assert.equal((await s.core.raw(who, 'file.part', { params: { id: u.upload, n: 1 }, headers: { 'content-length': '0' } })).status, 200); return s.finish(who, u.upload); }; return { ...s, start2: start, rest }; };

test('one that takes another’s place does it once, however often it’s sent or its answer is lost', async () => {
  const s = await stage(), { id } = await s.up(maya, 'Lease.txt', 'the first'), to = { replaces: id }, u = await s.start2('the second', to); await s.part(maya, u.upload, 'the second'); assert.equal((await s.finish(maya, u.upload)).item.id, id);
  assert.equal((await s.finish(maya, u.upload)).item.id, id, 'its answer was lost'); assert.equal((await s.rest(await s.start2('the second', to))).item.id, id); assert.equal(await s.open(maya, id), 'the second'); assert.equal((await s.earlier(maya, id)).versions.length, 1); assert.equal((await s.core.ok(maya, 'left.find', { query: { part: 'files', ref: from } })).to, `/file/${id}`);
  // (and once it's been replaced again since, it isn't put back)
  await s.up(maya, 'Lease.txt', 'the third', to); await s.rest(await s.start2('the second', to)); assert.equal(await s.open(maya, id), 'the third'); assert.deepEqual(await s.all('SELECT * FROM uploads'), []);
});
test('and in a shared space, where the file is somebody else’s', async () => {
  const s = await stage(), { id } = await s.up(ada, 'Lease.txt', 'the first', { space: 'spc_home' }), to = { replaces: id, space: 'spc_home' }, u = await s.start2('hers', to); await s.part(maya, u.upload, 'hers'); await s.finish(maya, u.upload); assert.equal((await s.rest(await s.start2('hers', to))).item.id, id); assert.equal((await s.earlier(ada, id)).versions.length, 1);
});
test('one that’s given up on, or has stood too long, can be begun again and is kept', async () => {
  const s = await stage(); await s.start2('words'); await s.db.prepare('UPDATE uploads SET at = at - 90000000').run(); const u = await s.start2('words'); await s.part(maya, u.upload, 'words'); const { item } = await s.finish(maya, u.upload); await s.tidy(3, maya); assert.equal(await s.open(maya, item.id), 'words'); assert.equal(s.kept(), 1);
});
test('one there isn’t room for says so, and goes once there is', async () => {
  const s = await stage(); s.env.ROOM_GB = '0.000000004' as never; await assert.rejects(s.start2('words'), /too_big/); s.env.ROOM_GB = '1' as never; const u = await s.start2('words'); await s.part(maya, u.upload, 'words'); assert.equal(await s.open(maya, (await s.finish(maya, u.upload)).item.id), 'words');
});
test('one whose place it can’t take is a file of its own, at the top, and still goes', async () => {
  const s = await stage(), { id } = await s.up(ada, 'Lease.txt', 'Ada’s'); for (const [i, replaces] of [id, 'itm_gone0000000000000000000'].entries()) { const to = { replaces, from: `op-no-place-00000${i}` }, u = await s.start2('hers', to); await s.part(maya, u.upload, 'hers'); const { item } = await s.finish(maya, u.upload); assert.notEqual(item.id, id); assert.equal(item.space, 'me'); assert.equal(await s.open(maya, item.id), 'hers'); assert.equal((await s.rest(await s.start2('hers', to))).item.id, item.id); }
  assert.equal(await s.open(ada, id), 'Ada’s'); assert.ok(!(await s.core.call(maya, 'file.start', { body: { name: 'x', size: 4, mime: 'text/plain', replaces: id } })).ok, 'anyone choosing one here is told');
});
