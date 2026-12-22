// The iPhone app's colours and spaces are the design system's, and the files that say so are up to date.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { resolve } from 'node:path';
import { launch, looks, swift } from '../ios-look.mjs';
const root = resolve(import.meta.dirname, '../..'), css = readFileSync(resolve(root, 'packages/ui/src/tokens.css'), 'utf8');

test('the files in ios/ are what the tokens say now', () => { for (const [name, text] of Object.entries(looks(css))) assert.equal(readFileSync(resolve(root, name), 'utf8'), text, `${name}: run node tools/ios-look.mjs`); });
test('a colour has its light and dark halves, and what it is with more contrast', () => {
  const s = swift(css.replace('--ground: light-dark(#f3f1ee, #0d1020)', '--ground: light-dark(#ABCDEF, #012345)')); assert.match(s, /static let ground = made\(0xabcdef, 0x012345\)\n/);
  assert.match(s, /static let lime = made\(0x([\da-f]{6}), 0x\1\)\n/); assert.match(s, /static let mut = made\(0x[\da-f]{6}, 0x[\da-f]{6}, 0x[\da-f]{6}, 0x[\da-f]{6}\)\n/);
  for (const n of ['ground', 'surface', 'sunk', 'ink', 'mut', 'line', 'navy', 'onNavy', 'lime', 'onLime', 'link', 'rain', 'bad', 'warn', 'space1', 'space7', 'corner', 'tap']) assert.match(s, new RegExp(`static let ${n}\\b`), n);
});
test('sizes are the seven, each nearest to one of the phone’s own, smallest first', () => { const s = swift(css); assert.deepEqual([...s.matchAll(/return \.(\w+)\n/g)].map((m) => m[1]), ['footnote', 'subheadline', 'callout', 'body', 'title2', 'title', 'largeTitle']); assert.match(s, /space4: CGFloat = 16\n/); assert.match(s, /tap: CGFloat = 44\n/); });
test('the opening colour is the ground', () => { const x = JSON.parse(launch(css.replace('light-dark(#f3f1ee, #0d1020)', 'light-dark(#abcdef, #012345)'))); assert.deepEqual(x.colors.map((c: { color: { components: { red: string; blue: string } } }) => [c.color.components.red, c.color.components.blue]), [['0xAB', '0xEF'], ['0x01', '0x45']]); });
test('a token that’s gone or can’t be read stops it, and says which', () => { assert.throws(() => swift(css.replace('--rain:', '--wet:')), /--rain/); assert.throws(() => swift(css.replace(/--lime: [^;]+/, '--lime: hotpink')), /--lime/); });
