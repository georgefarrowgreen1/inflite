// One source giving what another gave (../src/source.ts): asked for by InFlite itself only.
import test from 'node:test'; import assert from 'node:assert/strict'; import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import { ada, envWith } from './scene.ts';
test('handing things from one source to another is between services, and until it’s built it says so', async () => {
  const core = tester('core', handlers, envWith()), body = { from: 'gen1-day', to: 'mail', refs: ['bill:1'], at: '2026-12-21T09:00:00.000Z', day: '2026-12-21' }, r = await core.call(ada, 'source.hand', { body }), s = await core.call(background(ada, 'system'), 'source.hand', { body });
  assert.ok(!r.ok && r.error.code === 'not_found'); assert.ok(!s.ok && s.error.code === 'cannot' && /can’t do that yet/.test(s.error.message));
});
