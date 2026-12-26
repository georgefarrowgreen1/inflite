// The hellos on the way in: which there are at an hour, in what order, and with whose name.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { HELLOS, hellos, hourAt } from '../src/parts/hellos.ts';

const any = HELLOS.filter((x) => x[1] === undefined).length;
test('there are twenty, each once, and none that wouldn’t fit', () => {
  assert.equal(HELLOS.length, 20); assert.equal(new Set(HELLOS.map((x) => x[0])).size, 20); for (const [s] of HELLOS) assert.ok(s.length <= 20, s);
});
test('at every hour the first is one that’s for then, the rest are all there once, and none is for another time', () => {
  for (let h = 0; h < 24; h++) for (const chance of [() => 0, Math.random]) {
    const all = hellos(h, 'Maya', chance), first = HELLOS.find((x) => x[0].replace('@', 'Maya') === all[0])!; assert.notEqual(first[1], undefined, `${h}: ${all[0]}`); assert.equal(new Set(all).size, all.length); assert.ok(all.length > any);
    const says = (s: string) => all.some((x) => x.startsWith(s)); assert.deepEqual([says('Good morning'), says('Good afternoon'), says('Good evening'), says('Still up')], [h >= 5 && h < 12, h >= 12 && h < 17, h >= 17 && h < 22, h >= 23 || h < 4], String(h));
  }
});
test('their first name where it’s known, and nothing left in its place where it isn’t', () => {
  for (const name of [undefined, null, '', '  ']) for (let h = 0; h < 24; h++) for (const s of hellos(h, name)) assert.doesNotMatch(s, /@|, *$|,\?/, s);
  assert.ok(hellos(9, 'Maya Rider').includes('Good morning, Maya')); assert.ok(hellos(9).includes('Good morning')); assert.ok(hellos(1).includes('Still up?')); assert.ok(hellos(9, '$& Lind').includes('Hello, $&'));
});
test('it’s the hour where they are', () => { const at = Date.parse('2026-12-25T23:30:00Z'); assert.equal(hourAt(at, 'Europe/London'), 23); assert.equal(hourAt(at, 'Europe/Paris'), 0); assert.equal(hourAt(at, 'America/New_York'), 18); });
