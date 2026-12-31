import { test } from 'node:test'; import assert from 'node:assert/strict';
import { signOf } from '../src/screens/ask/mind/sign.ts';
const of = (title: string, more: object = {}) => signOf({ id: 'itm_1', type: 'event', title, ...more });
test('an event is drawn as what its name says it is', () => {
  assert.deepEqual(['Ada’s train', 'Dinner with Ada', 'Long ride', 'Drive to Leeds', 'Collect the wheel', 'Easy run', 'Dentist'].map((x) => of(x)), ['train', 'meal', 'bike', 'car', 'bag', 'shoes', 'day']);
});
test('what’s sealed is drawn as any other, and a to-do as a to-do', () => { assert.equal(of('Train to Leeds', { sealed: true }), 'day'); assert.equal(of('Book the train', { type: 'task' }), 'check'); });
