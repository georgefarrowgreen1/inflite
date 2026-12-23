// How something stands, as text: always a word as well as a shape, and the same word wherever it's said.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { every, h, heard, text, ui } from './draw.ts';
const shape = (html: string) => every(html, /<svg[^>]*>(.*?)<\/svg>/).join('');

test('how a part stands is a word as well as a shape, and no two are alike', () => {
  const all = (['fine', 'slow', 'down', 'unknown'] as const).map((state) => text(h(ui.StateMark, { state }))); assert.deepEqual(all.map(heard), ['Working', 'Slow', 'Not working', 'Couldn’t tell']); assert.equal(new Set(all.map(shape)).size, 4); assert.ok(all.every((x) => /<svg[^>]*aria-hidden/.test(x)));
  assert.equal(heard(text(h(ui.StateMark, { state: 'slow', detail: '2.1 s' }))), 'Slow, 2.1 s');
});
test('a verdict is a heading with what stands behind it, whichever of the two asks', () => {
  for (const state of ['fine', 'trouble', 'some', 'down', 'works', 'unknown'] as const) { const x = text(h(ui.Verdict, { state, title: '2 things need you', detail: 'Everything else is fine.' })); assert.deepEqual(every(x, /<h2[^>]*>(.*?)<\/h2>/), ['2 things need you']); assert.equal(heard(x), '2 things need you Everything else is fine.'); assert.ok(shape(x)); }
  assert.ok(!text(h(ui.Verdict, { state: 'fine', title: 'Everything’s working' })).includes('<p>')); const look = (state: 'trouble' | 'down' | 'fine') => shape(text(h(ui.Verdict, { state, title: 'x' }))); assert.equal(look('trouble'), look('down')); assert.notEqual(look('fine'), look('down'));
});
