// A letter that came as a page of its own, as its words for the iPhone app (src/native/letter-words.ts): made from the site's own clean copy of it, so nothing else it carries comes too.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { placeOf, wordsOf, type Shown } from '../src/native/letter-words.ts'; import type { Leaf } from '@inflite/ui/more/mail-html.ts'; import type { Part } from '../src/native/paper.ts'; import { isPaper } from './native-good.ts';

const t = (nodeValue: string): Leaf => ({ nodeType: 3, nodeName: '#text', nodeValue, childNodes: [] }), e = (nodeName: string, kids: (Leaf | string)[] = [], of: Record<string, string> = {}): Leaf => ({ nodeType: 1, nodeName, childNodes: kids.map((k) => typeof k === 'string' ? t(k) : k), getAttribute: (k) => of[k] ?? null });
const read = (kids: (Leaf | string)[], pictures: Shown[] = []) => { const went: Record<string, string> = {}, parts = wordsOf(e('DIV', kids), pictures, { pic: (src) => src.startsWith('data:image/') ? `key:${src.length}` : undefined, out: (to, name) => { went[name] = to; return name; } }); isPaper({ at: '/mail/thr_1', title: 'A letter', look: 'plain', parts }, true); return { parts, went }; };
const said = (ps: Part[]) => ps.map((p) => p.k === 'say' ? `${p.dot ? `${p.dot} ` : ''}${p.quote ? '> ' : ''}${p.text}` : p.k);

test('its words, lists and quotes are each what they were', () => {
  const { parts } = read([e('H1', ['Spring fair']), e('P', ['Come & see ', e('B', ['the lambs']), '.', e('BR'), 'From ten.']), e('UL', [e('LI', ['Cake']), e('LI', ['Tea'])]), e('OL', [e('LI', ['Park']), e('LI', ['Walk up'])]), e('BLOCKQUOTE', [e('P', ['Is it on?'])])]);
  assert.deepEqual(said(parts), ['Spring fair', 'Come & see the lambs.\nFrom ten.', '• Cake', '• Tea', '1. Park', '2. Walk up', '> Is it on?']); assert.deepEqual((parts[1] as { runs: unknown }).runs, [{ t: 'Come & see ' }, { t: 'the lambs', b: true }, { t: '.\nFrom ten.' }]);
});
test('a link goes nowhere till it’s pressed, and only where a link may; somebody’s address is written to from here', () => {
  const { parts, went } = read([e('P', ['See ', e('A', ['the map'], { href: 'https://fair.example/map?a=1&b=2' }), ', write to ', e('A', ['Ada'], { href: 'mailto:ada@lind.example?subject=Hi' }), ' or ', e('A', ['this'], { href: 'javascript:alert(1)' })])]), runs = (parts[0] as { runs: { t: string; href?: string; press?: string }[] }).runs;
  assert.deepEqual(Object.values(went), ['https://fair.example/map?a=1&b=2']); assert.equal(runs.find((r) => r.t === 'the map')!.press, Object.keys(went)[0]); assert.equal(runs.find((r) => r.t === 'Ada')!.href, '/mail/new?to=ada%40lind.example'); assert.doesNotMatch(JSON.stringify([parts, went]), /javascript/);
});
test('what it would run, hide or fetch isn’t there', () => {
  const { parts, went } = read([e('STYLE', ['p{color:red}']), e('SCRIPT', ['steal()']), e('FORM', [e('INPUT', [], { value: 'x' }), 'Your name']), e('IFRAME', ['inside']), t(placeOf(7)), e('P', ['Hello'])]); assert.deepEqual(said(parts), ['Your name', 'Hello']); assert.deepEqual(went, {});
});
test('a picture it brought is where it was; one from outside is only opened where such things are; and a dot nobody can see is neither', () => {
  const { parts, went } = read([e('P', ['Here: ', placeOf(0), ' and after']), t(placeOf(1)), t(placeOf(2)), t(placeOf(3))], [{ src: 'data:image/png;base64,AA', says: 'The barn', wide: 300, tall: 200 }, { src: 'https://fair.example/lamb.png', says: 'A lamb', wide: 0, tall: 0 }, { src: 'https://fair.example/seen.gif', says: '', wide: 1, tall: 1 }, { src: 'file:///etc/x.png', says: 'no', wide: 9, tall: 9 }]);
  assert.deepEqual(said(parts), ['Here:', 'image', 'and after', 'list']); assert.deepEqual(parts[1], { id: 'picture:1', k: 'image', pic: 'key:24', says: 'The barn', shape: 1.5 }); assert.deepEqual(Object.values(went), ['https://fair.example/lamb.png']); assert.deepEqual((parts[3] as { rows: { title: string }[] }).rows.map((r) => r.title), ['A lamb']);
});
test('one with nothing in it says so', () => { assert.deepEqual(said(read([e('P', ['  '])]).parts), ['There are no words in this message.']); });
test('one that’s made of nothing but pictures still leads where they did', () => {
  const link = (to: string, n: number) => e('A', [t(placeOf(n))], { href: to }), { parts, went } = read([e('P', [link('https://shop.example/sale', 0)]), e('P', [link('https://shop.example/stop', 1)]), e('P', [link('https://shop.example/seen', 2)])], [{ src: 'data:image/png;base64,AA', says: 'The sale', wide: 600, tall: 200 }, { src: 'https://shop.example/a.png', says: '', wide: 0, tall: 0 }, { src: 'https://shop.example/dot.gif', says: '', wide: 1, tall: 1 }]);
  assert.deepEqual(said(parts), ['image', 'The sale', 'A picture that’s a link', 'list']); const pressed = parts.flatMap((p) => p.k === 'say' ? (p.runs ?? []).map((r) => went[r.press!]) : []); assert.deepEqual(pressed, ['https://shop.example/sale', 'https://shop.example/stop']);
});
