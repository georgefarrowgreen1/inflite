// Conversations in words, and everyone put into one list, once.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as t from '../src/parts/talk.ts';

const zone = 'Europe/London', now = Date.parse('2026-12-21T13:05:00Z'), c = { zone, now }, at = (time: string, day = '2026-12-21') => Date.parse(`${day}T${time}:00Z`);
const msg = (x: Partial<t.Msg>): t.Msg => ({ id: 'm1', from: 'them', at: at('12:30'), kind: 'text', reactions: {}, read: false, delivered: true, recalled: false, flight: { flying: false, sentAt: null, landsAt: null, lost: false, waiting: false, way: 'instant', pigeon: null }, ...x });
const flight = (x: object) => ({ flying: false, sentAt: at('12:00'), landsAt: null, lost: false, waiting: false, way: 'pigeon', pigeon: 'standard', ...x });

test('a message is its words, and a pigeon says when it lands without saying what it carries', () => {
  assert.deepEqual(t.saidIn(msg({ text: 'Shall I bring dessert?' }), 'Maya', c), { text: 'Shall I bring dessert?', quiet: false });
  assert.deepEqual(t.saidIn(msg({ flight: flight({ flying: true, landsAt: at('14:20') }) }), 'Tom', c), { text: 'A pigeon is on its way. It lands at 14:20', quiet: true });
  assert.equal(t.saidIn(msg({ text: 'not for reading yet', flight: flight({ flying: true, landsAt: at('09:15', '2026-12-22'), pigeon: 'swift' }) }), 'Tom', c).text, 'A swift pigeon is on its way. It lands tomorrow at 09:15');
  assert.equal(t.saidIn(msg({ flight: flight({ lost: true }) }), 'Tom', c).text, 'A pigeon from Tom got lost on the way'); assert.equal(t.saidIn(msg({ recalled: true, from: 'me' }), 'Tom', c).text, 'You took this back');
  assert.deepEqual(t.saidIn(msg({ kind: 'system' }), 'Tom', c), { text: 'This can’t be opened on this device', quiet: true }); assert.equal(t.saidIn(msg({ kind: 'card', card: { say: 'Rain at 17:00' } }), 'Tom', c).text, 'Rain at 17:00');
});
test('under it: when, and how far it’s got', () => {
  const mine = (x: Partial<t.Msg>, o?: Parameters<typeof t.footOf>[2]) => t.footOf(msg({ from: 'me', ...x }), c, o), out = (state: t.Outgoing['state']) => ({ out: { id: 'm1', chatId: 'f1', state } });
  assert.deepEqual([mine({}), mine({ read: true }), mine({ read: true }, { group: true }), mine({}, out('queued')), mine({}, out('sending')), mine({}, out('failed'))], ['12:30', '12:30, read', '12:30', 'Waiting to send', 'Sending', 'Not sent']);
  assert.equal(mine({ flight: flight({ flying: true, landsAt: at('10:00', '2026-12-29'), pigeon: 'rocket' }) }), 'By rocket pigeon, lands on 29 December at 10:00'); assert.equal(mine({ kind: 'viewonce', opened: 1 }), '12:30, opened'); assert.equal(t.footOf(msg({ expires: at('18:00') }), c), '12:30, goes at 18:00');
});
test('only what’s still flying or hasn’t set off can be taken back', () => {
  const can = (x: Partial<t.Msg>, o?: t.Outgoing) => t.canTakeBack(msg({ from: 'me', ...x }), o); assert.deepEqual([can({}), can({ flight: flight({ flying: true }) }), can({ flight: flight({ waiting: true, landsAt: at('18:00') }) }), can({ flight: flight({ flying: true }), from: 'them' }), can({ flight: flight({ flying: true }), recalled: true })], [false, true, true, false, false]);
});
test('messages sit under their own day, on this person’s clocks', () => {
  const days = t.byDay([msg({ id: 'a', at: at('23:30', '2026-12-19') }), msg({ id: 'b', at: at('00:30', '2026-12-20') }), msg({ id: 'c' }), msg({ id: 'd' })], zone);
  assert.deepEqual(days.map((d) => [t.markOf(d.day, c), d.msgs.map((m) => m.id).join('')]), [['Saturday 19 December', 'a'], ['Yesterday', 'b'], ['Today', 'cd']]);
  assert.deepEqual([t.quoteOf(undefined), t.quoteOf(msg({ kind: 'voice', media: { ref: 'm1', kind: 'voice' } })), t.quoteOf(msg({ kind: 'viewonce' })), t.quoteOf(msg({ text: 'Two\n lines' }))], ['An earlier message', 'A recording', 'A photo', 'Two lines']);
});

const row = (x: Partial<t.TalkRow>): t.TalkRow => ({ id: 'f1', kind: 'friend', name: 'Maya', avatar: null, unread: 0, flying: 0, pinned: false, at: at('13:04'), keyChanged: false, line: 'Shall I bring dessert?', ...x });
const mail = (x: Partial<t.MailRow>): t.MailRow => ({ id: 't1', subject: 'Your visit', from: 'Alder Dental', address: 'hello@alder.example', preview: 'See you', at: '2026-12-21T12:00:00.000Z', unread: false, count: 1, labels: [], files: 0, found: [], ...x });
const people: t.Listed[] = [{ id: 'per_m', name: 'Maya Okafor', kind: 'person', gen1: 'f1' }, { id: 'per_a', name: 'Alder Dental', kind: 'business' }], emails = new Map([['hello@alder.example', 'per_a'], ['maya@okafor.example', 'per_m']]);
test('everyone once, newest first, and a line is a chat’s or a mail’s but never both', () => {
  const all = t.conversations([row({}), row({ id: 'g1', kind: 'group', name: 'Ride club', at: at('09:00'), unread: 4, line: 'Sunday at 8 or 9?' })], [mail({}), mail({ id: 't2', at: '2026-12-20T12:00:00.000Z', unread: true }), mail({ id: 't3', address: 'Someone@else.example', from: 'Someone Else', at: '2026-12-01T12:00:00.000Z' })], people, emails, c);
  assert.deepEqual(all.map((x) => [x.name, x.via, x.end, x.unread, x.href]), [['Maya Okafor', 'chat', '1 min ago', 0, '/people/chat/f1'], ['Alder Dental', 'mail', 'Mail', 1, '/people/mail/t2'], ['Ride club', 'chat', '09:00', 4, '/people/group/g1'], ['Someone Else', 'mail', 'Mail', 0, '/people/mail/t3']]); assert.equal(t.waitingSaid(all), '2 waiting for you');
});
test('new mail isn’t hidden behind a chat that’s been read, nor a chat behind mail, and neither borrows the other’s words', () => {
  const from = mail({ id: 't9', address: 'Maya@okafor.example', from: 'M Okafor', subject: 'Photos', at: '2026-12-21T08:00:00.000Z', unread: true });
  const [a] = t.conversations([row({})], [from], people, emails, c); assert.deepEqual([a!.name, a!.via, a!.detail, a!.end, a!.unread], ['Maya Okafor', 'mail', 'Photos', 'Mail', 1]); assert.equal(a!.letter?.id, 't9');
  const [b] = t.conversations([row({ unread: 2 })], [{ ...from, at: '2026-12-21T13:03:00.000Z' }], people, emails, c); assert.deepEqual([b!.via, b!.detail, b!.unread], ['chat', 'Shall I bring dessert?', 3]); assert.equal(b!.letter, undefined);
  // (who it's from isn't proved, and the line has their name on it: it says so first)
  assert.deepEqual([[], ['Updates', 'Unverified']].map((labels) => t.conversations([], [{ ...from, labels }], people, emails, c)[0]!.detail), ['Photos', 'Unverified: Photos']); assert.deepEqual([t.letterSaid({ subject: '', preview: 'See you', labels: ['Unverified'] }), t.letterSaid({ subject: '', preview: '', labels: [] }, 'No subject')], ['Unverified: See you', 'No subject']);
  // (whose face may go by it)
  assert.deepEqual([from, { ...from, labels: ['Updates', 'Unverified'] }, { ...from, id: 'g1_t9' }].map(t.proved), [true, false, false]);
  const said = (x: Partial<t.TalkRow>) => t.conversations([row(x)], [], people, emails, c)[0]!.detail; assert.deepEqual([said({ line: undefined }), said({ line: '', flying: 1 }), said({ line: '', at: 0 }), said({ keyChanged: true })], ['A sealed message', 'A pigeon is on its way', 'Say hello', 'Their key has changed']);
});
test('birthdays that are near, and who could be the same person', () => {
  assert.deepEqual(t.birthdays([{ ...people[0]!, detail: 'Birthday on Friday' }, { ...people[1]!, detail: 'hello@alder.example' }, { id: 'x', name: 'Nan', kind: 'person', detail: 'Birthday tomorrow' }]).map((p) => p.detail), ['Friday', 'Tomorrow']);
  const all: t.Listed[] = [...people, { id: 'per_t', name: 'Tom Reyes', kind: 'person' }, { id: 'per_m2', name: 'Maya', kind: 'person' }]; assert.deepEqual(t.joinable(all, 'per_m', 'Maya Okafor', 'person').map((p) => p.id), ['per_m2', 'per_t']); assert.deepEqual(t.joinable(all, 'per_m', 'Maya Okafor', 'person', 'rey').map((p) => p.id), ['per_t']);
});
test('no chats is said as it is, with the way on, and what’s said of asking someone is plain', () => {
  assert.equal(t.standingSaid('ready', true), null); assert.deepEqual((['locked', 'unset', 'other', 'none', 'away'] as const).map((s) => t.standingSaid(s, true)!.way), ['open', 'setup', 'password', 'again', 'again']); assert.equal(t.standingSaid('offline', false)!.title, 'You’re offline');
  assert.deepEqual(['Request sent to @tom_reyes.', '@tom joined your flock.', 'No one has that handle. Check the spelling.', 'Your request to @tom is still waiting.', 'You blocked @tom. Unblock them in Privacy & Security first.', 'That’s you.'].map((x) => t.askedSaid(x, 'Tom')),
    ['Asked. You can chat once Tom says yes.', 'You and Tom can chat now.', 'Nobody goes by that name in Chat. Check how it’s spelt.', 'You’ve asked already. Tom hasn’t answered yet.', 'You’ve blocked Tom. Unblock them first.', 'That’s your own name.']);
  const f: t.Friend = { id: 'f', handle: 'm', name: 'Maya', avatar: null, online: false, lastSeen: at('12:50'), keyChanged: false, verified: false, blocked: false }; assert.deepEqual([t.aboutNow({ ...f, online: true }, c), t.aboutNow(f, c), t.aboutNow({ ...f, lastSeen: at('09:00') }, c), t.aboutNow({ ...f, lastSeen: at('09:00', '2026-12-20') }, c), t.aboutNow({ ...f, lastSeen: at('09:00', '2026-12-01') }, c), t.aboutNow({ ...f, lastSeen: null }, c)], ['Here now', 'Last here 15 min ago', 'Last here at 09:00', 'Last here yesterday', 'Last here on 1 December', '']);
  assert.equal(t.membersSaid({ id: 'g', name: 'G', muted: false, members: [{ id: 'me', name: 'Ada Lind' }, { id: 'a', name: 'Maya Okafor' }, { id: 'b', name: 'Tom Reyes' }] }, 'me'), 'You, Maya and Tom'); assert.deepEqual(t.digitsIn('1234567890'), ['12345', '67890']); assert.equal(t.dialled('+44 (0)7700 900123'), '+447700900123'); assert.equal(t.dialled('0118 496 0000'), '01184960000');
});

/* ---- what this device keeps of it ---- */
import type { Said } from '@inflite/contract'; import { TABLES, memoryChats, nameOf, newChatId, newTurn, type Out, type Write } from '../src/chat/store.ts';
const said = (id: string, at: string, chat = 'cht_1'): Said => ({ id, chat, by: 'acc_tom', at: `2026-12-21T${at}:00.000Z`, form: 2, n: 0, files: [] });
test('each account’s is a store of its own, so nobody opens, or clears away, another’s', () => { assert.notEqual(nameOf('acc_maya'), nameOf('acc_tom')); assert.equal(nameOf('acc_maya'), 'inflite2-chat-acc_maya'); });
test('what’s kept of a chat is read a part at a time, oldest first, from either side of a place in it', async () => {
  const db = memoryChats(); await db.write([said('msg_c', '12:00'), said('msg_a', '10:00'), said('msg_b', '11:00'), said('msg_z', '11:30', 'cht_2')].map((put) => ({ in: 'said', put })));
  const ids = async (o: Parameters<typeof db.page>[1]) => (await db.page('cht_1', o)).map((s) => s.id.slice(4)).join(''); const noon = '2026-12-21T12:00:00.000Z', ten = '2026-12-21T10:00:00.000Z';
  assert.deepEqual([await ids({ most: 2 }), await ids({ before: noon, most: 1 }), await ids({ after: ten, most: 1 }), await ids({ after: noon, most: 5 }), (await db.said('msg_z'))?.chat, await db.said('msg_q')], ['bc', 'b', 'b', '', 'cht_2', undefined]);
  assert.equal((await db.get('said', ['cht_1', ten]))?.id, 'msg_a'); await db.write([{ in: 'said', drop: ['cht_1', ten] }]); assert.equal(await ids({ most: 9 }), 'bc');
});
test('one mark each, nothing kept is changed from outside, and whoever’s listening hears it all at once until they stop', async () => {
  const db = memoryChats(), heard: Write[][] = [], stop = db.heard((w) => heard.push(w)), mark = (by: string, id: string) => ({ msg: 'msg_a', chat: 'cht_1', by, id, form: 2 as const, body: id, at: '2026-12-21T10:00:00.000Z' });
  const one = mark('acc_ada', 'mrk_1'); await db.write([{ in: 'marks', put: one }, { in: 'marks', put: mark('acc_tom', 'mrk_2') }]); one.body = 'other'; await db.write([{ in: 'marks', put: mark('acc_tom', 'mrk_3') }]);
  const got = await db.marksOn(['msg_a', 'msg_b']); assert.deepEqual(got.map((m) => [m.by, m.body]), [['acc_ada', 'mrk_1'], ['acc_tom', 'mrk_3']]); got[0]!.body = 'other'; assert.equal((await db.marksOn(['msg_a']))[0]!.body, 'mrk_1');
  assert.deepEqual(heard.map((w) => w.length), [2, 1]); stop(); await db.write([{ in: 'marks', clear: true }]); assert.deepEqual([heard.length, (await db.all('marks')).length], [2, 0]);
});
test('what’s waiting goes in the order it was done, and an id made here is one InFlite takes', async () => {
  const db = memoryChats(), put = (now: number, id: string): Write => ({ in: 'out', put: { turn: newTurn(now), chat: 'cht_1', id, at: now, tries: 0, do: 'back' } satisfies Out });
  await db.write([put(1_000_000, 'msg_c'), put(999, 'msg_a'), put(1000, 'msg_b')]); assert.deepEqual((await db.all('out')).map((o) => o.id), ['msg_a', 'msg_b', 'msg_c']); assert.notEqual(newTurn(5), newTurn(5));
  const all = Array.from({ length: 200 }, () => newTurn()); assert.deepEqual(all.toSorted(), all, 'several done at once, too');
  for (const kind of ['cht', 'msg', 'mrk', 'cfl'] as const) assert.match(newChatId(kind), new RegExp(`^${kind}_[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`), 'and the older Chat would too'); assert.equal(Object.keys(TABLES).length, 10);
});
