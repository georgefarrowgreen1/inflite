// What the first generation hadn't sent from a device: anything it would have taken itself has to fit through here.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { LeftThing, routes } from '../src/index.ts';

const KEY = '0'.repeat(32), record = (value: unknown) => ({ as: 'record', key: KEY, kind: 'notes', id: KEY, version: 1, value, deleted: false });
test('the longest note the first generation keeps can be sent, words, checklist and all', () => {
  const note = { title: 'Trip', body: 'a'.repeat(64_000), checklist: Array.from({ length: 200 }, () => ({ text: 'b'.repeat(500), done: false })) }; assert.ok(LeftThing.safeParse(record(note)).success); assert.ok(routes['left.send'].body.safeParse({ things: [record(note)] }).success);
});
test('a record is measured as it’s sent, in bytes, and one past what was ever taken is refused', () => {
  assert.ok(LeftThing.safeParse(record('a'.repeat(512 * 1024 - 2))).success); assert.ok(!LeftThing.safeParse(record('a'.repeat(512 * 1024 - 1))).success); assert.ok(!LeftThing.safeParse(record('é'.repeat(300 * 1024))).success);
  assert.ok(!LeftThing.safeParse({ as: 'action', key: KEY, make: true, action: null, version: null, body: { notes: 'a'.repeat(65_536) } }).success, 'something to do is never as long as that');
});
