// What gives things some weight, without a browser. How it looks is held by tests/e2e/fluid.test.ts.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { speedOf, sprung } from '../src/more/spring.ts'; import { moved } from '../src/more/fluid.ts';

test('a spring starts where it is, ends where it’s going, and only goes past when it’s asked to', () => {
  assert.deepEqual([sprung(0), sprung(1), sprung(-1), sprung(2)], [0, 1, 0, 1]); let was = 0; for (let t = 0; t <= 1; t += .02) { const x = sprung(t); assert.ok(x >= was && x <= 1, `${t}: ${x}`); was = x; }
  assert.ok(sprung(.3) > .6, 'most of the way is soon done'); assert.ok(Math.max(...Array.from({ length: 50 }, (_, i) => sprung(i / 50, .4))) > 1.01);
});
test('how fast it was going is how fast it’s going now: a pause before letting go is no throw', () => {
  const at = (...all: [number, number][]) => all.map(([at, to]) => ({ at, to })); assert.equal(speedOf(at([0, 0], [16, 16], [32, 32]), 40), 1); assert.equal(speedOf(at([0, 0], [16, 160]), 400), 0); assert.equal(speedOf([], 0), 0);
  assert.ok(speedOf(at([0, 0], [500, 200], [520, 180], [540, 160]), 545) < 0, 'only its last moment counts');
});
test('what stayed in a list, what came, and when there’s nothing to move', () => {
  assert.equal(moved(['a', 'b'], ['a', 'b']), null); assert.equal(moved(['a', 'b'], ['c', 'd']), null, 'another list'); assert.equal(moved(['a'], []), null);
  assert.deepEqual(moved(['a', 'b', 'c'], ['a', 'c']), { stayed: [['a', 0], ['c', 2]], came: [] }); assert.deepEqual(moved(['a', 'b'], ['n', 'b', 'a']), { stayed: [['b', 1], ['a', 0]], came: ['n'] });
});
