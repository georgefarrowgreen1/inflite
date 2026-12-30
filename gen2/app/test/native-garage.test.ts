// Astra's garage as the app has it: read off the engine's own screen (../src/native/engine.ts), with each colour as itself.
import { fixture } from './native-studio-made.ts'; import { madeUp } from './native-good.ts';
import { test } from 'node:test'; import assert from 'node:assert/strict'; 
import { inkIn, paintsOf } from '../src/native/studio-inks.ts'; import type { Part } from '../src/native/paper.ts';
// @ts-expect-error (the engine is plain JavaScript)
const { kitColour } = await import('../../packages/astra/engine/alpine-rider.js') as { kitColour: (n: number) => string };
const KITS = ['Ember', 'Lagoon', 'Iris', 'Gold', 'Sky', 'Rose', 'Carbon', 'Lime', 'Frost'], items = KITS.map((label, i) => ({ id: String(i), label })), inks = Object.fromEntries(KITS.map((_, i) => [String(i), kitColour(i)]));

test('a list of colours is what they are, and one of their own is among them until another’s chosen', () => {
  const p = paintsOf({ label: 'Jersey', on: '2', items }, inks, 'rgb(133, 82, 235)')!; assert.equal(p.on, '2'); assert.deepEqual(p.items[2], { id: '2', label: 'Iris', ink: '#8552eb' }); assert.equal(p.items.length, 9);
  const own = paintsOf({ label: 'Jersey', on: '2', items: [...items, { id: '2', label: 'Custom' }] }, inks, 'rgb(1, 2, 3)')!; assert.equal(own.on, 'custom'); assert.deepEqual(own.items.at(-1), { id: 'custom', label: 'Custom', ink: '#010203' }); assert.equal(new Set(own.items.map((x) => x.id)).size, own.items.length);
  assert.equal(paintsOf({ label: 'Jersey', on: '0', items: [{ id: '0', label: 'Something new' }] }, {}, ''), null); assert.equal(inkIn('none'), undefined);
});
test('the garage, for the app’s own tests to draw', () => {
  const was = madeUp('read-garage'), parts = was.parts.map((x): Part => x.k === 'pick' && /^(Jersey|Frame colour)$/.test(x.label) ? { id: x.id, k: 'paints', ...paintsOf({ ...x, on: x.label === 'Jersey' ? '4' : '0', items }, inks, '')! } : x);
  fixture('garage', { ...was, at: '/astra/garage', parts: [...parts, { id: 'foot', k: 'acts', acts: was.acts! }], acts: [] }); assert.equal(parts.filter((x) => x.k === 'paints').length, 2); assert.equal(was.acts![0]!.kind, 'go'); assert.ok(parts.some((x) => x.k === 'model'));
});
