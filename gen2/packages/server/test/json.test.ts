// JSON from outside is read as it comes, however long, but not however deep.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readJson } from '../src/json.ts';
const nest = (n: number) => '['.repeat(n) + ']'.repeat(n);
test('what’s written is what’s read, whatever’s in its quotes', () => {
  for (const x of [null, 1, 'a', '[{'.repeat(200), 'a \\" [', '\\', { a: ['\\\\', { '"[': 1 }] }, Array(500).fill([[]])]) assert.deepEqual(readJson(JSON.stringify(x)), x);
  for (const x of ['', '"', '"a', '"\\"', '{', '[1,]', ']']) assert.throws(() => readJson(x), SyntaxError, x);
});
test('a hundred deep is read, and no deeper', () => {
  assert.ok(readJson(nest(100))); for (const n of [101, 200_000]) assert.throws(() => readJson(nest(n)), /too deep/); assert.throws(() => readJson(`{"a":${'{"b":'.repeat(150)}1${'}'.repeat(151)}`), /too deep/);
  const t = performance.now(); readJson(JSON.stringify({ a: '\\"'.repeat(1e6) })); assert.ok(performance.now() - t < 1500);
});
