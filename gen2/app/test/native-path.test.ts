import assert from 'node:assert/strict'; import { test } from 'node:test'; import { pathOf, wayOf } from '../src/native/path.ts';
test('every kind of way comes to moves, lines and curves', () => {
  assert.equal(wayOf('M1 2h3v4H1z'), 'M1 2L4 2L4 6L1 6Z'); assert.equal(wayOf('m1 1 2 2 2-2'), 'M1 1L3 3L5 1'); assert.equal(wayOf('M0 0c1 0 1 1 2 1s1 1 2 1'), 'M0 0C1 0 1 1 2 1C3 1 3 2 4 2'); assert.equal(wayOf('M0 0Q3 3 6 0'), 'M0 0C2 2 4 2 6 0'); assert.equal(wayOf('M0 0q3 3 6 0t6 0'), 'M0 0C2 2 4 2 6 0C8 -2 10 -2 12 0');
  assert.equal(wayOf('M1.5.5l.5-.5'), 'M1.5 0.5L2 0'); assert.equal(wayOf('M1 1L2 2', { a: 2, b: 0, c: 0, d: 2, e: 10, f: 20 }), 'M12 22L14 24'); assert.equal(wayOf(''), '');
});
test('an arc is round, ends where it ends, and may be written tightly', () => {
  const half = wayOf('M0 0a5 5 0 0110 0'), ends = half.match(/-?[\d.]+/g)!.map(Number); assert.equal(half.match(/C/g)!.length, 2); assert.deepEqual(ends.slice(-2), [10, 0]); assert.deepEqual(ends.slice(6, 8), [5, -5], 'over the top of it'); assert.equal(half, wayOf('M0 0a5 5 0 0 1 10 0'));
  const all = wayOf(pathOf('circle', (n) => ({ cx: '10', cy: '10', r: '4' })[n] ?? null)); assert.equal(all.match(/C/g)!.length, 4); assert.ok(all.startsWith('M6 10') && all.endsWith('Z')); assert.equal(wayOf('M0 0A1 1 0 0 0 0 0'), 'M0 0L0 0'); assert.equal(pathOf('rect', (n) => ({ width: '4', height: '2' })[n] ?? null), 'M0 0H4V2H0Z'); assert.equal(pathOf('rect', () => null), '');
});
