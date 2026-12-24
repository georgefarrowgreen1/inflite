// The addresses this answers at, and which of them people should be at.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { movedTo, oursOf } from '../src/old.ts';
test('it answers at its own address and any beside it', () => { assert.deepEqual(oursOf({ ORIGIN: 'https://2.inflite.ai', ALSO: 'https://inflite.ai, https://a.example,' }), ['https://2.inflite.ai', 'https://inflite.ai', 'https://a.example']); assert.deepEqual(oursOf({ ORIGIN: 'https://a.example', ALSO: '' }), ['https://a.example']); assert.deepEqual(oursOf({}), ['https://2.inflite.ai']); });
test('nobody’s sent on until it’s said, in so many words, and then only to an address that’s this InFlite’s', async (t) => {
  const get = t.mock.method(globalThis, 'fetch', async () => Response.json({ app: '2.5.1', build: '2.5.1', min: null })); for (const SEND_ON of [undefined, '', '0', 'true']) assert.equal(await movedTo({ ORIGIN: 'https://inflite.ai', SEND_ON }), null); assert.equal(get.mock.callCount(), 0, 'nor is anything asked'); assert.equal(await movedTo({ SEND_ON: '1' }), null);
  assert.equal(await movedTo({ ORIGIN: 'https://inflite.ai', SEND_ON: '1' }), 'https://inflite.ai'); get.mock.mockImplementation(async () => Response.json({ build: 'f00d', min: null })); assert.equal(await movedTo({ ORIGIN: 'https://inflite.ai', SEND_ON: '1' }), null);
});
