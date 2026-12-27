import test from 'node:test'; import assert from 'node:assert/strict'; import type { Item } from '@inflite/contract';
import { DEEP, above, placesFor, startsSaid, under, whyStays } from '../src/parts/tree.ts';
const doc = (id: string, folder?: string, x: Partial<Item> & { kind?: string } = {}) => ({ id, type: 'document', title: id, space: 'me', owner: 'acc_1', readonly: false, sealed: false, ...x, data: { kind: x.kind ?? 'note', ...(folder ? { folder } : {}) } }) as unknown as Item, dir = (id: string, folder?: string, x: Partial<Item> = {}) => doc(id, folder, { ...x, kind: 'folder' }) as Extract<Item, { type: 'document' }>;
const ids = (all: { id: string }[]) => all.map((x) => x.id);

test('everything in a folder, however far down, each folder before what’s in it', () => {
  const house = dir('house'), all = [doc('lease', 'papers'), dir('papers', 'house'), house, doc('key', 'house'), doc('else'), dir('other'), doc('theirs', 'house', { space: 'spc_home' })];
  const got = ids(under(all, house)); assert.deepEqual([...got].sort(), ['key', 'lease', 'papers']); assert.ok(got.indexOf('papers') < got.indexOf('lease')); assert.deepEqual(under(all, dir('other')), []);
  const a = dir('a', 'b'), b = dir('b', 'a'); assert.deepEqual(ids(under([a, b], a)), ['b'], 'and a loop ends');
});
test('what a folder’s in, from the outside', () => { const all = [dir('a'), dir('b', 'a'), dir('c', 'b')]; assert.deepEqual(ids(above(all, 'c')), ['a', 'b', 'c']); assert.deepEqual(above(all, undefined), []); assert.deepEqual(above(all, 'gone'), []); assert.deepEqual(ids(above([dir('a', 'b'), dir('b', 'a')], 'a')), ['b', 'a']); });
test('a folder can go anywhere but in itself, in what’s in it, or too deep', () => {
  const all = [dir('a'), dir('b', 'a'), dir('c', 'b'), dir('d')]; assert.deepEqual(ids(placesFor(all, [all[0]!])), ['d']); assert.deepEqual(ids(placesFor(all, [all[1]!])), ['a', 'd']); assert.deepEqual(ids(placesFor(all, [doc('n')])), ['a', 'b', 'c', 'd']);
  const deep = Array.from({ length: DEEP }, (_, i) => dir(`f${i + 1}`, i ? `f${i}` : undefined)), two = [dir('x'), dir('y', 'x')]; assert.deepEqual(ids(placesFor([...deep, ...two], [two[1]!])).at(-2), 'f15'); assert.equal(ids(placesFor([...deep, ...two], [two[0]!])).filter((x) => x.startsWith('f')).at(-1), 'f14'); assert.equal(placesFor([...deep, ...two], [doc('n')]).length, 18, 'a note goes in the deepest');
});
test('why a folder can’t go with everything in it, before it’s tried', () => {
  assert.equal(whyStays([]), null); assert.equal(whyStays(Array.from({ length: 500 }, (_, i) => doc(`${i}`))), null); assert.equal(whyStays(Array.from({ length: 501 }, (_, i) => doc(`${i}`))), 'There are more than 500 things in it, which is too many to remove at once. Remove some of them first.');
  assert.equal(whyStays([doc('Rota', undefined, { readonly: true, source: 'google-drive', ref: 'f1' })]), '“Rota” comes from Google Drive, and can’t be removed here. Move it out of the folder first.');
});
test('before a route is shared it’s said that where it starts is seen', () => {
  const doc = (title: string, kind: string) => ({ id: title, space: 'me', type: 'document', title, data: { kind } }) as unknown as Item, a = doc('Loop', 'route'), b = doc('Hills', 'route'), note = doc('Notes', 'note');
  assert.equal(startsSaid([note]), ''); assert.match(startsSaid([a]), /see where it starts/); assert.match(startsSaid([note, a]), /where “Loop” starts/); assert.match(startsSaid([a, b, note]), /where the routes start/);
});
