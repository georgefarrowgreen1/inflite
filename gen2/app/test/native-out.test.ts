// How a page the app draws opens an address (../src/native/out.ts): by a link that's pressed, which the app takes for a tap, and never by moving the page itself. Nothing in it is real.
import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { test } from 'node:test'; import './native-world.ts';
const { openOut } = await import('../src/native/out.ts');

test('a web page, an email, a phone number and a map are each a link that’s pressed; somewhere in InFlite is gone to', () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'document'), at = Object.getOwnPropertyDescriptor(globalThis, 'location'), pressed: string[] = [], went: string[] = [], one = (to: string) => { pressed.length = went.length = 0; openOut(to, { go: (x) => went.push(x) }); return [...pressed, ...went.map((x) => `go ${x}`)]; };
  Object.defineProperty(globalThis, 'location', { configurable: true, value: new URL('https://inflite.example/mail/t_1') }); Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => ({ href: '', click() { pressed.push(this.href); } }) } });
  try {
    for (const to of ['http://club.example/rides', 'https://shop.example/a?b=1#c', 'mailto:priya@lake.example', 'tel:+441539000000', 'https://maps.apple.com/?daddr=The%20Mill', 'maps://?q=Mill', '/v2/files/fil_1']) assert.deepEqual(one(to), [to]);
    assert.deepEqual(one('https://inflite.example/item/itm_1?on=2027-01-01#top'), ['go /item/itm_1?on=2027-01-01#top']); assert.deepEqual(one('/people'), ['go /people']);
    for (const to of ['javascript:void 0', 'data:text/html,hello', 'file:///etc/hosts', 'shoebox://', 'http://', '']) assert.deepEqual(one(to).filter((x) => !x.startsWith('go /')), []);
  } finally { for (const [k, d] of [['document', had], ['location', at]] as const) if (d) Object.defineProperty(globalThis, k, d); else Reflect.deleteProperty(globalThis, k); }
});
test('no page the app draws opens one any other way', () => {
  const dir = new URL('../src/native/', import.meta.url), wrong = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && f !== 'out.ts').flatMap((f) => { const s = readFileSync(new URL(f, dir), 'utf8'); return /\blocation\s*(?:\.\s*href\s*)?=[^=]|\blocation\.(?:assign|replace)\(|\bwindow\.open\(|createElement\('a'\)/.test(s) ? [f] : []; });
  assert.deepEqual(wrong, []);
});
