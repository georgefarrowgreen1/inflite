// A chat as the app draws it (../src/native/chat-paper.ts): what's said of each message, and when it's left to the web's own page. Nobody in it is real.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import type { Chat, Line, Talk, Them } from '../src/chat/index.ts';
import { canOf, withSaid, chatPaper, insteadOf, marksSaid, plainOne, type ChatIn } from '../src/native/chat-paper.ts'; import type { Part, Said } from '../src/native/paper.ts'; import { isPaper, madeUp } from './native-good.ts';

const T = Date.parse('2026-12-23T14:00:00Z'), clock = { zone: 'Europe/London', now: T }, them = (name: string): Them => ({ account: `acc_${name.split(' ')[0]!.toLowerCase()}`, name, avatar: null, online: false, lastSeen: null, came: true, keyChanged: false, checked: false }), [maya, tom, ada] = ['Maya Okafor', 'Tom Reyes', 'Ada Lind'].map(them) as [Them, Them, Them];
let n = 0; const line = (by: Them, ago: number, o: Partial<Line> = {}): Line => ({ id: `msg_${++n}`, at: T - ago * 60e3, mine: by === maya, by: by.account, name: by.name, avatar: null, body: { v: 1, t: `line ${n}` }, files: [], marks: [], can: { edit: false, back: false, forward: true, mark: true }, ...o });
const one = { id: 'cht_1', kind: 'friend', name: 'Tom Reyes', avatar: null, unread: 0, flying: 0, pinned: false, at: T, keyChanged: false, line: '', people: [tom], typing: [], draft: false, again: false, who: 'right' } as unknown as Chat, group = { ...one, id: 'cht_2', kind: 'group', name: 'Sunday riders', people: [tom, ada] } as Chat;
const talk = (chat: Chat, lines: Line[], o: Partial<Talk> = {}): Talk => ({ chat, lines, typing: [], draft: { t: '' }, later: [], who: { state: 'right', unknown: [] }, ...o });
const paper = (chat: Chat, lines: Line[], o: Partial<ChatIn> = {}, t: Partial<Talk> = {}) => chatPaper({ chat, talk: talk(chat, lines, t), clock, me: maya.account, home: 'https://inflite.example', most: 60, readBy: () => ({ read: [], got: [], not: [], silent: [] }), photo: () => undefined, face: (l) => ({ id: `hue_${l.by}` }), notes: [], ...o });
const part = <K extends Part['k']>(p: { parts: Part[] }, k: K, id?: string) => p.parts.find((x) => x.k === k && (!id || x.id === id)) as Extract<Part, { k: K }> | undefined, said = (p: { parts: Part[] }): Said[] => part(p, 'talk')?.items ?? [];

test('how far it’s got is under the last of yours alone, and under any that didn’t go', () => {
  const s = said(paper(one, [line(maya, 9, { got: 'read' }), line(maya, 8, { going: { state: 'stopped', why: 'no', said: 'It’s too big.' } }), line(tom, 7), line(maya, 6, { got: 'delivered' }), line(tom, 5)])); assert.deepEqual(s.map((x) => x.state), [undefined, 'Not sent. It’s too big.', undefined, 'Delivered', undefined]);
  const p = paper(one, [line(maya, 8, { id: 'msg_bad', going: { state: 'stopped', why: 'no' } })]), acts = part(p, 'list', 'stopped')!.rows[0]!.acts!; assert.deepEqual(acts.map((a) => [a.id, a.label, !!a.sure]), [['retry:msg_bad', 'Try again', false], ['drop:msg_bad', 'Delete', true]]);
  assert.deepEqual(said(paper(one, [line(maya, 1, { going: { state: 'waiting' } })])).map((x) => [x.state, x.time]), [['Waiting to send', '']]);
});
test('who said it is only for a group', () => {
  assert.equal(said(paper(one, [line(tom, 5)]))[0]!.who, undefined); assert.deepEqual(said(paper(group, [line(tom, 5), line(maya, 4)])).map((x) => x.who), [{ id: 'hue_acc_tom', name: 'Tom Reyes' }, undefined]);
});
test('days are named, and what the app doesn’t draw is said plainly with a way to it', () => {
  const file = { id: 'cfl_1', k: 'secret-key', kind: 'photo' as const, mime: 'image/jpeg', size: 1 }, lines = [line(tom, 1500), line(tom, 9, { body: { v: 1, files: [file] }, files: [file] }), line(tom, 8, { body: { v: 1, files: [{ ...file, kind: 'voice' }] }, files: [{ ...file, kind: 'voice' }] }), line(tom, 7, { body: undefined, not: 'locked' })], p = paper(one, lines, { photo: () => 'chat:cfl_1' }), s = said(p);
  assert.deepEqual(s.map((x) => !!x.day), [true, true, false, false]); assert.equal(s[1]!.pic, 'chat:cfl_1'); assert.equal(s[1]!.other, undefined); assert.deepEqual(s.slice(2).map((x) => [x.text, x.other!.label, x.other!.href]), [[undefined, 'Recording', `/people/chat/cht_1?at=${lines[2]!.id}`], [undefined, 'This can’t be opened on this device', `/people/chat/cht_1?at=${lines[3]!.id}`]]);
  assert.ok(!JSON.stringify(p).includes('secret-key'), 'no key goes with it'); assert.equal(said(paper(one, lines))[1]!.other!.label, 'Photo', 'until the app has it');
});
test('an answer says what it answers, and what happened isn’t anyone’s words', () => {
  const s = said(paper(group, [line(tom, 9, { body: { v: 1, t: 'Eight then', re: { id: 'msg_x', by: ada.account, t: 'Eight or nine?' } } as Line['body'] }), line(tom, 8, { body: undefined, happened: { is: 'joined', who: [ada] } })])); assert.deepEqual([s[0]!.text, s[0]!.other], ['Eight then', { label: 'Answering Ada Lind: Eight or nine?', href: '/people/group/cht_2?at=msg_x' }]); assert.deepEqual([s[1]!.text, s[1]!.other!.label], [undefined, 'Tom added Ada']);
});
test('sixty at a time, a box to write in, and what couldn’t be sent is back in it', () => {
  const p = paper(one, Array.from({ length: 70 }, (_, i) => line(tom, 70 - i)), { text: 'Too long' }); assert.equal(said(p).length, 60); assert.equal(part(p, 'talk')!.more!.label, 'Earlier messages'); assert.deepEqual([part(p, 'field')!.text, part(p, 'field')!.hint], ['Too long', 'Message Tom']); assert.ok([...p.acts ?? []].some((a) => a.label === 'Photos, voice and more' && a.href === '/people/chat/cht_1?whole=1'));
  const none = paper({ ...one, fresh: {} }, []); assert.equal(part(none, 'talk'), undefined); assert.match(part(none, 'say')!.text, /sealed on this device/);
});
test('anything that isn’t as it should be is the web’s own page', () => {
  const ok = (c: Partial<Chat> = {}, t: Partial<Talk> = {}, o: { mine?: boolean; late?: boolean; blocked?: string[] } = {}) => plainOne({ ...one, ...c }, talk({ ...one, ...c }, [], t), new Set(o.blocked), { mine: !!o.mine, late: !!o.late });
  assert.equal(ok(), true); assert.equal(ok({}, { who: { state: 'looking', unknown: [] } }), true); const file = { id: 'p', file: new Blob(), kind: 'photo' as const };
  assert.deepEqual([ok({ over: 'ended' }), ok({ over: 'left' }), ok({ keyChanged: true }), ok({ people: [{ ...tom, keyChanged: true }] }), ok({}, {}, { blocked: [tom.account] }), ok({}, {}, { mine: true }), ok({}, { who: { state: 'wrong', unknown: [] } }), ok({}, { who: { state: 'right', unknown: [ada] } }), ok({}, { who: { state: 'looking', unknown: [] } }, { late: true }), ok({}, { chat: null }), ok({}, { chat: undefined }), ok({}, { draft: { t: '', files: [file] } }), ok({}, { draft: { t: 'x', re: 'msg_1' } })], Array(13).fill(false));
});
test('in the glass look who it’s with is at the top with their face, and what else can be sent is beside the box', () => {
  const p = paper({ ...one, people: [{ ...tom, online: true }] }, [line(tom, 5)], { glass: true, top: { id: 'per_tom', pic: 'pic:tom' } }), who = part(p, 'faces')!.items; assert.deepEqual(who, [{ id: 'who', name: 'Tom Reyes', face: { id: 'per_tom', name: 'Tom Reyes', pic: 'pic:tom' }, on: true, href: '/people/chat/cht_1/about' }]);
  assert.equal(p.acts, undefined, 'and nothing’s there twice'); assert.deepEqual(p.parts.map((x) => x.id), ['who', 'talk', 'add', 'say']); assert.equal(part(p, 'acts', 'add')!.acts[0]!.href, '/people/chat/cht_1?whole=1'); assert.ok(p.says && !p.says.startsWith('Sealed'), p.says);
  const g = paper(group, [], { glass: true }); assert.deepEqual([part(g, 'faces')!.items[0]!.face, part(g, 'faces')!.items[0]!.on, part(g, 'faces')!.items[0]!.href], [{ id: 'cht_2', name: 'Sunday riders' }, undefined, '/people/group/cht_2/about']);
  // (nobody’s said where they are)
  assert.equal(paper({ ...one, people: [{ ...tom, online: false, lastSeen: null }] }, [], { glass: true }).says, 'Sealed'); const was = paper(one, [line(tom, 5)]); assert.deepEqual([was.parts.map((x) => x.id), was.acts!.map((x) => x.id)], [['talk', 'say'], ['whole', 'about']], 'an older app has it as it was');
  // (the newest presses it, so that what’s been typed goes with them)
  const add = part(paper(one, [], { glass: true, whole: true }), 'acts', 'add')!.acts[0]!; assert.deepEqual([add.id, add.href], ['whole', undefined]);
});

const walk = { is: 'event' as const, title: 'Walk round the lake', starts: '2026-12-26T10:00:00Z', ends: '2026-12-26T13:00:00Z', place: 'The bridge' }, invite = (o: Partial<Line> = {}, card: object = walk) => line(tom, 5, { body: { v: 1, card } as Line['body'], ...o }), mark = (by: Them, say: 'yes' | 'maybe' | 'no') => ({ by: by.account, name: by.name, mine: by === maya, mark: { say } });
test('an invitation’s answered where it is, only in the app from the ground up', () => {
  const l = invite({ marks: [mark(tom, 'yes')] }), p = paper(group, [l], { whole: true, glass: true, day: () => ({ has: false, say: 'You’re free' }) }), s = said(p)[0]!; isPaper({ at: '/people/group/cht_2', ...p }); assert.equal(s.other, undefined);
  assert.deepEqual(s.plan, { title: 'Walk round the lake', when: 'Saturday 26 December, 10:00 to 13:00', detail: 'The bridge', glyph: 'calendar', href: `/people/group/cht_2?see=${l.id}`, says: 'You’re free. Tom’s in.', acts: [{ id: `yes:${l.id}`, label: 'I’m in', kind: 'go' }, { id: `maybe:${l.id}`, label: 'Maybe' }, { id: `no:${l.id}`, label: 'Can’t' }] });
  const was = said(paper(group, [l]))[0]!; assert.deepEqual([was.plan, was.other!.label], [undefined, 'Event: Walk round the lake']);
});
test('once it’s answered it says so, that it’s in their day, and can still be changed; one that’s been can’t be', () => {
  const yes = said(paper(group, [invite({ marks: [mark(maya, 'yes'), mark(ada, 'maybe')] })], { whole: true, day: () => ({ has: true, say: '' }) }))[0]!.plan!; assert.deepEqual([yes.mine, yes.says, yes.acts!.map((a) => [a.label, a.on, a.kind])], ['yes', 'It’s in your day. Ada might be.', [['I’m in', true, undefined], ['Maybe', undefined, undefined], ['Can’t', undefined, undefined], ['Take it back', undefined, undefined]]]);
  const been = said(paper(group, [invite({}, { ...walk, starts: '2026-12-01T10:00:00Z', ends: undefined })], { whole: true }))[0]!.plan!; assert.deepEqual([been.says, been.acts], ['That’s been and gone.', undefined]); const two = said(paper(group, [invite(), invite()], { whole: true })); assert.deepEqual(two.map((x) => x.plan!.acts![0]!.kind), [undefined, 'go'], 'one button stands out');
});
test('a time that was chosen can be put in their day, something in a space opens there, and a vote is still the web’s', () => {
  const times = { is: 'times' as const, title: 'Supper', options: [{ id: 'a', starts: '2026-12-27T18:00:00Z' }, { id: 'b', starts: '2026-12-28T18:00:00Z' }] }, of = (card: object) => said(paper(one, [invite({}, card)], { whole: true, day: () => undefined }))[0]!; const set = of({ ...times, settled: 'b' }); assert.equal(set.plan!.when, 'Monday 28 December, 18:00'); assert.match(set.plan!.acts![0]!.id, /^keep:/); assert.deepEqual([of(times).plan, of(times).other!.label], [undefined, 'Vote on a time: Supper']);
  assert.deepEqual(of({ is: 'item', id: 'itm_9', type: 'trip', title: 'Norway', space: 'spc_1' }).plan, { title: 'Norway', glyph: 'trip', href: '/trip/itm_9' });
});
test('somebody typing is the last thing there is, and nothing they’ve said', () => {
  const p = said(paper(one, [line(tom, 5)], { whole: true }, { typing: ['Tom'] })); assert.deepEqual(p.at(-1), { id: 'typing', me: false, time: '', state: 'Tom is typing' }); assert.equal(said(paper(one, [line(tom, 5)], {}, { typing: ['Tom'] })).length, 1);
});
test('the made-up chats are pages this would say', () => { for (const n of ['chat', 'group', 'chat-answer', 'chat-held', 'chat-long']) { const p = madeUp(n); isPaper(p); assert.ok(p.parts.some((x) => x.k === 'talk' && x.hold), n); assert.ok(said(p).some((x) => x.plan)); assert.doesNotMatch(JSON.stringify(p), /'/); } });

/* ---- where a message can be held, and answered in the box (`can.marks`) ---- */
test('an app that draws every page is told what’s wrong in place of the box, with what to do about it, and nothing leads to the web’s own page', () => {
  const none = new Set<string>(), put = (chat: Chat, t: Partial<Talk> = {}, o: { late?: boolean; online?: boolean; blocked?: Set<string> } = {}) => insteadOf(chat, talk(chat, [line(tom, 5)], t), o.blocked ?? none, { late: o.late ?? false, online: o.online ?? true }), note = (x: Part[] | undefined) => x!.map((p) => p.k === 'note' || p.k === 'say' ? [p.text, p.k === 'note' ? (p.acts ?? []).map((a) => a.label) : []] : []);
  assert.equal(put(one), undefined); assert.equal(put(one, { who: { state: 'looking', unknown: [] } }), undefined); assert.deepEqual(note(put(one, { who: { state: 'looking', unknown: [] } }, { late: true })), [['Checking who’s here', []]]);
  assert.deepEqual(note(put({ ...one, over: 'left' } as Chat)), [['You’re not in this group any more. What was said while you were is still here.', []]]); assert.deepEqual(note(put(one, {}, { blocked: new Set([tom.account]) })), [['You’ve blocked Tom. They aren’t told.', ['Unblock']]]);
  assert.deepEqual(note(put({ ...one, people: [{ ...tom, keyChanged: true }] } as Chat)), [['Tom’s key has changed, as it does on a new device. Check it’s them before you send anything.', ['Check it’s them']]]); assert.deepEqual(note(put(group, { who: { state: 'wrong', unknown: [ada] } }))[0]![1], ['Look again', 'See who’s here', 'Report']);
  const p = paper(one, [line(tom, 9, { body: undefined, not: 'locked' })], { whole: true, glass: true, instead: put(one, {}, { blocked: new Set([tom.account]) })! }); isPaper({ at: '/people/chat/cht_1', ...p }); assert.equal(part(p, 'field'), undefined); assert.equal(part(p, 'acts', 'add'), undefined); assert.equal(said(p)[0]!.other!.href!.split('?')[1]!.split('=')[0], 'see');
  const w = paper(one, [line(tom, 5)], { whole: true, glass: true, back: true }, { draft: { t: 'With it', re: 'msg_1', files: [{}, {}] } as never, later: [{ id: 'l1', due: T, body: { v: 1, t: 'x' }, files: [] }] as never }); isPaper({ at: '/people/chat/cht_1', ...w }); assert.ok(!JSON.stringify(w).includes('whole=1')); assert.equal(part(w, 'list', 'with')!.rows[0]!.title, '2 things are to go with what you write. You’re answering a message'); assert.equal(part(w, 'list', 'later')!.rows[0]!.press, 'later'); assert.equal(part(w, 'list', 'newest')!.rows[0]!.press, 'newest');
});
const love = (by: Them, r: string) => ({ by: by.account, name: by.name, mine: by === maya, mark: { r } }), can = { edit: true, back: true, forward: true, mark: true }, photo = { id: 'cfl_1', k: 'k', kind: 'photo' as const, mime: 'image/jpeg', size: 1 };
const answer = (o: Partial<Line> = {}, b: object = {}) => line(tom, 9, { body: { v: 1, t: 'Eight then', re: { id: 'msg_x', by: ada.account, t: 'Eight or nine?' }, ...b } as Line['body'], ...o });
test('where nothing can be sent, a held message has nothing that would send, and what’s being answered is said once', () => {
  const l = line(maya, 3, { got: 'read', can }), some = canOf(l), shut = canOf(l, true); assert.ok(['mark', 'answer', 'edit'].every((x) => some.includes(x) && !shut.includes(x))); assert.deepEqual(shut, some.filter((x) => !['mark', 'answer', 'edit'].includes(x)));
  assert.deepEqual(said(paper(one, [l], { whole: true, glass: true, marked: true, instead: [{ id: 'over', k: 'note', text: 'You and Tom can’t chat now.' }] }))[0]!.can, shut);
  const d = { t: 'Six', re: 'msg_1', files: [{}] } as never; assert.match(withSaid(d), /You’re answering a message/); assert.doesNotMatch(withSaid(d, true), /answering/);
});
test('an app that can’t hold a message is told what it always was, to the letter', () => {
  const lines = [answer({ edited: T, marks: [love(ada, '👍')] }, { fwd: true }), line(maya, 3, { got: 'read', can })], was = paper(group, lines, { whole: true, glass: true, re: 'msg_x' }), text = JSON.stringify(was); assert.doesNotMatch(text, /"(?:hold|can|marks|re|over)":/);
  assert.deepEqual(said(was)[0]!.other, { label: 'Answering Ada Lind: Eight or nine?. Forwarded. Edited. 👍', href: `/people/group/cht_2?see=${lines[0]!.id}` });
});
test('on the bubble itself: what it answers, its reactions, that it was sent on and changed', () => {
  const o = { whole: true, glass: true, marked: true }, p = paper(group, [answer({ edited: T, marks: [love(ada, '👍'), love(maya, '👍'), love(tom, '🎉')] }, { fwd: true }), line(maya, 3, { got: 'read', edited: T, can })], o), [a, b] = said(p); isPaper({ at: '/people/group/cht_2', ...p });
  assert.deepEqual([a!.text, a!.re, a!.over, a!.other, a!.state], ['Eight then', { id: 'msg_x', who: 'Ada Lind', text: 'Eight or nine?', href: '/people/group/cht_2?at=msg_x' }, 'Forwarded', undefined, 'Edited']); assert.equal(b!.state, 'Edited, Read');
  assert.deepEqual(a!.marks, [{ r: '👍', n: 2, mine: true, says: 'Yes from you and Ada Lind' }, { r: '🎉', n: 1, says: '🎉 from Tom Reyes' }]);
  // (the two of them go by their first names, as the web's page has it; and one who's gone isn't called anything)
  const mine = said(paper(one, [answer({}, { re: { id: 'msg_y', by: maya.account, t: 'Nine?' } }), answer({}, { re: { id: 'msg_z', by: tom.account, t: 'Ten?' } }), answer()], o)); assert.deepEqual(mine.map((x) => x.re!.who), ['You', 'Tom', 'Someone who’s left']); assert.deepEqual(marksSaid(line(tom, 1, { marks: [love(tom, '❤️')] }), false).map((m) => m.says), ['Love from Tom']);
  // (what it can't draw is still said, and the way to it is to that one)
  const voice = { ...photo, kind: 'voice' as const }, l = answer({ files: [voice] }, { t: undefined, files: [voice] }), v = said(paper(one, [l], o))[0]!; assert.deepEqual([v.other, v.re?.id], [{ label: 'Recording', href: `/people/chat/cht_1?see=${l.id}` }, 'msg_x']);
  const bad = said(paper(one, [line(maya, 8, { edited: T, going: { state: 'stopped', why: 'no', said: 'It’s too big.' } })], o))[0]!; assert.equal(bad.state, 'Not sent. It’s too big.', 'what needs them is all it says');
});
test('only what can be done is offered, as the web’s own menu has it', () => {
  const words = ['copy', 'on', 'plan'], more = ['select', 'details', 'pick']; assert.deepEqual(canOf(line(tom, 5)), ['mark', 'answer', ...words, 'hide', ...more, 'report']); assert.deepEqual(canOf(line(maya, 5, { can, got: 'sent' })), ['mark', 'answer', ...words, 'edit', 'take', 'hide', ...more]); assert.deepEqual(canOf(line(maya, 5000, { got: 'sent' })), ['mark', 'answer', ...words, 'hide', ...more]);
  const none = { edit: false, back: false, forward: false, mark: false }; for (const going of [{ state: 'waiting' }, { state: 'stopped', why: 'who' }, { state: 'stopped', why: 'key' }] as Line['going'][]) assert.deepEqual(canOf(line(maya, 0, { going, can: none })), ['copy', 'drop']); assert.deepEqual(canOf(line(maya, 0, { going: { state: 'sending' }, can: none })), ['copy']);
  assert.deepEqual(canOf(line(tom, 5, { body: undefined, not: 'back', can: none })), ['hide', 'pick']); assert.deepEqual(canOf(line(tom, 5, { body: undefined, not: 'locked', can: none })), ['hide', 'pick', 'report']); assert.deepEqual(canOf(line(tom, 5, { body: undefined, happened: { is: 'joined', who: [ada] } })), []);
  assert.deepEqual(canOf(invite()), ['mark', 'answer', 'on', 'hide', 'details', 'pick', 'report']); assert.deepEqual(canOf(line(tom, 5, { body: { v: 1, files: [photo] }, files: [photo] })), ['mark', 'answer', 'on', 'save', 'hide', 'details', 'pick', 'report']);
  const once = { ...photo, once: true as const }; assert.deepEqual(canOf(line(tom, 5, { body: { v: 1, files: [once] }, files: [once], can: { ...none, mark: true } })), ['mark', 'answer', 'hide', 'details', 'pick', 'report'], 'seen once'); assert.ok(!canOf(line(tom, 5, { can: { ...none, mark: true } })).includes('on'), 'where messages go once they’re read');
});
test('what’s being answered is over the box, and an answer begun on the web can be gone on with', () => {
  const l = line(tom, 5, { body: { v: 1, t: 'Bring proper boots' } }), box = (re: string, c = one) => part(paper(c, [l, line(maya, 2, { id: 'msg_mine' })], { marked: true, whole: true, re }), 'field')!.re, off = { id: 'answer:off', label: 'Don’t answer it', glyph: 'close' };
  assert.deepEqual(box(l.id), { label: 'Answering Tom', text: 'Bring proper boots', off }); assert.equal(box(l.id, group)!.label, 'Answering Tom Reyes'); assert.equal(box('msg_mine')!.label, 'Answering yourself'); assert.deepEqual(box('msg_gone'), { label: 'Answering an earlier message', off });
  // (the page has gone to one further back, and what's being answered is among the newest)
  assert.deepEqual(part(paper(one, [line(tom, 90)], { marked: true, whole: true, re: l.id, newest: [l] }), 'field')!.re, { label: 'Answering Tom', text: 'Bring proper boots', off });
  const ok = (draft: Talk['draft'], re: boolean) => plainOne(one, talk(one, [], { draft }), new Set(), { mine: false, late: false, re }), file = { id: 'p', file: new Blob(), kind: 'photo' as const }; assert.deepEqual([ok({ t: 'x', re: 'msg_1' }, true), ok({ t: 'x', re: 'msg_1' }, false), ok({ t: '', files: [file] }, true)], [true, false, false]);
});
test('three hundred messages with all of it on them are a page the app can be given', () => {
  const lines = Array.from({ length: 300 }, (_, i) => answer({ id: `msg_${String(i).padStart(26, '0')}`, edited: T, marks: [love(ada, '👍'), love(maya, '❤️'), love(tom, '😂')] }, { t: 'We could go round by the lake if it stays as it is, and be back for lunch', fwd: true })), p = { at: '/people/group/cht_2', ...paper(group, lines, { marked: true, whole: true, glass: true, most: 300 }) }; isPaper(p); assert.equal(said(p).length, 300); assert.ok(new TextEncoder().encode(JSON.stringify(p)).length < 200_000, `${JSON.stringify(p).length}`);
});
