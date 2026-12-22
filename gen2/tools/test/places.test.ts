import { test } from 'node:test'; import assert from 'node:assert/strict';
import { MOVED, look, ways } from '../../app/src/router.ts'; import { PLACES } from '../../services/web/src/pages.ts';

test('the front door knows every place the app has, and no others', () => {
  const app = new Set([...ways.map((w) => w.at), ...Object.keys(MOVED)].map((p) => p.split('/')[1]!)); assert.deepEqual([...PLACES].sort(), [...app].sort());
  for (const to of Object.values(MOVED)) assert.ok(PLACES.has(to.split(/[/?]/)[1]!), to);
});
test('an address that’s moved goes to one the app has, in one step', () => { for (const [from, to] of Object.entries(MOVED)) { assert.notEqual(look(to).list.screen, 'not-found', to); assert.ok(!MOVED[to.split('?')[0]!], `${from} goes on to another`); } });
