import { test } from 'node:test'; import assert from 'node:assert/strict';
import { couldBe, follows, handed, takes, whenThere } from '../src/parts/fit/straight.ts'; import { mayDo } from '../src/parts/getting-in.ts';
const c = (over: object = {}) => [{ id: 'garmin', state: 'on' }, { id: 'wahoo', name: 'Wahoo', reads: ['activity'], writes: [], signIn: 'oauth', kind: 'rides', state: 'on', takes: ['workout'], ...over }] as never;
test('straight to a Wahoo only when it’s connected and has said it may, and offered only when it could be connected', () => {
  assert.equal(takes(c(), 'wahoo', 'workout'), true); assert.equal(takes(c(), 'wahoo', 'route'), false); for (const state of ['off', 'soon', 'paused', 'signed-out']) assert.equal(takes(c({ state }), 'wahoo', 'workout'), false, state); assert.equal(takes(undefined, 'wahoo', 'workout'), false);
  assert.deepEqual(['off', 'soon', 'on', 'paused'].map((state) => couldBe(c({ state }), 'wahoo')), [true, false, false, false]); assert.deepEqual((['ride', 'run', 'swim', 'strength'] as const).map(follows), [true, true, false, false]);
});
test('when it’ll be there: a Wahoo looks a week ahead', () => {
  const T = '2026-12-21'; for (const day of [undefined, T, '2026-12-27', '2026-12-01']) assert.equal(whenThere(day, T), 'It’s there the next time your Wahoo is on Wi-Fi, under Planned workouts.'); assert.equal(whenThere('2026-12-30', T), 'It’s there from Thursday 24 December, under Planned workouts.'); assert.equal(whenThere('2026-12-28', T), 'It’s there from tomorrow, under Planned workouts.');
});
test('a route handed over has its file whole, and no climb when nobody knows it', () => {
  const bytes = Uint8Array.from({ length: 20000 }, (_, i) => i % 256), x = handed('itm_r', { title: 'Hill', line: [[54.1, -2.2], [54.2, -2.2]], heights: null, distance: 11000, climb: null } as never, bytes); assert.deepEqual([x.start, x.distance, 'climb' in x], [{ lat: 54.1, lon: -2.2 }, 11000, false]); assert.deepEqual(new Uint8Array(Buffer.from(x.file, 'base64')), bytes);
});
test('its page says it’s sent things, and changes nothing else', () => { assert.deepEqual(mayDo((c({ takes: ['workout', 'route'] }) as never[])[1]!), ['Reads rides and training.', 'Puts a workout or a route there when you send one. Changes nothing else.']); assert.deepEqual(mayDo((c({ takes: [] }) as never[])[1]!).at(-1), 'Never changes anything there.'); });
