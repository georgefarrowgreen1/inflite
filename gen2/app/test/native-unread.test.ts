// What the iPhone app can't be given to draw is counted by the sort of address and what it was (src/native/unread.ts, stand-in.ts), and never by anything that was on it.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { missed, patternOf } from '../src/native/stand-in.ts'; import { unread } from '../src/native/unread.ts';

test('the sort of address says nothing of whose, or which', () => { assert.deepEqual(['/mail/thr_9xk', '/people/chat/p_sam', '/mail/box/school%20run', '/library', '/nowhere/at/all', '/note/itm_1?q=Ada'].map(patternOf), ['/mail/:thread', '/people/chat/:id', '/mail/box/:box', '/library', 'nowhere', '/note/:id']); });
test('each is counted once for each time it’s come to, however often the page is read', () => {
  unread('/note/itm_1', ['film', 'film']); unread('/note/itm_1', ['film']); unread('/note/itm_1', ['film', 'film'], true); unread('/note/itm_2', ['film']); unread('/note/itm_2', ['film']); unread('/library', []); unread('/note/itm_2', ['film', 'writing']);
  const n = missed(); /* (with the pages that couldn’t be shown at all, in one count, which Settings copies) */ assert.equal(n['/note/:id writing'], 1); assert.equal(n['sheet on /note/:id film'], 1); assert.ok(n['/note/:id film']! >= 2); assert.doesNotMatch(JSON.stringify(n), /itm_/);
});
