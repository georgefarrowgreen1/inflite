// What Mail works out for itself, without a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEYS, MOST, acts, answer, answerTo, askOf, asked, backTo, blank, bodyOf, boxHref, changesOf, chases, check, claimable, claimed, doings, doneSaid, formatted, foundAs, isAddress, isShown, itemOf, keyOf, laters, listingOf, manyIn, nameOf, narrowed, nextAfter, once, people, plain, reSubject, reopened, room, said, settled, showsIn, toldSaid, unreadLeft, untouched, type Letter, type Row } from '../src/parts/mail.ts';
import { TALLEST, bare, heightNow, linkTo, own, tidy, wordsOf, type Leaf } from '../../packages/ui/src/more/mail-html.ts'; import { linked } from '../../packages/ui/src/more/linked.ts';

const Z = 'Europe/London', at = (s: string) => Date.parse(s), maya = { name: 'Maya Lane', address: 'maya@lane.example' }, tom = { name: 'Tom', address: 'tom@reed.example' }, ada = { name: 'Ada', address: 'ada@inflite.ai' };
const letter = (o: Partial<Letter> = {}): Letter => ({ id: 'msg_1', from: maya, to: [ada], cc: [], at: '2026-12-21T10:00:00Z', html: null, text: 'Hello', images: 'none', files: [], state: 'received', ...o });
const row = (o: Partial<Row> = {}): Row => ({ id: 'a', subject: 'Dinner', from: 'Maya', address: 'maya@lane.example', preview: '', at: '2026-12-21T10:00:00Z', unread: true, count: 1, labels: [], files: 0, found: [], ...o });

test('later: only times still to come, soonest first, on the person’s own clock', () => {
  const of = (s: string) => laters(at(s), Z).map((l) => [l.id, l.say]);
  assert.deepEqual(of('2026-12-21T10:00:00Z'), [['today', 'At 18:00'], ['tomorrow', 'Tuesday at 08:00'], ['weekend', 'Saturday at 09:00'], ['week', '28 December at 08:00']]);
  assert.deepEqual(of('2026-12-25T17:30:00Z'), [['tomorrow', 'Saturday at 08:00'], ['week', 'Monday at 08:00']]); assert.deepEqual(of('2026-12-27T09:00:00Z').map(([x]) => x), ['today', 'tomorrow'], 'on a Sunday, next week is tomorrow');
  assert.deepEqual(of('2026-12-21T02:00:00Z').slice(0, 2), [['morning', 'At 08:00'], ['today', 'At 18:00']]); assert.equal(laters(at('2026-07-01T10:00:00Z'), Z)[0]!.at, '2026-07-01T17:00:00.000Z', 'in summer the clocks are an hour on');
});
test('a name can’t turn the line round, or hide anything in it', () => {
  assert.equal(plain('Bank\u202e txt.exe'), 'Bank txt.exe'); assert.equal(plain('  a\u200b\n b '), 'a b'); assert.equal(plain('נועה'), '\u2068נועה\u2069', 'right to left stays in its own place'); assert.equal(nameOf({ name: '\u202e', address: 'x@y.example' }), 'x@y.example'); assert.equal(nameOf({ name: '', address: '' }), 'Unknown sender');
});
test('one found among other things says who it’s really from, and what the guard made of it first', () => {
  const r = { from: 'Your Bank', address: 'help@bank-secure.example', subject: 'Sign in', preview: '', labels: [] as string[], wary: undefined }; assert.deepEqual(foundAs(r), { from: 'Your Bank', says: 'Sign in' }); assert.deepEqual(foundAs({ ...r, labels: ['Unverified'] }), { from: 'Your Bank', says: 'Unverified: Sign in' }); assert.deepEqual(foundAs({ ...r, wary: { is: 'alike' } as never }), { from: 'bank-secure.example', says: 'Not who it says: Sign in' });
});
test('people as they’re typed or pasted', () => {
  assert.deepEqual(people('Maya Lane <maya@lane.example>, tom@reed.example; "Lane, Ada" <ada@lane.example>'), [maya, { name: '', address: 'tom@reed.example' }, { name: 'Lane, Ada', address: 'ada@lane.example' }]);
  assert.deepEqual(people('a@b.example c@d.example').map((p) => p.address), ['a@b.example', 'c@d.example']); assert.deepEqual(people(' , ;'), []); assert.deepEqual(people('maya').map((p) => isAddress(p.address)), [false]);
  for (const bad of ['a@b', 'a b@c.example', '.a@b.example', 'a..b@c.example', '<x@y.example>', 'x@y.example>']) assert.equal(isAddress(bad), false, bad); assert.equal(once([maya, { name: '', address: 'MAYA@lane.example' }]).length, 1);
});
test('who an answer goes to', () => {
  const own = ['ada@inflite.ai']; assert.deepEqual(answerTo(letter(), own, false), { to: [maya], cc: [] }); assert.deepEqual(answerTo(letter({ to: [ada, tom], cc: [maya] }), own, true), { to: [maya], cc: [tom] }); assert.equal(manyIn(letter(), own), false); assert.equal(manyIn(letter({ cc: [tom] }), own), true);
  assert.deepEqual(answerTo(letter({ from: ada, to: [tom], state: 'sent' }), own, false).to, [tom], 'your own goes on to them'); assert.deepEqual(answerTo(letter({ replyTo: 'list@lane.example' }), own, false).to, [{ name: '', address: 'list@lane.example' }]); assert.deepEqual(answerTo(letter({ from: ada, to: [ada], state: 'sent' }), own, false).to, [ada], 'a note to yourself');
});
test('an answer, and something passed on', () => {
  const f = { id: 'fil_1', name: 'plan.pdf', mime: 'application/pdf', size: 9 }, r = answer('msg_x', letter({ files: [f], to: [{ ...ada, address: 'ADA@inflite.ai' }] }), 'reply', 'Dinner', ['ada@inflite.ai']); assert.deepEqual([r.subject, r.reply, r.quote, r.files.length, r.from], ['Re: Dinner', 'msg_1', 'reply', 0, 'ADA@inflite.ai']);
  const g = answer('msg_x', letter({ files: [f] }), 'forward', 'Dinner', []); assert.deepEqual([g.subject, g.quote, g.files, g.to], ['Fwd: Dinner', 'forward', [f], []]); assert.equal(reSubject('RE: Dinner'), 'RE: Dinner'); assert.equal(reSubject('AW: Dinner'), 'AW: Dinner');
  assert.equal(bodyOf(g).quote, 'forward'); assert.deepEqual(reopened(letter({ state: 'draft', reply: 'msg_0', quote: 'none', subject: 'S', html: '<p>x</p>' })).quote, 'none');
});
test('what’s sent: plain words by themselves, formatting when there is some, and only whole addresses', () => {
  const d = blank('msg_x', { to: [maya, { name: '', address: 'half' }], text: 'Hi', html: '<p>Hi</p>' }); assert.equal('html' in bodyOf(d), false); assert.deepEqual(bodyOf(d).to, ['maya@lane.example']); assert.equal(bodyOf({ ...d, html: '<p><b>Hi</b></p>' }).html, '<p><b>Hi</b></p>'); assert.equal(formatted('<p>a &lt;b&gt;</p>'), false);
  assert.ok(untouched(blank('x', { html: '<p><br></p>' }))); assert.match(check(d).to!, /“half” isn’t an email address/); assert.equal(check(blank('x')).to, 'Add someone to send it to.'); assert.deepEqual(check(blank('x', { to: [maya] })), {}); assert.match(check(blank('x', { to: [maya], files: [{ id: 'f', name: 'a', mime: '', size: MOST + 1 }] })).files!, /18 MB/);
  assert.deepEqual(asked('msg_x', { to: 'maya@lane.example', subject: 'Hi\u202e', body: '<b>x</b>\ny' }), blank('msg_x', { to: [{ name: '', address: 'maya@lane.example' }], subject: 'Hi', text: '<b>x</b>\ny', html: '<p>&lt;b&gt;x&lt;/b&gt;</p><p>y</p>' }));
});
test('files: what there’s room for, and why the rest were left out', () => {
  const f = (name: string, size: number) => ({ name, size }), r = room([f('had', 10e6)], [f('ok', 5e6), f('empty', 0), f('huge', 30e6), f('no room', 9e6)]); assert.deepEqual(r.fit.map((x) => x.name), ['ok']); assert.match(r.why, /“empty” is empty\. “huge” is 30 MB/); assert.match(room([f('had', 15e6)], [f('b', 9e6)]).why, /There isn’t room for “b”/); assert.match(room(Array.from({ length: 20 }, () => f('x', 1)), [f('b', 1)]).why, /20 files/);
});
test('links in plain words, and nothing that only looks like one', () => {
  assert.deepEqual(linked('See https://a.example/x_(y). Or (https://b.example), or maya@lane.example!', (a) => `/mail/new?to=${encodeURIComponent(a)}`).filter((b) => b.href).map((b) => b.href), ['https://a.example/x_(y)', 'https://b.example', '/mail/new?to=maya%40lane.example']); assert.deepEqual(linked('javascript:alert(1) data:text/html,x'), [{ text: 'javascript:alert(1) data:text/html,x' }]); assert.equal(linked('a https://b.example c').map((b) => b.text).join(''), 'a https://b.example c');
});
test('what was written, apart from what it answers', () => {
  assert.deepEqual(said('Perfect.\n\nOn 3 Nov 2026 at 14:02, Maya <maya@lane.example>\nwrote:\n\n> Eight?\n>\n> Maya\n'), { words: 'Perfect.', quoted: 'On 3 Nov 2026 at 14:02, Maya <maya@lane.example>\nwrote:\n\n> Eight?\n>\n> Maya' }); assert.deepEqual(said('> Eight?\nYes'), { words: '> Eight?\nYes', quoted: '' }, 'answered under each line'); assert.deepEqual(said('> only this'), { words: '> only this', quoted: '' }); assert.deepEqual(said('Hello\r\nyou\n\n'), { words: 'Hello\nyou', quoted: '' });
});
test('a list while changes are on their way, and what comes next', () => {
  const now = at('2026-12-21T12:00:00Z'), rows = [row(), row({ id: 'b' }), row({ id: 'c', later: '2026-12-22T08:00:00Z' })], see = (box: Parameters<typeof settled>[1], body: object, id = 'a') => settled(rows, box, [{ thread: id, body }], now).map((r) => r.id).join('');
  assert.equal(see('inbox', { box: 'archive' }), 'bc'); assert.equal(see('inbox', { later: '2026-12-22T08:00:00Z' }), 'bc'); assert.equal(see('later', { later: null }, 'c'), 'ab'); assert.equal(see('archive', { box: 'archive' }), 'abc'); assert.equal(settled(rows, 'inbox', [{ thread: 'a', body: { unread: false } }], now)[0]!.unread, false); assert.equal(settled(rows, 'inbox', [], now), rows);
  assert.equal(nextAfter(['a', 'b', 'c'], ['a'], 'a'), 'b'); assert.equal(nextAfter(['a', 'b', 'c'], ['c'], 'c'), 'b'); assert.equal(nextAfter(['a', 'b', 'c'], ['b', 'c'], 'b'), 'a'); assert.equal(nextAfter(['a'], ['a'], 'a'), null); assert.equal(nextAfter(['a'], [], 'z'), null);
  assert.deepEqual(backTo({ unread: true, box: 'inbox', later: '2026-12-20T08:00:00Z' }, { box: 'bin' }, now), { box: 'inbox', later: null }, 'a time that’s gone by is let go'); assert.deepEqual(backTo({ unread: true, box: 'inbox', later: null }, { unread: false }, now), { unread: true });
  assert.equal(doneSaid({ box: 'archive' }, 1), 'Archived'); assert.equal(doneSaid({ box: 'bin' }, 1), 'The message is in the Bin for 30 days.'); assert.equal(doneSaid({ box: 'bin' }, 3), '3 messages are in the Bin for 30 days.'); assert.deepEqual([doneSaid({ box: 'back' }, 1), doneSaid({ box: 'back' }, 3)], ['Put back', '3 put back']); assert.equal(doneSaid({ later: 'x' }, 1, 'tomorrow at 08:00'), 'Put off until tomorrow at 08:00');
});
test('what can be done depends on where it is, and the keys leave the browser’s alone', () => {
  assert.deepEqual([changesOf('inbox', 'later'), changesOf('later', 'inbox', 'x'), changesOf('read', 'inbox'), changesOf('bin', 'later')], [{ later: null }, { later: 'x' }, { unread: false }, { box: 'bin' }]);
  assert.deepEqual(doings(row(), 'inbox'), ['archive', 'later', 'bin', 'read', 'spam']); assert.deepEqual(doings(row(), 'later').slice(0, 2), ['inbox', 'archive']); assert.deepEqual(doings(row(), 'spam'), ['inbox', 'bin']); assert.deepEqual(doings(row(), 'drafts'), ['bin']);
  const k = (key: string, o = {}) => keyOf({ key, ctrlKey: false, metaKey: false, altKey: false, ...o }); assert.deepEqual([k('e'), k('J'), k('#'), k('Delete'), k('r', { metaKey: true }), k('q'), k('Enter')], ['archive', 'next', 'bin', 'bin', null, null, null]);
});
test('a first address', () => { assert.equal(claimed(' Maya.Lane@inflite.ai '), 'maya.lane'); for (const [s, ok] of [['maya', true], ['m', false], ['.maya', false], ['ma ya', false], ['ma_ya', false], ['ma-ya', true], ['a'.repeat(31), false], ['maya@inflite.ai', true]] as const) assert.equal(!claimable(s), ok, s); });
test('what a finding became: itself, one of a run, or part of a trip', () => {
  const all = [{ id: 'i1', type: 'money', ref: 'bill:b1', data: {} }, { id: 'i2', type: 'event', ref: 'booking:k~2026-12-22', data: {} }, { id: 'i3', type: 'trip', ref: 'trip:t', data: { parts: [{ id: 'f1' }] } }]; const of = (ref?: string) => itemOf(all, { ref })?.id; assert.deepEqual([of('bill:b1'), of('booking:k'), of('booking:f1'), of('bill:none'), of()], ['i1', 'i2', 'i3', undefined, undefined]);
});

/* ---- what's kept of formatting ---- */
const t = (nodeValue: string): Leaf => ({ nodeType: 3, nodeName: '#text', nodeValue, childNodes: [] }), el = (nodeName: string, kids: (Leaf | string)[] = [], attrs: Record<string, string> = {}): Leaf => ({ nodeType: 1, nodeName, childNodes: kids.map((k) => typeof k === 'string' ? t(k) : k), getAttribute: (n) => attrs[n] ?? null });
test('only words, links, lists and quotes are kept of what’s typed or pasted', () => {
  assert.equal(tidy(el('BODY', [el('DIV', ['Hello ', el('B', ['you'], { onclick: 'x()' }), el('BR')]), el('DIV', ['There'])])), '<p>Hello <b>you</b></p><p>There</p>'); assert.equal(tidy(el('BODY', [el('SCRIPT', ['x()']), el('STYLE', ['a{}']), el('IMG', [], { src: 'https://t.example/1.gif' }), '<b>&'])), '<p>&lt;b&gt;&amp;</p>');
  assert.equal(tidy(el('BODY', [el('A', ['go'], { href: 'javascript:x()' }), ' ', el('A', ['on'], { href: 'https://a.example/?a="b' })])), '<p>go <a href="https://a.example/?a=&quot;b">on</a></p>'); assert.equal(tidy(el('BODY', [el('UL', [el('LI', ['one']), el('LI', [el('P', ['two'])]), ' ']), el('BLOCKQUOTE', ['q'])])), '<ul><li>one</li><li>two</li></ul><blockquote><p>q</p></blockquote>');
  assert.equal(tidy(el('BODY', [el('B', [el('P', ['a']), el('P', ['b'])], { style: 'font-weight:normal' })])), '<p>a</p><p>b</p>'); assert.equal(tidy(el('BODY', [el('SPAN', ['x'], { style: 'font-weight: 700; color: red' })])), '<p><b>x</b></p>'); assert.equal(tidy(el('BODY', [el('P', [el('BR')])])), '');
  assert.equal(wordsOf(el('BODY', [el('P', ['Hi ', el('A', ['here'], { href: 'https://a.example/' })]), el('P', [el('BR')]), el('OL', [el('LI', ['one']), el('LI', ['two'])]), el('BLOCKQUOTE', [el('P', ['said'])])])), 'Hi here (https://a.example/)\n\n1. one\n2. two\n> said');
  assert.equal(linkTo('a.example/x'), 'https://a.example/x'); assert.equal(linkTo('maya@lane.example'), 'mailto:maya@lane.example'); for (const no of ['javascript:alert(1)', 'data:text/html,x', 'hello', 'https://a b']) assert.equal(linkTo(no), null, no);
});
test('a letter as tall as its window doesn’t grow for ever', () => { let h = 0; for (let i = 0; i < 500; i++) h = heightNow(h, h + 40, i); assert.ok(h <= 61 * 40); assert.equal(heightNow(100, 1e9, 1), TALLEST); assert.equal(heightNow(100, 'x', 1), 100); assert.equal(heightNow(100, 50, 99), 50); });
test('plain typing is told from a page with a look of its own', () => {
  for (const x of ['<p>Hello Maya,</p><p>See you at 09:30.</p>', '<div dir="ltr">Shall I bring dessert?<br><br>Tom</div>', 'Only words', '<div lang="en-GB"><span>One</span></div>']) assert.equal(bare(x), true, x);
  for (const x of ['<p style="color:#222">Hi</p>', '<p>See <a href="https://club.example/">this</a></p>', '<h1>January</h1>', '<img src="x">', '<table><tr><td>1</td></tr></table>', '<style>p{color:red}</style><p>Hi</p>']) assert.equal(bare(x), false, x);
});
test('someone’s own writing is on our page, and a page somebody designed is on its own', () => {
  for (const x of ['<div dir="ltr">Yes, <b>see you then</b>. <a href="https://maps.example/">Here</a></div><div style="color:#888">Tom</div>', '<style>p.MsoNormal{margin:0;font-size:11pt}</style><p class="MsoNormal"><span style="color:black">Hi</span></p>', '<ul><li>One</li></ul>']) assert.equal(own(x), true, x);
  for (const x of ['<table><tr><td>1</td></tr></table>', '<img alt="A">', '<div style="background-color:#fff">Hi</div>', '<style>.a{background:#fff}</style><p class="a">Hi</p>', '<p>Hi</p><center>Shop</center>']) assert.equal(own(x), false, x);
});

test('updates have a list of their own, which is a part of the inbox', () => {
  assert.equal(listingOf('updates'), 'updates'); assert.equal(listingOf('nonsense'), 'inbox'); assert.equal(boxHref('updates', 'ada@me.example'), '/mail/box/updates?at=ada%40me.example');
  assert.deepEqual([askOf('inbox'), askOf('inbox', false), askOf('updates'), askOf('sent')], [{ box: 'inbox', sort: 'people' }, { box: 'inbox' }, { box: 'inbox', sort: 'updates' }, { box: 'sent' }]);
});
test('a flag goes on what’s kept, and only your own last word is waited on', () => {
  assert.deepEqual(acts(row(), 'inbox').slice(-1), ['flag']); assert.deepEqual(acts(row({ flag: true }), 'sent', true).slice(-2), ['unflag', 'chase']); for (const b of ['drafts', 'spam', 'bin'] as const) assert.deepEqual(acts(row(), b, true), doings(row(), b));
  const now = at('2026-12-21T12:00:00Z'), fri = '2026-12-25T09:00:00Z', was = { unread: true, box: 'inbox', later: null, flag: false, chase: null };
  assert.deepEqual([changesOf('flag', 'inbox'), changesOf('unflag', 'inbox'), changesOf('chase', 'sent', fri), changesOf('chase', 'sent')], [{ flag: true }, { flag: false }, { chase: fri }, { chase: null }]);
  assert.deepEqual(backTo(was, { flag: true }, now), { flag: false }); assert.deepEqual(backTo({ ...was, chase: fri }, { chase: null }, now), { chase: fri }); assert.deepEqual(backTo({ ...was, chase: '2026-12-20T09:00:00Z' }, { chase: fri }, now), { chase: null }, 'a time that’s gone by is let go');
  assert.deepEqual([doneSaid({ flag: true }, 1), doneSaid({ flag: false }, 3), doneSaid({ chase: fri }, 1, 'on Friday'), doneSaid({ chase: null }, 1)], ['Flagged', '3 no longer flagged', 'You’ll be told on Friday if nobody answers', 'You won’t be told']);
  const [r] = settled([row({ waits: fri })], 'inbox', [{ thread: 'a', body: { flag: true } }, { thread: 'a', body: { chase: null } }], now); assert.equal(r!.flag, true); assert.equal(r!.waits, undefined);
});
test('all marked as read, on its way: what came since isn’t, and what’s done after it stands', () => {
  const now = at('2026-12-21T12:00:00Z'), until = '2026-12-21T10:00:00.000Z', all = [row(), row({ id: 'b', news: true }), row({ id: 'c', at: '2026-12-21T10:00:01Z' })], left = (box: 'inbox' | 'archive', ms: Parameters<typeof settled>[2], mine?: string) => settled(all, box, ms, now, mine).filter((r) => r.unread).map((r) => r.id);
  assert.deepEqual(left('inbox', [{ body: { unread: false, until } }]), ['c']); assert.deepEqual(left('inbox', [{ body: { unread: false, until, sort: 'people' } }]), ['b', 'c']); assert.deepEqual(left('inbox', [{ body: { unread: false, until, sort: 'updates' } }]), ['a', 'c']);
  assert.deepEqual(left('archive', [{ body: { unread: false, until } }]), ['a', 'b', 'c'], 'only the inbox'); assert.deepEqual(left('inbox', [{ body: { unread: false, until, mailbox: 'ada@me.example' } }]), ['a', 'b', 'c'], 'one address’s, seen from every address’s list'); assert.deepEqual(left('inbox', [{ body: { unread: false, until, mailbox: 'ada@me.example' } }], 'ada@me.example'), ['c']);
  assert.deepEqual(left('inbox', [{ body: { unread: false, until } }, { thread: 'a', body: { unread: true } }]), ['a', 'c']); assert.deepEqual(left('inbox', [{ thread: 'a', body: { unread: true } }, { body: { unread: false, until } }]), ['c']); assert.deepEqual(left('inbox', [{ body: { unread: false, until } }, { body: { unread: true, until, threads: ['b'] } }]), ['b', 'c'], 'and undone');
});
test('a draft keeps when to be told, and that it’s unsigned', () => {
  const d = { ...blank('drf_1'), to: [maya], text: 'Hello' }, fri = '2026-12-25T09:00:00Z'; assert.equal('chase' in bodyOf(d) || 'sign' in bodyOf(d), false);
  const b = bodyOf({ ...d, chase: fri, sign: false }); assert.equal(b.chase, fri); assert.equal(b.sign, false); const back = reopened(letter({ state: 'draft', chase: fri, sign: false })); assert.equal(back.chase, fri); assert.equal(back.sign, false); assert.equal('sign' in reopened(letter()), false);
  const waited = reopened(letter({ state: 'draft', older: 'ifl-mq1abc-k2m4p6q8' })); assert.equal(waited.older, 'ifl-mq1abc-k2m4p6q8'); assert.equal('older' in bodyOf(waited), false, 'InFlite keeps that itself');
});
test('every key does one thing, and the sheet of them has them all', () => {
  const k = (key: string) => keyOf({ key, ctrlKey: false, metaKey: false, altKey: false }); assert.deepEqual([k('s'), k('i'), k('S')], ['flag', 'readall', 'flag']); assert.equal(new Set(KEYS.map(([x]) => x)).size, KEYS.length); for (const [key, what] of KEYS) assert.equal(k(key), what);
});
test('part of a list: what each shows, and only what makes sense in a box is offered', () => {
  const all = [row(), row({ id: 'b', unread: false, flag: true }), row({ id: 'c', unread: false, files: 2 })], ids = (show: Parameters<typeof isShown>[1]) => all.filter((r) => isShown(r, show)).map((r) => r.id).join('');
  assert.deepEqual([ids(null), ids('unread'), ids('flagged'), ids('files')], ['abc', 'a', 'b', 'c']); assert.deepEqual([showsIn('drafts'), showsIn('sent'), showsIn('inbox').length], [[], ['flagged', 'files'], 3]);
  for (const [q, is] of [['from:ada', true], ['proofs Has:file', true], ['is: late', false], ['zara', false], ['re: from: us', false], ['aftermath:x', false]] as const) assert.equal(narrowed(q), is, q);
});
test('when to say nobody’s answered: a morning, said as anyone would', () => {
  const now = at('2026-12-21T12:00:00Z'), zone = 'Europe/London', all = chases(now, zone); assert.deepEqual(all.map((x) => x.at), ['2026-12-22T08:00:00.000Z', '2026-12-24T08:00:00.000Z', '2026-12-28T08:00:00.000Z']); assert.deepEqual(all.map((x) => x.say), ['Tuesday at 08:00', 'Thursday at 08:00', '28 December at 08:00'], 'the day it is, not the name over it again');
  assert.deepEqual([...all.map((x) => x.at), '2026-12-21T18:00:00Z', '2027-01-04T18:30:00Z'].map((x) => toldSaid(x, now, zone)), ['tomorrow', 'on Thursday', 'on 28 December', 'today at 18:00', 'on 4 January at 18:30']);
});
test('how much is unread in each, while some of it is being read', () => {
  const now = at('2026-12-21T12:00:00Z'), until = '2026-12-21T10:00:00.000Z', all = [row(), row({ id: 'b', news: true }), row({ id: 'c', at: '2026-12-21T10:00:01Z' })], left = (moving: Parameters<typeof unreadLeft>[2]) => { const n = unreadLeft({ people: 34, updates: 9 }, all, moving, now); return [n.people, n.updates]; };
  assert.deepEqual(left([]), [34, 9]); assert.deepEqual(left([{ thread: 'a', body: { unread: false } }]), [33, 9]); assert.deepEqual(left([{ thread: 'b', body: { box: 'archive' } }]), [34, 8]); assert.deepEqual(left([{ body: { unread: false, until, sort: 'people' } }]), [1, 9], 'what’s come since is still new'); assert.deepEqual(left([{ body: { unread: false, until } }]), [1, 0]);
  assert.deepEqual(left([{ body: { unread: false, until, mailbox: 'ada@me.example' } }]), [34, 9], 'one address’s aren’t all of them');
});
