// People's list once chats live here: whose chat is whose, what a line says and is called, what can be done with it from there, and what's found.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as t from '../src/parts/talk.ts';

const zone = 'Europe/London', now = Date.parse('2026-12-21T13:05:00Z'), c = { zone, now }, at = (time: string, day = '2026-12-21') => Date.parse(`${day}T${time}:00Z`);
const tom = { account: 'acc_tom', name: 'Tom Reyes', keyChanged: false }, ada = { account: 'acc_ada', name: 'Ada Bell', keyChanged: false };
const row = (x: Partial<t.TalkRow> = {}): t.TalkRow => ({ id: 'cht_1', kind: 'friend', name: 'Tom Reyes', avatar: null, unread: 0, flying: 0, pinned: false, at: at('13:04'), keyChanged: false, line: 'On my way', people: [tom], typing: [], draft: false, again: false, who: 'right', ...x });
const group = (x: Partial<t.TalkRow> = {}) => row({ id: 'cht_2', kind: 'group', name: 'Sunday riders', people: [tom, ada], line: 'Ada: Eight', ...x });
const known = (x: Partial<t.Listed>): t.Listed => ({ id: 'per_1', name: 'Tom R', kind: 'person', ...x }) as t.Listed;
const mail = (x: Partial<t.MailRow>): t.MailRow => ({ id: 'thr_1', address: 'tom@reyes.example', from: 'Tom', subject: 'The boat', preview: '', at: '2026-12-21T12:00:00Z', unread: false, labels: [], ...x }) as t.MailRow;
const all = (rows: t.TalkRow[], people: t.Listed[] = [], threads: t.MailRow[] = [], blocked: string[] = []) => t.conversations(rows, threads, people, new Map([['tom@reyes.example', 'per_1']]), c, new Set(blocked));

test('a chat is with someone you know by their account, and by who they were while they’re only in the older InFlite', () => {
  assert.deepEqual(all([row()], [known({ account: 'acc_tom' })]).map((x) => [x.key, x.id, x.name, x.href]), [['per_1', 'cht_1', 'Tom R', '/people/chat/cht_1']]);
  assert.deepEqual(all([row({ people: [{ ...tom, account: 'old_f1' }] })], [known({ gen1: 'f1' })]).map((x) => x.key), ['per_1']);
  // (someone else who's in the group doesn't make it theirs, and nobody known by neither is taken for them)
  assert.deepEqual(all([group(), row({ people: [ada] })], [known({ account: 'acc_tom' })]).map((x) => x.key), ['cht_2', 'cht_1']);
  // (one they had before they came across and one since are both there to be read)
  assert.equal(all([row(), row({ id: 'cht_9', people: [{ ...tom, account: 'old_f1' }] })], [known({ account: 'acc_tom', gen1: 'f1' })]).length, 2);
  assert.deepEqual([t.isWith(row(), { account: 'acc_tom' }), t.isWith(row(), { gen1: 'cht_1' }), t.isWith({ id: 'f1' }, { gen1: 'f1' }), t.isWith({ id: 'cht_1', account: 'old_f1' }, { gen1: 'f1' }), t.isWith(row({ people: [] }), {})], [true, false, true, true, false]);
});
test('a line says what matters most now', () => {
  assert.deepEqual([row({ typing: ['Tom'] }), group({ typing: ['Tom', 'Ada'] }), group({ typing: ['Tom', 'Ada', 'Sam', 'Uma'] }), group({ who: 'wrong' }), group({ who: 'looking' }), row({ keyChanged: true }), group({ keyChanged: true, people: [{ ...tom, keyChanged: true }, ada] }), group({ keyChanged: true, people: [{ ...tom, keyChanged: true }, { ...ada, keyChanged: true }] }), row({ line: 'You can chat now' }), row({ line: '' })].map((r) => t.lineSaid(r)),
    ['Tom is typing', 'Tom and Ada are typing', '4 people are typing', 'Nothing’s being sent: check who’s here', 'Ada: Eight', 'Their key has changed', 'Tom has a new key: check it’s them', 'Tom and Ada have a new key: check it’s them', 'You can chat now', 'A sealed message']);
  // (nothing's sent in one that's over, so nothing's the matter with who's in it)
  assert.equal(t.lineSaid(group({ over: 'left', who: 'wrong', keyChanged: true, line: 'You left' })), 'You left');
});
test('a line is called all that it shows', () => {
  const is = (r: t.TalkRow) => t.wholeLine(all([r])[0]!); assert.equal(is(row({ unread: 2, at: at('12:05') })), 'Tom Reyes, chat, 2 new, On my way, 12:05');
  assert.equal(is(group({ pinned: true, quiet: 'always', draft: true, again: true, at: at('12:05') })), 'Sunday riders, group, pinned, quiet, marked as unread, Ada: Eight, 12:05');
  // (what's been written and not sent, in its own words, once they're known, and never over something that matters more)
  const writing = { draft: true, writing: 'Nine suits me better' }; assert.equal(is(row({ ...writing, at: at('12:05') })), 'Tom Reyes, chat, draft: Nine suits me better, 12:05'); assert.deepEqual([row(writing), row({ ...writing, typing: ['Tom'] }), row({ ...writing, keyChanged: true }), group({ ...writing, who: 'wrong' }), row({ ...writing, over: 'ended' })].map((r) => all([r])[0]!).map((x) => [x.detail, !!x.draft]), [['Nine suits me better', true], ['Tom is typing', false], ['Their key has changed', false], ['Nothing’s being sent: check who’s here', false], ['On my way', false]]); assert.equal(all([row(writing)], [], [], ['acc_tom'])[0]!.draft, undefined);
  assert.equal(t.wholeLine(all([], [], [mail({ unread: true })])[0]!), 'Tom, mail, 1 new, The boat');
});
test('someone blocked keeps their place and says so, and what was new before is still theirs to mark as read', () => {
  const [x] = all([row({ unread: 3, again: true, pinned: true })], [], [], ['acc_tom']); assert.deepEqual([x!.detail, x!.unread, x!.blocked, t.isNew(x!), t.waitingSaid([x!]), t.doesFor(x!)], ['You’ve blocked them', 3, true, true, '1 waiting for you', ['unpin', 'read', 'unblock']]);
  assert.equal(all([group()], [], [], ['acc_tom'])[0]!.blocked, undefined, 'a group they’re in goes on');
});
test('what’s waiting leaves out what’s been quietened, unless it came by mail', () => {
  assert.equal(t.waitingSaid(all([row({ unread: 1 }), group({ unread: 4, quiet: 'always' })])), '1 waiting for you'); assert.equal(t.waitingSaid(all([row({ again: true }), group({ unread: 4, only: 'named' })])), '1 waiting for you');
  assert.equal(t.waitingSaid(all([row({ quiet: 'always' })], [known({ account: 'acc_tom' })], [mail({ unread: true })])), '1 waiting for you');
});
test('what can be done with a line is what makes sense for it, a mail’s too when there’s a chat behind it', () => {
  const does = (r: t.TalkRow) => t.doesFor(all([r])[0]!); assert.deepEqual([does(row()), does(group({ unread: 1, pinned: true })), does(row({ again: true })), does(group({ over: 'left' }))], [['pin', 'unread', 'quieten', 'end'], ['unpin', 'read', 'quieten', 'leave'], ['pin', 'read', 'quieten', 'end'], ['pin', 'unread']]);
  assert.deepEqual(t.doesFor(all([], [], [mail({})])[0]!), []); const [both] = all([row({ at: at('09:00') })], [known({ account: 'acc_tom' })], [mail({})]); assert.deepEqual([both!.via, t.doesFor(both!).length], ['mail', 4]);
});
test('a chat’s quiet for an hour, until eight tomorrow by their own clocks, or always, and a group but for their name', () => {
  const [hour, tomorrow, always, ...more] = t.quietFor(row(), c); assert.deepEqual([hour!.to, tomorrow!.to, always!.to, more], [{ quiet: at('14:05') }, { quiet: at('08:00', '2026-12-22') }, { quiet: 'always', only: null }, []]);
  assert.equal(t.quietFor(row(), { zone: 'Asia/Tokyo', now })[1]!.to.quiet, Date.parse('2026-12-21T23:00:00Z')); assert.deepEqual(t.quietFor(group({ only: 'named' }), c).slice(3).map((x) => [x.is, x.to, !!x.on]), [['named', { quiet: null, only: 'named' }, true], ['off', { quiet: null, only: null }, false]]); assert.deepEqual(t.quietFor(row({ only: 'none' }), c).slice(0, 2).map((x) => x.to), [{ quiet: at('14:05'), only: null }, { quiet: at('08:00', '2026-12-22'), only: null }], 'it’s heard of again after that');
  assert.deepEqual([row({ quiet: at('14:05') }), row({ quiet: at('08:00', '2026-12-22') }), row({ quiet: 'always' }), row({ only: 'named' }), row()].map((r) => t.quietSaid(r, c)), ['It’s quiet until 14:05.', 'It’s quiet until tomorrow, 08:00.', 'It’s quiet now.', 'You only hear of it when you’re mentioned.', '']);
});
test('what’s found is marked where it matched, goes to its message, and says how far back it’s looked', () => {
  assert.deepEqual(t.inBits('Tom: See you at the quay', [[5, 8], [20, 24]]), [{ t: 'Tom: ', on: false }, { t: 'See', on: true }, { t: ' you at the ', on: false }, { t: 'quay', on: true }]); assert.deepEqual(t.inBits('the quay', [[0, 3], [4, 8]]).map((x) => [x.t, x.on]), [['the', true], [' ', false], ['quay', true]]); assert.deepEqual(t.inBits('quay'), [{ t: 'quay', on: false }]);
  assert.deepEqual([t.chatHref('cht_1', false, 'msg_1'), t.chatHref('cht_2', true)], ['/people/chat/cht_1?at=msg_1', '/people/group/cht_2']); assert.deepEqual([t.lookingBackSaid('2026-03-09'), t.lookingBackSaid(null)], ['Looking back to March 2026. Older ones are still coming.', '']);
});
test('a chat’s found by what they’re called here or in Chat, once', () => {
  const talks = all([row(), group()], [known({ account: 'acc_tom', name: 'Dad' })]), names = (word: string, found: { id: string }[] = []) => t.chatsNamed(talks, word, found).map((x) => x.name);
  assert.deepEqual([names('dad'), names('reyes'), names('reyes', [{ id: 'per_1' }]), names('sunday'), names('ada')], [['Dad'], ['Dad'], [], ['Sunday riders'], []]); assert.deepEqual(t.chatsNamed(all([], [], [mail({})]), 'tom', []), []);
});
test('why there’s nothing new, here, in the plan’s words, and in the older InFlite’s as it was', () => {
  const said = (s: t.Standing, on: boolean, here?: boolean) => { const x = t.standingSaid(s, on, here)!; return `${x.title}. ${x.text}`; }; assert.equal(said('offline', true, true), 'Chats can’t be reached just now. What you send will wait here.'); assert.equal(said('away', true, true), said('offline', true, true)); assert.match(said('away', true), /aren’t answering/); assert.equal(said('offline', true), 'Chats can’t be reached. You can read what’s on this device. Anything you send will wait here.'); assert.equal(said('offline', false, true), said('offline', false));
});
