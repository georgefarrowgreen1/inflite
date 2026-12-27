// Which way one screen gives way to the next, without a browser: how it looks is held by tests/e2e/motion.test.ts.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { look } from '../src/router.ts'; import { moveOf } from '../src/motion.ts';

const DAY = '2026-12-25', of = (was: string, to: string, by = 1, room: 'phone' | 'middle' | 'wide' = 'phone', under?: string) => { const from = look(was, under); return moveOf(from, look(to, from.under), by, room, DAY); };
test('on a phone an item grows out of its list and goes back into it, whichever way it’s shut', () => {
  assert.equal(of('/library', '/note/doc_1'), 'grow'); assert.equal(of('/note/doc_1', '/library', -1, 'phone', '/library'), 'shrink'); assert.equal(of('/note/doc_1', '/library', 0, 'phone', '/library'), 'shrink', 'when it was the first thing opened');
  assert.equal(of('/library', '/note/doc_1', -1), 'over', 'with no line to grow from'); assert.equal(of('/item/itm_1', '/item/itm_2', 1, 'phone', '/'), 'item'); assert.equal(of('/item/itm_1', '/item/itm_2', 0, 'phone', '/'), null, 'one in another’s place'); assert.equal(of('/item/itm_1', '/item/itm_1?on=2026-12-26', 1, 'phone', '/'), null);
});
test('beside its list nothing flies: only what comes up over a list, where there’s no room beside it', () => {
  for (const [a, b, by] of [['/library', '/note/doc_1', 1], ['/note/doc_1', '/library', -1], ['/note/doc_1', '/note/doc_2', 1]] as const) assert.equal(of(a, b, by, 'wide', a.startsWith('/note') ? '/library' : undefined), null, `${a} ${b}`);
  assert.equal(of('/library', '/note/doc_1', 1, 'middle'), 'over'); assert.equal(of('/note/doc_1', '/library', -1, 'middle', '/library'), null); assert.equal(of('/weather', '/weather/map', 1, 'wide'), 'over', 'a deep app’s is over it on any screen');
});
test('another place is quiet, and another day goes to the side it’s on', () => {
  for (const room of ['phone', 'middle', 'wide'] as const) { assert.equal(of('/', '/library', 1, room), 'place'); assert.equal(of('/library', '/', -1, room), 'place'); }
  assert.deepEqual([of('/', '/week'), of('/week', '/month'), of('/month', '/'), of('/', '/day/2026-12-26'), of('/day/2026-12-26', '/'), of('/week/2026-12-28', '/week/2026-12-21')], ['on', 'on', 'back', 'on', 'back', 'back']);
  assert.equal(of('/day/2026-12-26', '/day/2026-12-28', -1), 'on', 'it’s the day that says which, not Back');
});
test('and nothing moves for what isn’t a change of place, or while riding', () => {
  assert.equal(of('/library', '/library?kind=note'), null); assert.equal(of('/', '/day/2026-12-25'), null); assert.equal(of('/', '/new'), null); assert.equal(of('/', '/week', 0), null, 'one in another’s place');
  for (const at of ['/fitness/record', '/astra/ride', '/astra/garage', '/astra/phone', '/welcome', '/privacy']) { assert.equal(of('/', at), null, at); assert.equal(of(at, '/', -1), null, at); }
});
