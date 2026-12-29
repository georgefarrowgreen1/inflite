// People as the app draws it (../src/native/people-paper.ts), and the small things every one of these pages says (../src/native/bits.ts). Nobody in it is real.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import type { Conversation, Listed, Request } from '../src/parts/talk.ts'; import { keyOf, missing, older, shellSaid, wholeOf } from '../src/native/bits.ts';
import { askedRows, peoplePaper, talkRow, type PeopleIn } from '../src/native/people-paper.ts'; import type { Part } from '../src/native/paper.ts';
const chat = (o: Partial<Conversation> = {}, c: object = {}): Conversation => ({ key: 'per_1', id: 'cht_1', name: 'Tom Reyes', group: false, via: 'chat', detail: 'On my way', end: '13:04', unread: 0, at: 0, href: '/people/chat/cht_1', pinned: false, chat: { id: 'cht_1', unread: 0, pinned: false, again: false, ...c }, ...o }) as Conversation;
const mail = chat({ key: 'ada@lind.example', id: 'thr_1', name: 'Ada Lind', via: 'mail', end: 'Mail', chat: undefined, href: '/people/mail/thr_1' }), rows = (p: { parts: Part[] }, id: string) => { const x = p.parts.find((y) => y.id === id); return x?.k === 'list' ? x.rows : []; };
const page = (o: Partial<PeopleIn> = {}) => peoplePaper({ at: '/people', talks: [], most: 8, all: 8, letters: 0, everyone: [], shared: [], near: [], here: true, mails: true, chats: true, requests: [], away: false, standing: null, notes: [], face: () => undefined, photo: () => undefined, asker: () => undefined, ...o });

test('a line says how many are new, and only a chat can be pinned or marked from it', () => {
  const r = talkRow(chat({ unread: 3 }, { unread: 3, pinned: true }), true, 'pic:a'); assert.deepEqual([r.end, r.tone, r.right!.id, r.left!.id, r.face], ['3 new', 'unread', 'read:cht_1', 'unpin:cht_1', { id: 'per_1', name: 'Tom Reyes', pic: 'pic:a' }]); assert.equal(talkRow(chat({ draft: true }), true).detail, 'Draft: On my way');
  assert.deepEqual([talkRow(mail, true).right, talkRow(mail, true).left, talkRow(chat(), false).right], [undefined, undefined, undefined]);
});
test('who’s asked to chat can be answered, saying no is asked about, and neither with no connection', () => {
  const ask: Request = { id: 'req_1', handle: 'ada', name: 'Ada Lind', at: 0, dir: 'in' }, r = askedRows([ask, { ...ask, id: 'req_2', dir: 'out' }], true, false, () => undefined); assert.deepEqual(r.map((x) => x.acts!.map((a) => [a.id, !!a.sure])), [[['yes:req_1', false], ['no:req_1', true]], [['unask:req_2', false]]]); assert.ok(askedRows([ask], true, true, () => undefined)[0]!.acts!.every((a) => a.off));
  assert.ok(page({ requests: [ask], away: true }).parts.some((x) => x.k === 'say' && x.text === 'Answering needs a connection.'));
});
test('a few at a time, and a chat that’s locked here says so with a way to open it', () => {
  const p = page({ talks: Array.from({ length: 12 }, (_, i) => chat({ key: `per_${i}` })) }); assert.equal(rows(p, 'talks').length, 8); assert.ok(p.parts.some((x) => x.k === 'list' && x.end?.id === 'talks:more')); const s = rows(page({ here: false, standing: { title: 'Your chats are locked here', text: 'Open them.', way: 'open' } }), 'standing')[0]!; assert.deepEqual([s.title, s.acts![0]!.href], ['Your chats are locked here', '/people?whole=1']);
  const none = page({ everyone: [{ id: 'per_1', name: 'Tom Reyes', kind: 'person' } as Listed] }); assert.ok(none.parts.some((x) => x.id === 'nobody')); assert.deepEqual(rows(none, 'everyone').map((x) => x.href), ['/people/per_1']);
});
test('what the shell says over a page is on the app’s as well', () => {
  const said = (o: Partial<Parameters<typeof shellSaid>[1]>) => shellSaid('/mail', { online: true, waiting: 0, slow: false, problems: [], ...o }).map((x) => x.k === 'say' ? x.text : x.k === 'list' ? x.rows[0]!.title : ''); assert.deepEqual([said({}), said({ waiting: 1 }), said({ waiting: 2, slow: true }), said({ online: false }), said({ online: false, waiting: 1 }), said({ problems: [{ message: 'That’s been changed since.' }] })], [[], [], ['2 changes still to send. InFlite keeps trying.'], ['You’re offline. This is what InFlite knew last.'], ['You’re offline. 1 change will be sent when you’re back.'], ['That’s been changed since.']]);
  assert.deepEqual(missing([{ source: 'work', label: 'Work mail', message: 'It isn’t answering.' }]).flatMap((x) => x.k === 'list' ? x.rows.map((r) => r.title) : []), ['Work mail: it isn’t answering.']); assert.deepEqual([missing(undefined), missing([])], [[], []]); const c = { now: Date.parse('2026-12-21T13:00:00Z'), zone: 'Europe/London' };
  assert.deepEqual([older({ error: null, at: 0 }, true, c), older({ error: { code: 'offline', message: 'x' }, at: 0 }, false, c)], [[], []]); assert.equal(older({ error: { code: 'broken', message: 'It broke.' }, at: c.now - 60e3 }, true, c).length, 1); assert.equal(wholeOf('/people'), '/people?whole=1'); assert.match(keyOf(`https://x.example/${'a'.repeat(300)}`), /^[A-Za-z0-9_.:-]{1,100}$/); assert.notEqual(keyOf('a'), keyOf('b'));
});
