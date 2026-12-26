// Which address someone comes back to after signing in to another service.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { homeOf } from '../src/left.ts';
const env = { ORIGIN: 'https://2.inflite.ai', ORIGINS: 'https://2.inflite.ai, https://inflite.ai' };
test('it’s the one they left from, and only if it’s ours', () => {
  assert.equal(homeOf(env, 'https://inflite.ai'), 'https://inflite.ai'); assert.equal(homeOf(env, 'https://2.inflite.ai'), 'https://2.inflite.ai');
  for (const no of ['', 'null', 'https://inflite.ai.example', 'https://inflite.ai/', 'http://inflite.ai', 'https://chat.inflite.ai', 'https://2.inflite.ai, https://inflite.ai']) assert.equal(homeOf(env, no), 'https://2.inflite.ai', no);
  assert.equal(homeOf({}, 'https://2.inflite.ai'), 'https://inflite.ai', 'with nothing set, it’s where InFlite is'); assert.equal(homeOf({ ORIGIN: 'https://x.example' }, ''), 'https://x.example');
});
