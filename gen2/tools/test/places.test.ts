import { test } from 'node:test'; import assert from 'node:assert/strict';
import { MOVED, isOld, look, ways } from '../../app/src/router.ts'; import { oldPlace } from '../../packages/contract/src/old.ts'; import { PLACES } from '../../services/web/src/pages.ts';

test('the front door knows every place the app has, and no others', () => {
  const app = new Set([...ways.map((w) => w.at), ...Object.keys(MOVED)].map((p) => p.split('/')[1]!));
  // (and the older one's folders that people have links to. What's in them the app works out)
  const old = ['atlas', 'calendar', 'hive', 'os', 'pigeon', 'roof', 'today', 'tracker']; for (const p of old) for (const at of [`/${p}`, `/${p}/`]) { assert.ok(isOld(at), at); assert.ok(oldPlace('today', at, ''), at); }
  assert.deepEqual([...PLACES].sort(), [...app, ...old].sort());
  assert.ok([...app].every((p) => !old.includes(p)));
  for (const to of Object.values(MOVED)) assert.ok(PLACES.has(to.split(/[/?]/)[1]!), to);
});
test('an address that moved, and was the first generation’s too, goes to one place whichever table is asked', () => {
  let both = 0; for (const [from, to] of Object.entries(MOVED)) { const x = oldPlace('today', from, ''); if (x && 'to' in x) { both++; assert.equal(x.to, to, from); } } assert.ok(both > 5);
});
test('an address that’s moved goes to one the app has, in one step', () => { for (const [from, to] of Object.entries(MOVED)) { assert.notEqual(look(to).list.screen, 'not-found', to); assert.ok(!MOVED[to.split('?')[0]!], `${from} goes on to another`); } });
test('Chat’s addresses are the app’s to answer: a chat, what’s about it, and a link someone was sent', () => {
  const is = (path: string) => { const w = look(path); return [w.pane?.screen, w.pane?.params, w.inside, PLACES.has(path.split('/')[1]!)]; };
  assert.deepEqual(['/people/chat/cht_1', '/people/group/cht_2/about', '/people/ask'].map(is), [['chat', { kind: 'chat', id: 'cht_1' }, undefined, true], ['chat', { kind: 'group', id: 'cht_2', about: 'yes' }, '/people/group/cht_2', true], ['ask-link', {}, undefined, true]]);
});
