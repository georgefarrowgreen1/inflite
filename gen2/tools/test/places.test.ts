import { test } from 'node:test'; import assert from 'node:assert/strict';
import { MOVED, ways } from '../../app/src/router.ts'; import { PLACES } from '../../services/web/src/pages.ts';

test('the front door knows every place the app has, and no others', () => {
  const app = new Set([...ways.map((w) => w.at), ...Object.keys(MOVED)].map((p) => p.split('/')[1]!)); assert.deepEqual([...PLACES].sort(), [...app].sort());
  for (const to of Object.values(MOVED)) assert.ok(PLACES.has(to.split(/[/?]/)[1]!), to);
});
