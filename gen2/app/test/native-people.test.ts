// People as the app draws it (../src/native/people-paper.ts), and the small things every one of these pages says (../src/native/bits.ts). Nobody in it is real.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import type { Conversation, Listed, Request } from '../src/parts/talk.ts'; import { keyOf, missing, older, shellSaid, wholeOf } from '../src/native/bits.ts';
import { PAGEFUL, askedRows, byLetter, lastSaid, letterOf, peoplePaper, talkRow, under, type PeopleIn } from '../src/native/people-paper.ts'; import type { Part } from '../src/native/paper.ts'; import { isPaper, madeUp } from './native-good.ts';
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

const c = { now: Date.parse('2026-12-21T13:00:00Z'), zone: 'Europe/London' }, one = (id: string, name: string, detail?: string): Listed => ({ id, name, kind: 'person', ...(detail ? { detail } : {}) }) as Listed;
test('everyone’s under their letter, in the order a phone book has them, and only letters there are', () => {
  assert.deepEqual(['Élan', 'Øystein', 'Ægir', 'łucja', 'ada', '7 Bikes', '(Dan)', '', 'Юлия', '李'].map(letterOf), ['E', 'O', 'A', 'L', 'A', '#', '#', '#', 'Ю', '李']);
  assert.deepEqual(byLetter([one('1', 'Zoe'), one('2', '7 Bikes'), one('3', 'Émile'), one('4', 'eve'), one('5', 'Eddie')]).map((x) => [x.letter, x.people.map((p) => p.name)]), [['E', ['Eddie', 'Émile', 'eve']], ['Z', ['Zoe']], ['#', ['7 Bikes']]]);
});
test('no address, number or handle is ever the line under a name', () => {
  assert.deepEqual(['ada@lind.example', '+44 7700 900123', '(020) 7946-0018', '@ada', undefined].map(under), Array(5).fill(undefined)); assert.deepEqual(['Birthday today', 'Dinner on Friday'].map(under), ['Birthday today', 'Dinner on Friday']);
  const everyone = [one('per_a', 'Ada Lind', 'ada@lind.example'), one('per_b', 'Ben Okoro', '+44 7700 900123'), one('per_c', 'Cleo Hart', '@cleo'), one('per_d', 'Dan Moor', 'Birthday on Friday')];
  for (const glassy of [true, false]) { const p = page({ everyone, glassy, clock: c }), all = p.parts.flatMap((x) => x.k === 'list' ? x.rows : []).filter((r) => r.id.startsWith('one:')); assert.deepEqual(all.map((r) => r.detail), [undefined, undefined, undefined, 'Birthday on Friday']); assert.ok(!/@|7700/.test(JSON.stringify(p.parts))); }
});
test('a newer app has faces, what’s new first, and a letter for each; an older one has the whole page as it was', () => {
  const talks = [chat({ key: 'per_1', pinned: true, at: c.now - 864e5 }), chat({ key: 'per_2', name: 'Ada Lind', at: c.now - 36e5 }), chat({ key: 'g', name: 'Sunday riders', group: true, unread: 2, at: c.now - 72e5 }), { ...mail, key: 'x@y.example', name: 'x@y.example', at: c.now - 1e3 }], everyone = [one('per_1', 'Tom Reyes'), one('per_2', 'Ada Lind', 'ada@lind.example'), one('per_3', 'Al Moor')];
  const p = page({ glassy: true, clock: c, talks, everyone, there: (t) => t.key === 'per_2' }); isPaper({ at: '/people', ...p }); const f = p.parts.find((x) => x.k === 'faces')!; assert.ok(f.k === 'faces'); assert.deepEqual(f.items.map((x) => [x.name, x.on]), [['Tom', undefined], ['Ada', true], ['Sunday riders', undefined]]);
  assert.deepEqual(rows(p, 'talks').map((r) => r.id), ['talk:g', 'talk:x@y.example', 'talk:per_2', 'talk:per_1']); assert.deepEqual(p.parts.flatMap((x) => x.k === 'list' && x.letter ? [[x.id, x.title, x.rows.map((r) => r.detail)]] : []), [['letter:A', 'A', ['Last talked today', undefined]], ['letter:T', 'T', ['Last talked yesterday']]]);
  assert.deepEqual(p.acts!.find((a) => a.id === 'new')!.acts!.map((a) => a.id), ['chat', 'group', 'mail', 'person']); assert.ok(!p.parts.some((x) => x.id === 'start')); const was = page({ talks, everyone }); assert.ok(!was.parts.some((x) => x.k === 'faces' || x.k === 'list' && x.letter) && was.parts.some((x) => x.id === 'start')); assert.deepEqual([was.acts!.map((a) => a.id), rows(was, 'talks')[0]!.id, rows(was, 'everyone').length], [['find', 'chat'], 'talk:per_1', 3]);
  assert.equal(lastSaid(chat({ at: Date.parse('2026-12-10T10:00:00Z') }), c), 'Last talked on 10 December'); assert.equal(lastSaid(undefined, c), undefined);
});
test('hundreds of people fit in one page, and there’s always a way to the rest', () => {
  const everyone = Array.from({ length: 1200 }, (_, i) => one(`per_${'x'.repeat(20)}${i}`, `${String.fromCharCode(65 + i % 26)}${'a'.repeat(20)} Surname ${i}`)), at = (all: number) => { const p = page({ glassy: true, everyone, all }), l = p.parts.flatMap((x) => x.k === 'list' && x.letter ? [x] : []); return { size: new TextEncoder().encode(JSON.stringify(p)).length, n: l.flatMap((x) => x.rows).length, end: l.at(-1)!.end }; };
  assert.deepEqual([at(500).n, at(500).end!.id], [500, 'all:more']); const most = at(5000); assert.deepEqual([most.n, most.end!.id, most.end!.href], [PAGEFUL, 'all:find', '/people?find=']); assert.ok(most.size < 240 * 1024, `${most.size}`);
});
test('the made-up People is a page this would say', () => { const p = madeUp('people'); isPaper(p); assert.equal(p.says, 'Two to answer'); assert.doesNotMatch(JSON.stringify(p), /['!@]/); });
