// Nothing's on a page twice, and what a look-up said when it found nothing isn't on it at all.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Block } from '../src/native/parts-mind.ts';
import { onceOnly } from '../src/screens/ask/mind/once.ts';

const list = (id: string, title: string, ...items: string[]): Block => ({ id, b: 'list', title, items, ticks: true }), words = (id: string, text: string, large?: true): Block => ({ id, b: 'words', text, ...(large ? { large } : {}) });
const ours = new Set(['mine']), it = (p: { title: string; says?: string; blocks: Block[] }, misses: string[] = []) => onceOnly(p, { ours, misses });

test('a list that’s put forward isn’t said again under the title or below it', () => {
  const p = it({ title: 'Curry list', says: 'Chicken thighs, rice and coconut milk', blocks: [list('mine', 'Curry list', 'Chicken thighs, 600 g', 'Rice', 'Coconut milk'), list('two', 'Curry list', 'Rice: for the side'), list('three', 'To buy', 'rice', 'coconut milk', 'Naan')] });
  assert.equal(p.says, undefined); assert.deepEqual(p.blocks.map((b) => b.id), ['mine']); assert.equal((p.blocks[0] as { title?: string }).title, undefined, 'the title’s over it already');
});
test('what’s different stays', () => {
  const p = it({ title: 'Curry for four', says: 'It’s mild, so add chilli if you like.', blocks: [list('mine', 'Curry list', 'Rice', 'Coconut milk'), list('how', 'How to cook it', 'Fry the onions', 'Add the rice'), words('w', 'It takes about 40 minutes.')] });
  assert.equal(p.says, 'It’s mild, so add chilli if you like.'); assert.deepEqual(p.blocks.map((b) => b.id), ['mine', 'how', 'w']); assert.equal((p.blocks[0] as { title?: string }).title, 'Curry list');
});
test('what a look-up said when it had nothing never shows', () => {
  const p = it({ title: 'Free tonight', says: 'There’s nothing here called “people”.', blocks: [words('a', 'There’s nothing here called “people”.\nYou’re free from six.'), list('b', 'Found', 'There’s nothing here called “title”.')] }, ['There’s nothing here called “people”.', 'There’s nothing here called “title”.']);
  assert.equal(p.says, undefined); assert.deepEqual(p.blocks, [words('a', 'You’re free from six.')]);
});
test('a heading over nothing goes, and lines start as lines do', () => {
  const p = it({ title: 'Weekend bag', blocks: [words('h', 'Clothes', true), list('l', 'Clothes', 'two shirts', 'iPhone charger', 'Two shirts', 'socks'), words('e', 'And', true)] }); assert.deepEqual(p.blocks.map((b) => b.id), ['l']); assert.deepEqual((p.blocks[0] as { items: string[] }).items, ['Two shirts', 'iPhone charger', 'Socks']);
});
