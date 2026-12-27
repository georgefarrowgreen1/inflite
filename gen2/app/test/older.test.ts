// Waiting for someone to sign in to the older InFlite: whatever asked for their passkey carries on by itself, or says what it would have.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { askOlder, older } from '../src/older.ts';

test('whoever asks waits for one sheet, and all of them carry on together', async () => {
  assert.equal(older.value, null); const a = askOlder(), b = askOlder(), sheet = older.peek(); assert.ok(sheet); assert.equal(older.value, sheet, 'one sheet, however many ask'); sheet.done(); await Promise.all([a, b]); assert.equal(older.value, null);
});
test('not now is an answer, and it can be asked again', async () => {
  const a = askOlder(), first = older.value!; first.no(); await assert.rejects(a); assert.equal(older.value, null);
  const b = askOlder(), next = older.value!; assert.notEqual(next, first); first.done(); first.no(); assert.equal(older.value, next, 'an answer to the last one isn’t an answer to this'); next.done(); await b;
});
