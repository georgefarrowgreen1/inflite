import assert from 'node:assert/strict';
import { test } from 'node:test';
import { behindOf } from '../src/native/behind.ts';

const PEOPLE = '/people', CHAT = '/people/chat/p_sam', ABOUT = `${CHAT}/about`, SAM = '/people/p_sam';
test('back goes where the app shows, when a page has been come to twice', () => {
  const b = behindOf(); [PEOPLE, CHAT, ABOUT, SAM, CHAT].forEach((p, n) => { b.at(p, n); });
  assert.ok(b.instead(PEOPLE, { n: 4, from: SAM }), 'the history has the person just behind, and the app shows People');
  assert.ok(!b.instead(SAM, { n: 4, from: SAM }), 'the same page: it’s gone back to, as it was left'); assert.ok(!b.instead('/fitness', { n: 2, from: '/fitness?week=2' }), 'what was asked of it doesn’t matter');
  assert.ok(!b.instead(undefined, { n: 4, from: SAM }), 'an older app doesn’t say');
  // (it went there in place of the chat, which can be opened again and come back from)
  b.at(PEOPLE, 4); b.at(CHAT, 5); assert.ok(!b.instead(PEOPLE, { n: 5, from: PEOPLE })); b.at('/item/itm_1', 6); b.at(CHAT, 7); assert.ok(b.instead(PEOPLE, { n: 7, from: '/item/itm_1' }));
});
test('and when the page has been loaded again, with nothing behind it', () => {
  const b = behindOf(); b.at(SAM, 0); assert.ok(b.instead(PEOPLE, { n: 0 })); assert.ok(b.instead(PEOPLE, null)); assert.ok(!b.instead(undefined, { n: 0 }));
});
test('a step inside a page is gone back from by itself', () => { const b = behindOf(); b.at('/join', 1); assert.ok(!b.instead('/', { n: 2 })); });
test('a page that made way for another isn’t gone back to', () => {
  const b = behindOf(), list = '/fitness/routes', plan = '/fitness/routes/new'; b.at(list, 1); b.at(plan, 2); b.at('/fitness/routes/itm_1', 2);
  assert.ok(!b.instead(plan, { n: 2, from: list }), 'the planning’s done'); b.at(list, 1); b.at(plan, 2); b.at(SAM, 3); assert.ok(b.instead(plan, { n: 3, from: PEOPLE }), 'opened again, it’s a page like any other');
});
