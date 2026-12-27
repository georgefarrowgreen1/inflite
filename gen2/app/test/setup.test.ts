// What's left to set up: worked out from what's there, and what of it Day still shows once it's been put away.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { FEW, WEEK, leftOf, onDay } from '../src/parts/setup.ts';
type Who = Parameters<typeof leftOf>[0]; const has = { password: false, passkeys: 1, recovery: true, trusted: 0, gen1: false }, who = (x: Partial<Who> = {}): Who => ({ has, epoch: 1, role: 'member', home: { label: 'Reading', lat: 51, lon: -1 }, ...x }), ids = (...a: Parameters<typeof leftOf>) => leftOf(...a)?.map((x) => x.id);

test('nothing’s left when it’s all there, and nothing’s said until it’s known', () => {
  assert.deepEqual(ids(who(), true, 'on'), []); assert.equal(leftOf(who(), undefined, 'on'), null); assert.equal(leftOf(who(), true, undefined), null);
  assert.deepEqual(ids(who({ home: null }), null, null), ['home'], 'what can’t be found out isn’t asked for');
});
test('each is there for its own reason, what matters most first', () => {
  assert.deepEqual(ids(who({ has: { ...has, passkeys: 0, recovery: false }, epoch: undefined, home: null }), false, 'off'), ['passkey', 'key', 'back', 'home', 'calendar', 'notices']); assert.deepEqual(ids(who({ epoch: 0 }), true, 'on'), ['key']);
  for (const [x, left] of [[{ recovery: false }, ['back']], [{ recovery: false, trusted: 1 }, []], [{ recovery: false, passkeys: 2 }, []], [{ passkeys: 0 }, ['passkey']]] as const) assert.deepEqual(ids(who({ has: { ...has, ...x } }), true, 'on'), left, JSON.stringify(x));
  for (const s of ['on', 'blocked', 'install', 'cannot', 'refused', 'soon']) assert.deepEqual(ids(who(), true, s), [], `${s}: this device couldn’t`);
});
test('a recovery key that was made here and never said to be kept isn’t a way back in, but anything else they have is', () => {
  const of = (x: object) => leftOf(who({ has: { ...has, ...x } }), true, 'on', true)!.map((l) => l.id); assert.deepEqual(of({}), ['back']); assert.deepEqual(of({ trusted: 1 }), []); assert.deepEqual(of({ passkeys: 2 }), []);
});
test('a guest isn’t asked to connect anything, and isn’t kept waiting to be told so', () => { assert.deepEqual(ids(who({ role: 'guest', home: null }), undefined, 'on'), ['home']); });
test('put away, only what a lost device would cost comes back, and not for a week', () => {
  const all = leftOf(who({ has: { ...has, recovery: false }, home: null }), false, 'off')!, now = 1e12, of = (shut: boolean, until: number) => onDay(all, shut, until, now).map((x) => x.id); assert.ok(all.length > FEW);
  assert.equal(of(false, 0).length, 4); assert.deepEqual(of(true, now + WEEK), []); assert.deepEqual(of(false, now + 1), [], 'here at once, before InFlite has heard'); assert.deepEqual(of(true, now), ['back']); assert.deepEqual(of(true, 0), ['back'], 'on their other devices too');
});
