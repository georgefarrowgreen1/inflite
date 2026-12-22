import test from 'node:test'; import assert from 'node:assert/strict';
import type { ItemOf } from '@inflite/contract';
import { joinLines, linesOf, mergeHtml, paired } from '../src/words.ts'; import { patched } from '../src/apply.ts'; import { memoryDb } from '../src/db.ts'; import { browser, core, person, rest } from './core.ts';
const p = (...all: string[]) => all.map((x) => `<p>${x}</p>`).join('');

test('a note comes apart into its lines, and goes back together', () => {
  const html = '<h2>To take</h2><ul><li>Milk <b>x2</b></li><li>Eggs<ul><li>Six</li></ul></li></ul><ol><li>One</li></ol><hr><p>So</p>';
  assert.deepEqual(linesOf(html), ['<h2>To take</h2>', '<ul><li>Milk <b>x2</b></li></ul>', '<ul><li>Eggs<ul><li>Six</li></ul></li></ul>', '<ol><li>One</li></ol>', '<hr>', '<p>So</p>']); assert.equal(joinLines(linesOf(html)), html);
  assert.deepEqual(linesOf('Loose <b>words</b><p>Then</p>more'), ['Loose <b>words</b>', '<p>Then</p>', 'more']); assert.deepEqual(linesOf(''), []); assert.deepEqual(linesOf('<p>a<img src="/v2/files/itm_1" alt="1 > 0"></p>'), ['<p>a<img src="/v2/files/itm_1" alt="1 > 0"></p>']);
});
test('what only one of them touched stands, wherever it is', () => {
  const was = p('One', 'Two', 'Three', 'Four'); assert.equal(mergeHtml(was, p('One!', 'Two', 'Three', 'Four'), p('One', 'Two', 'Four', 'Five')), p('One!', 'Two', 'Four', 'Five'));
  assert.equal(mergeHtml(was, was, p('New')), p('New')); assert.equal(mergeHtml(was, p('New'), was), p('New')); assert.equal(mergeHtml(was, '', was), '');
  assert.equal(mergeHtml(p('One', 'Two'), p('One a', 'Two'), p('One', 'Two b')), p('One a', 'Two b'), 'neighbouring lines, one each');
  assert.equal(mergeHtml('<ul><li>Milk</li><li>Eggs</li></ul>', '<ul><li>Milk</li><li>Eggs</li><li>Jam</li></ul>', '<ul><li>Oat milk</li><li>Eggs</li></ul>'), '<ul><li>Oat milk</li><li>Eggs</li><li>Jam</li></ul>');
});
test('both added something in one place: both are there. Both changed one line: it asks', () => {
  assert.equal(mergeHtml(p('One'), p('One', 'Mine'), p('One', 'Theirs')), p('One', 'Theirs', 'Mine')); assert.equal(mergeHtml('', p('Mine'), p('Theirs')), p('Theirs', 'Mine')); assert.equal(mergeHtml(p('One'), p('One', 'Same'), p('One', 'Same')), p('One', 'Same'));
  assert.equal(mergeHtml(p('One', 'Two'), p('One', 'Mine'), p('One', 'Theirs')), null); assert.equal(mergeHtml(p('One', 'Two'), p('One', 'Mine'), p('One')), null, 'a line they took away and this one changed');
});
test('one line spelt two ways isn’t two people’s changes', () => {
  assert.equal(mergeHtml('<div>Hi <b>you</b></div><p>Two</p>', '<p>Hi <strong>you</strong></p><p>Two</p>', '<div>Hi <b>you</b></div><p>Two, there</p>'), '<div>Hi <b>you</b></div><p>Two, there</p>'); assert.equal(mergeHtml('Loose<p>b</p>', '<p>Loose</p><p>b c</p>', 'Loose<p>b</p>'), 'Loose<p>b c</p>');
});
test('pairing gives up on a page of nonsense instead of stopping the browser', () => { const all = (s: string) => Array.from({ length: 3000 }, (_, i) => s + i); assert.equal(paired(all('a'), all('b')), null); assert.deepEqual([...paired(['a', 'b', 'c'], ['b', 'c', 'd'])!], [-1, 0, 1]); });

test('two devices write in different parts of a note while one is offline: nobody’s asked, and nothing’s lost', async () => {
  const server = core(), t = browser(server, memoryDb()).tab(); await t.signedIn(person()); const doc = { type: 'document' as const, title: 'Bags', data: { kind: 'note' as const, body: p('One', 'Two', 'Three') } }, i = (await t.items.make(doc).saved).id;
  server.net = 'down'; t.items.change(i, { data: { body: p('One', 'Two', 'Three, and mine') } }); await rest(); server.there(i, { data: { body: p('One, and theirs', 'Two', 'Three') } }); server.net = 'up'; await t.flush();
  assert.equal(t.problems.value.length, 0); assert.equal((server.items.get(i) as unknown as ItemOf<'document'>).data.body, p('One, and theirs', 'Two', 'Three, and mine'));
});
test('a change made to an older version than this device now has is put with it, not written over it', async () => {
  const server = core(), t = browser(server, memoryDb()).tab(); await t.signedIn(person()); const was = (await t.items.make({ type: 'document', title: 'Bags', data: { kind: 'note', body: p('One', 'Two') } }).saved).item!;
  server.there(was.id, { data: { body: p('One', 'Theirs') } }); await t.pull(); assert.equal((t.item(was.id).item.value as ItemOf<'document'>).data.body, p('One', 'Theirs'));
  const c = t.items.change(was.id, { data: { body: p('One', 'Mine') } }, was); await c.kept; await t.flush(); const [q] = t.problems.value; assert.equal(q?.kind, 'both-edited'); assert.equal((q!.was as ItemOf<'document'>).data.body, p('One', 'Two')); assert.equal((q!.theirs as ItemOf<'document'>).data.body, p('One', 'Theirs'));
});
test('unsealing a note leaves it unsealed here too', () => {
  const i = { id: 'itm_1', type: 'document', title: 'Sealed note', sealed: true, data: { kind: 'note', sealed: 'x' } } as unknown as ItemOf<'document'>, n = patched(i, { title: 'Real', data: { sealed: null, body: '<p>a</p>' } }) as ItemOf<'document'>; assert.deepEqual([n.sealed, n.title, n.data], [false, 'Real', { kind: 'note', body: '<p>a</p>' }]); assert.equal(patched(n, { data: { sealed: 'y' } }).sealed, true);
});
