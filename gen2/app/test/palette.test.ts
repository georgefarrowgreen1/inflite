// What Ctrl+K offers, and to whom; and what's typed, read against it. (In a browser: tests/e2e/palette.test.ts.)
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { adding, askOf, asking, matching, offers, type Can } from '../src/parts/palette-list.ts';

const owner: Can = { mail: true, guest: false, owner: true, apps: ['money', 'weather'], spaces: [{ id: 'spc_1', name: 'Ride club' }] }, member: Can = { ...owner, owner: false }, guest: Can = { ...member, mail: false, guest: true }, keys = (c: Can) => offers(c).map((o) => o.key), titles = (q: string, c = owner) => matching(q, offers(c)).map((o) => o.title);

test('nobody’s offered what isn’t theirs', () => {
  assert.equal(new Set(keys(owner)).size, keys(owner).length, 'each is there once'); assert.deepEqual(keys(owner).filter((k) => !keys(member).includes(k)), ['set assistants/everyone', 'set people', 'set running']);
  assert.deepEqual(keys(member).filter((k) => !keys(guest).includes(k)), ['write', 'to /mail', 'set invitations', 'set mail', 'set connections', 'set jobs', 'set tools', 'set fitness']);
  assert.deepEqual(titles('claude', guest), ['Assistants']); const none = offers({ ...member, mail: false }); assert.ok(!none.some((o) => /mail/i.test(`${o.title} ${o.href}`)), 'nothing of Mail for someone who hasn’t got it'); assert.deepEqual(titles('letter', { ...member, mail: false }), []);
});
test('before anything’s typed there’s a little of each, with what’s pinned in its own order', () => {
  const first = offers(owner).filter((o) => o.first).map((o) => o.title); assert.deepEqual(first, ['Add an event', 'Add a to-do', 'Add a note', 'Add a bill', 'Write a mail', 'Today', 'People', 'Library', 'Ask', 'Money', 'Weather', 'Ride club', 'Settings']);
  assert.ok(titles('fitness').includes('Fitness'), 'and what isn’t pinned can be found');
});
test('it’s found by its name first, and by other words for it', () => {
  assert.equal(titles('mon')[0], 'Month'); assert.ok(titles('mon').includes('Money')); assert.equal(titles('week')[0], 'Week'); assert.deepEqual(titles('dark'), ['Look']); assert.equal(titles('letter')[0], 'Write a mail'); assert.deepEqual(titles('ride cl'), ['Ride club']); assert.equal(titles('new note')[0], 'Add a note'); assert.equal(titles('settings')[0], 'Settings'); assert.deepEqual(titles('zzz'), []); assert.deepEqual(titles('…'), []);
});
test('“add a to-do buy milk” says what to add, and what it’s called', () => {
  assert.deepEqual(adding('add a to-do buy milk'), { kind: 'todo', title: 'buy milk' }); assert.deepEqual(adding('Add an event Dinner at Tom’s '), { kind: 'event', title: 'Dinner at Tom’s' }); assert.deepEqual(adding('note: the code for the gate'), { kind: 'note', title: 'the code for the gate' }); assert.deepEqual(adding('new task: ring Nan'), { kind: 'todo', title: 'ring Nan' });
  for (const q of ['add a note', 'note', 'notes from Lisbon', 'add milk', 'eventually', 'list of things', 'add an eventful day', '']) assert.equal(adding(q), null, q);
});
test('a question’s for Ask, and a name isn’t', () => {
  for (const q of ['What’s on tomorrow?', 'when am I free', 'dentist?', 'ask who’s away', 'plan Saturday around a ride', 'move yoga to 7']) assert.ok(asking(q), q); for (const q of ['dentist', 'Isla', 'what', 'planner', 'Whatley Road', 'movement', 'Doe']) assert.ok(!asking(q), q);
  assert.equal(askOf('ask who’s away '), 'who’s away'); assert.equal(askOf('ask'), 'ask'); assert.equal(askOf('asking price'), 'asking price');
});
