// Bringing everything over with one press: what may be asked, by whom, and that what a release either side of this one says is still read.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { MoveId, routes } from '../src/index.ts';

const begin = routes['moves.begin'], later = routes['moves.later'], look = routes['moves.look'], list = routes['moves.list'];
test('it’s begun only by them, with their passkey, for what they were shown and nothing else', () => {
  assert.deepEqual([begin.access, routes['moves.start'].access, later.access, look.access], ['fresh', 'fresh', 'member', 'member']);
  for (const [n, r] of [['begin', begin], ['later', later], ['look', look]] as const) { assert.ok(!('scope' in r) && !('tool' in r), `${n} isn’t for a key, an app or an assistant`); assert.ok(!('guests' in r), `${n}: a guest has chats`); }
  for (const { body } of [begin, later]) { assert.deepEqual(body.parse({ areas: ['diary', 'files'] }), { areas: ['diary', 'files'] }); assert.ok(body.safeParse({ areas: MoveId.options }).success); for (const bad of [{}, { areas: [] }, { areas: 'diary' }, { areas: ['passport'] }, { areas: 'all' }]) assert.ok(!body.safeParse(bad).success, JSON.stringify(bad)); }
  assert.equal(look.method, 'GET', 'and looking begins nothing');
});
test('with nothing to bring there’s no offer, and one is always whole', () => {
  assert.deepEqual(list.output.parse({ moves: [] }), { moves: [] }, 'as every release before this said it'); const offer = { areas: ['diary'], show: true, notYet: ['chat'] };
  assert.deepEqual(list.output.parse({ moves: [], offer }), { moves: [], offer }); for (const k of ['areas', 'show', 'notYet']) assert.ok(!list.output.safeParse({ moves: [], offer: { ...offer, [k]: undefined } }).success, k);
});
test('a part that couldn’t be counted is left out, and never nought by itself', () => {
  assert.deepEqual(look.output.parse({ parts: [] }), { parts: [] }); assert.ok(!look.output.safeParse({ parts: [{ id: 'files' }] }).success); assert.ok(!look.output.safeParse({ parts: [{ id: 'files', there: -1 }] }).success); assert.ok(look.output.safeParse({ parts: [{ id: 'files', there: 0 }], size: 0 }).success);
});
test('what core doesn’t say of a difference isn’t taken for there being none', () => {
  const said = { state: 'checked', parts: [], stuck: 0, left: ['One'], next: null }, out = routes['carry.run'].output; assert.ok(!('differs' in out.parse(said))); assert.deepEqual(out.parse({ ...said, differs: [] }).differs, []);
});
test('that it’s their first time here is said only when it is', () => { const first = routes['signin.finish'].output.shape.first; assert.equal(first.parse(undefined), undefined); assert.equal(first.parse(true), true); assert.ok(!first.safeParse(false).success); });
