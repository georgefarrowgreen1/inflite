// A file the first InFlite hadn't sent, which came here from the device; then its address was given back, and its own page sent it there as well. The ordinary
// copy finds it there, and it's still one file here.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { MIN, crossing, part } from './carrying.ts';
const WORDS = '2,410 mm\n';
/** Somebody whose files live here now, and what a device had sends as it does. */
async function stage() {
  const t = await crossing(); assert.equal((await t.all()).state, 'on');
  const sent = async (from: string, name: string, v: string, to: object = {}) => { const u = await t.core.ok(t.bare, 'file.start', { body: { name, size: v.length, mime: 'text/plain', from, ...to } }); await t.part(t.bare, u.upload, v); const { item } = await t.finish(t.bare, u.upload); await t.settled(); return item.id; };
  const looked = async (left: string[] = []) => { t.pass(61 * MIN); const a = await t.all(); assert.equal(a.state, 'on'); assert.deepEqual(a.left, left); return a; }, named = async (name: string) => (await t.live()).filter((x) => x.title.startsWith(name)).map((x) => x.id);
  return { ...t, sent, looked, named };
}

test('sent from here first, and there by its own page after: one file, and the same one', async () => {
  const s = await stage(), id = await s.sent('op-alcove-0000000000', 'Alcove.txt', WORDS); s.hands.file('alcove', 'Alcove.txt', 'text/plain', WORDS);
  const a = await s.looked(); assert.deepEqual(await s.named('Alcove'), [id]); assert.deepEqual(part(a, 'files'), [7, 7]); assert.equal(await s.open(s.bare, id), WORDS); await s.tidied(); assert.equal((await s.core.ok(s.bare, 'left.find', { query: { part: 'files', ref: s.id('alcove') } })).to, `/file/${id}`);
  // (it's theirs from then on, as they had it here first: what's done to it there goes beside it, and going back leaves it)
  await s.looked(); assert.deepEqual(await s.named('Alcove'), [id]); s.hands.replace(s.id('alcove'), '2,412 mm\n'); await s.looked(); const both = await s.named('Alcove'); assert.equal(both.length, 2); assert.equal(await s.open(s.bare, id), WORDS); assert.equal(await s.open(s.bare, both.find((x) => x !== id)!), '2,412 mm\n'); await s.tidied();
  await s.go('back'); assert.deepEqual(await s.named('Alcove'), [id]); await s.looked(); assert.equal((await s.named('Alcove')).length, 2); await s.tidied();
});
test('what’s kept can’t be read just then: it waits, and is one all the same', async () => {
  const s = await stage(), id = await s.sent('op-alcove-0000000000', 'Alcove.txt', WORDS), get = s.b.get, key = [...s.b.kept.keys()].at(-1); s.hands.file('alcove', 'Alcove.txt', 'text/plain', WORDS); s.b.get = (async (k: string, o: object) => { if (k === key) throw new Error('R2 is away'); return get(k, o); }) as never;
  s.pass(61 * MIN); await assert.rejects(s.all(), (e: { code?: string }) => e.code === 'busy'); assert.deepEqual(await s.named('Alcove'), [id]); s.b.get = get; await s.looked(); assert.deepEqual(await s.named('Alcove'), [id]); await s.tidied();
});
test('in a folder it’s the same, and one they’ve renamed or removed here since doesn’t come again', async () => {
  const s = await stage(), folder = s.item('house'), id = await s.sent('op-one-00000000000', 'One.txt', WORDS, { folder }), gone = await s.sent('op-two-00000000000', 'Two.txt', WORDS), named = await s.sent('op-three-000000000', 'Three.txt', WORDS); await s.remove(s.bare, gone); await s.alter(s.bare, named, { title: 'Alcove, measured.txt' });
  s.hands.file('one', 'One.txt', 'text/plain', WORDS, { parentId: s.id('house') }); s.hands.file('two', 'Two.txt', 'text/plain', WORDS); s.hands.file('three', 'Three.txt', 'text/plain', WORDS); await s.looked(['1 you’ve removed here is left out.']); assert.deepEqual([await s.named('One'), await s.named('Two'), await s.named('Three'), await s.named('Alcove')], [[id], [], [], [named]]); await s.tidied();
});
test('anything that isn’t that very file is one of its own, and two there that are alike are two', async () => {
  const s = await stage(), id = await s.sent('op-alcove-0000000000', 'Alcove.txt', WORDS); s.hands.file('other', 'Alcove.txt', 'text/plain', '2,411 mm\n'); s.hands.file('name', 'Shelf.txt', 'text/plain', WORDS); await s.looked(); assert.deepEqual((await s.named('Alcove')).length, 2); assert.equal((await s.named('Shelf')).length, 1);
  s.hands.file('same', 'Alcove.txt', 'text/plain', WORDS); s.hands.file('again', 'Alcove.txt', 'text/plain', WORDS); await s.looked(); const all = await s.named('Alcove'); assert.equal(all.length, 3); assert.ok(all.includes(id)); await s.tidied();
});
test('one that took another’s place, here and then there: nothing’s put beside it', async () => {
  const s = await stage(), id = s.item('sizes'), name = s.hands.get(s.id('sizes'))!.name, was = (await s.earlier(s.bare, id)).versions.length; assert.equal(await s.sent('op-sizes-00000000000', name, WORDS, { replaces: id }), id); s.hands.replace(s.id('sizes'), WORDS); const n = (await s.live()).length; await s.looked();
  assert.equal((await s.live()).length, n); assert.equal(await s.open(s.bare, id), WORDS); assert.equal((await s.earlier(s.bare, id)).versions.length, was + 1); await s.tidied();
});
