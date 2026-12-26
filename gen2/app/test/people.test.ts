// What whoever runs InFlite reads about the people here, and about the older one: apart from how it looks.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { FirstLook, Move, PARTS, PersonRow, stillThere, type Part } from '@inflite/contract';
import { addressSaid } from '../src/parts/coming-back.ts'; import * as l from '../src/parts/looking-after.ts';

const now = Date.parse('2027-03-04T14:02:00Z'), c = { now, zone: 'Europe/London' }, days = (n: number) => new Date(now + n * 864e5).toISOString();
const person = (x: Partial<PersonRow> = {}): PersonRow => PersonRow.parse({ account: 'acc_tom', name: 'Tom', role: 'member', email: 'tom@post.example', state: 'here', made: '2026-12-01T09:00:00Z', used: days(0), devices: 2, apps: 0, back: { passkeys: 1, recovery: true, trusted: 2, email: true }, ...x }), none = { passkeys: 0, recovery: false, trusted: 0, email: false };
const letter = (x: object = {}) => ({ id: 'let_1', name: 'Sam', email: 'sam@post.example', words: 'Hello', at: days(-1), read: false, ...x });
const first = (x: object = {}): FirstLook => FirstLook.parse({ join: 'on', can: false, move: false, left: [], waiting: { found: 0, brought: 0, stuck: [] }, ...x });

test('each person has one line: when they were last here, to the day, and what’s different about them', () => {
  assert.equal(l.personSaid(person(), c), 'Here today. 2 devices'); assert.equal(l.personSaid(person({ used: days(-1), devices: 1 }), c), 'Here yesterday. 1 device'); assert.equal(l.personSaid(person({ used: days(-2), devices: 0 }), c), 'Here on Tuesday'); assert.equal(l.personSaid(person({ used: days(-7) }), c), 'Here on 25 February. 2 devices');
  assert.equal(l.personSaid(person({ state: 'waiting', used: null, devices: 0 }), c), 'Hasn’t come across yet'); assert.equal(l.personSaid(person({ state: 'leaving', leaves: days(10) }), c), 'Leaving on 14 March'); assert.equal(l.personSaid(person({ role: 'guest' }), c), 'Guest. Here today. 2 devices'); assert.equal(l.personSaid(person({ role: 'owner' }), c, { mine: true }), 'This is you');
});
test('two people of one name are told apart, by an address or by when they joined', () => {
  const all = [person(), person({ account: 'acc_2', name: 'TOM', email: null }), person({ account: 'acc_ada', name: 'Ada' })], alike = l.alikeOf(all); assert.deepEqual([...alike], ['acc_tom', 'acc_2']);
  assert.deepEqual(all.map((p) => l.personSaid(p, c, { alike: alike.has(p.account) })), ['tom@post.example. Here today. 2 devices', 'Joined on 1 December. Here today. 2 devices', 'Here today. 2 devices']);
  assert.equal(l.personSaid(person({ state: 'waiting', email: null, used: null, devices: 0 }), c, { alike: true }), 'Brought on 1 December. Hasn’t come across yet', 'nobody who’s never come has joined');
});
test('its row in Settings counts everyone, and who’s been asked', () => {
  const invites = [{ id: 'inv_1', by: { account: 'acc_maya', name: 'Maya' }, name: null, role: 'member' as const, made: days(0), expires: days(5) }]; assert.equal(l.peopleSaid({ people: [person(), person(), person(), person()], invites }), '4 people, 1 invited'); assert.equal(l.peopleSaid({ people: [person()], invites: [] }), 'Only you');
  assert.equal(l.inviteSaid(invites[0]!, 'acc_x', c), 'Asked by Maya. Runs out on Tuesday'); assert.equal(l.inviteSaid({ ...invites[0]!, role: 'guest', expires: days(9) }, 'acc_maya', c), 'As a guest, asked by you. Runs out on 13 March');
});
test('ways back in: a code to an address is only one when there’s no other', () => {
  assert.equal(l.waysSaid(person()), 'A passkey, a recovery key and 2 people they trust.'); assert.equal(l.waysSaid(person({ back: { ...none, email: true } })), 'A code to their email address.'); assert.equal(l.waysSaid(person({ back: none })), 'None yet.'); assert.equal(l.waysSaid(person({ back: none, state: 'waiting' })), 'None but the older InFlite.');
  assert.equal(l.waysSaid(person({ back: { ...none, passkeys: 3, trusted: 1 } })), '3 passkeys and 1 person they trust.');
});
test('what needs whoever runs it, and nothing when nothing does', () => {
  const need = (p: Partial<PersonRow>, letters = [] as l.Letter[]) => l.needsOf([person(p)], letters, 'acc_maya', c).map((n) => [n.title, n.href]);
  assert.deepEqual(need({}), []); assert.deepEqual(need({ back: none }), [['Tom has no way back in', '/settings/people?person=acc_tom']]); assert.deepEqual(need({ back: none, state: 'waiting', used: null }), [['Tom has no way in but the older InFlite', '/settings/people?person=acc_tom']]);
  assert.deepEqual(need({ used: days(-366) }), [['Tom hasn’t been for a year', '/settings/people?person=acc_tom']]); assert.deepEqual(need({ used: days(-300) }), []); assert.deepEqual(need({ used: null, made: days(-400) }).length, 1);
  assert.deepEqual(need({ state: 'waiting', used: null, made: days(-400) }), [], 'someone who was brought isn’t waited for'); assert.deepEqual(need({ back: none, state: 'leaving', leaves: days(3) }), []);
  assert.deepEqual(l.needsOf([person({ account: 'acc_maya', role: 'owner', back: none, used: days(-400) })], [], 'acc_maya', c).map((n) => [n.title, n.href]), [['You have no way back in', '/settings/recovery']]);
  assert.match(l.needsOf([person({ role: 'owner', back: none })], [], 'acc_maya', c)[0]!.detail, /only they can add one/, 'nothing can be done from here for someone else who runs it');
  assert.deepEqual(need({}, [letter(), letter({ read: true }), letter({ id: 'let_3' })]), [['2 messages', undefined]]); assert.deepEqual(need({}, [letter({ read: true })]), []);
});
test('helping someone back in: what’ll happen is said first, and never that a link they’re shown is safe to open', () => {
  const says = (p: Partial<PersonRow>) => l.helpSaid(person(p), c), old = { used: days(-20) }, no = { ...person().back, email: false };
  assert.deepEqual(says(old), { act: 'Email it', doing: 'Emailing it', says: ['We’ll email a link to tom@post.example. It lets them in once. You won’t see it.'] }); assert.match(says({ used: days(-2) }).says[1]!, /^Tom was here on Tuesday, so it starts working tomorrow at 14:02\. They’re told now/);
  const link = says({ ...old, back: no }); assert.equal(link.act, 'Make a link'); assert.match(link.says[0]!, /no address we know is theirs.* starts working in three days, and they’re told now, everywhere we can reach them, so that they can stop it\.$/); assert.match(link.says[1]!, /gets in as Tom and can read what isn’t sealed: give it to nobody else, and don’t open it yourself/);
  assert.match(says({ back: no }).says[0]!, /Tom was here today, so it starts working tomorrow at 14:02, and they’re told now/); assert.match(says({ back: no, state: 'waiting', used: null }).says[0]!, /If nothing of theirs has come across yet, it works at once, for an hour\. If something has, it starts working in three days, and/);
});
test('and what did happen is what InFlite answered: when it works, and how far word got', () => {
  const said = (x: Partial<l.Helped>, p: Partial<PersonRow> = {}) => l.helpedSaid({ sent: null, ready: days(3), expires: days(4), told: 2, ...x }, person(p), c);
  assert.equal(said({}).when, 'Starts working on Sunday at 14:02. Runs out on Monday at 14:02.'); assert.equal(said({ sent: 'tom@post.example', ready: days(0), expires: days(1) }).when, 'Works now, once. Runs out tomorrow at 14:02.');
  assert.equal(said({ sent: 'tom@post.example', told: 3 }).told, '2 devices and their address have been told.'); assert.equal(said({ sent: 'tom@post.example', told: 1 }).told, 'Their address has been told. They have no device here to tell.');
  assert.equal(said({}, { email: null }).told, '2 devices have been told.'); assert.equal(said({ told: 1 }, { email: null }).told, '1 device has been told.'); assert.equal(said({}).told, '2 of their devices and addresses have been told.', 'which of them it was isn’t known');
  assert.deepEqual([said({ told: 0 }, { email: null }).told, said({ told: 0 }).told], ['Nobody could be told. They’ve no device or address here.', 'Nobody could be told. They have no device here, and the email to their address couldn’t be sent.']); assert.equal(said({ told: 0 }).nobody, true); assert.equal(said({}).nobody, false);
});
test('signing someone out says how they’d get in again, and never promises a passkey they haven’t got', () => {
  assert.equal(l.endSaid(person()), 'On 2 devices. They can sign in again with their passkey.'); assert.match(l.endSaid(person({ devices: 1, back: { ...none, recovery: true, trusted: 1 } })), /^On 1 device\. They have no passkey, so to get in again they’d use a recovery key or 1 person they trust\.$/); assert.match(l.endSaid(person({ back: none })), /they’d need a link from you/);
  assert.equal(l.endSaid(person({ apps: 1 })), 'On 2 devices and 1 app. They can sign in again with their passkey.'); assert.equal(l.onSaid(person({ devices: 0, apps: 2 })), 'On 2 apps', 'an app can get in with no device there'); assert.equal(l.onSaid(person({ devices: 0 })), '');
});
test('removing someone says the day, what goes and who’s told, and someone who never came goes at once', () => {
  assert.deepEqual(l.removeSaid(person(), c), ['Tom’s account will be deleted on 18 March, with everything in it. Things they shared stay with the people they shared them with.', 'They’ll be emailed, and you can change your mind until then.']);
  assert.match(l.removeSaid(person({ back: { ...none, passkeys: 1 } }), c)[1]!, /^They’re told on their devices/); assert.match(l.removeSaid(person({ devices: 0, back: none }), c)[1]!, /tell them yourself\. You can change your mind until then\.$/); assert.match(l.removeSaid(person({ state: 'waiting' }), c)[0]!, /has never come here, so this goes at once/); assert.match(l.removeSaid(person({ state: 'waiting' }), c)[1]!, /^What they’d said to friends there stays in those friends’ chats\./);
});
test('keeping someone says they’re told, but for one who never came and doesn’t know', () => {
  assert.match(l.keepSaid(person({ state: 'leaving', leaves: days(3) }))[0]!, /and they’re told\.$/); assert.match(l.keepSaid(person({ state: 'leaving', leaves: days(3), used: null, devices: 0 })).join(' '), /never come here, so they aren’t told\. .*deleted theirs in the older InFlite/);
});

/* ---- the older InFlite ---- */
test('what’s left: every part says it as it was said, with whose it is, and every other thing says what to do about it', () => {
  const left = stillThere(['acc_1', 'acc_2'], []).map(({ part, n, say }) => ({ part, n, say, who: [{ account: 'acc_1', name: 'Ada' }] })), rows = l.leftOf(first({ left }));
  assert.equal(rows.length, Object.keys(PARTS).length); assert.deepEqual(rows.find((r) => r.key === 'files'), { key: 'files', title: 'Files', detail: '2 people’s are still only in the older InFlite', who: [{ account: 'acc_1', name: 'Ada' }] }); for (const r of rows) assert.ok(r.title && r.detail && !r.detail.includes(':'), r.key);
  // (each name `Rest` has, as routes.ts lists them)
  for (const part of ['looked', 'owed', 'ways', 'signed-in', 'moves', 'connections', 'devices', 'new-mail', 'mail-aside', 'silent-mail', 'first']) { const [r] = l.leftOf(first({ left: [{ part, n: 1, say: 'Something’s there.' }] })); assert.ok(r!.how, part); assert.equal(r!.title, 'Something’s there'); assert.equal(r!.who, undefined); }
  assert.deepEqual(l.leftOf(first({ left: [{ part: 'a-new-one', n: 1, say: 'Something new.' }, { part: 'to-bring', n: 1, say: '1 person hasn’t been brought across.' }, { part: 'older', n: 1, say: '1 person’s name and old Chat key are only in the older InFlite.' }] })), [{ key: 'a-new-one', title: 'Something new', how: undefined }], 'one that isn’t known is still shown, and those to bring have a block of their own');
  assert.equal(l.leftOf(first({ left: [{ part: 'files', n: 1, say: 'Files: one person’s is still only in the older InFlite.' }] }))[0]!.who, null, 'their names couldn’t be had');
});
test('what’s done is what isn’t left, and nothing is when it couldn’t be asked', () => {
  const all = Object.keys(PARTS) as Part[], done = l.doneOf(first({ left: [{ part: 'files', n: 1, say: 'x' }, { part: 'ways', n: 1, say: 'y' }] })); assert.equal(done.length, all.length - 1); assert.ok(!done.includes('Files')); assert.ok(done.includes('Photos')); for (const part of ['first', 'looked', 'to-bring']) assert.deepEqual(l.doneOf(first({ left: [{ part, n: 1, say: 'x' }] })), [], part);
  // (the names the services say them by)
  for (const { say } of stillThere([], [])) assert.ok(l.doneOf(first()).includes(say.split(':')[0]!), say);
});
test('bringing people: how many, what it means, and why someone couldn’t be', () => {
  assert.equal(l.bringSaid(first()), null); assert.match(l.bringSaid(first({ waiting: { found: 3, brought: 1, stuck: [] } }))!, /^3 people are only in the older InFlite\. This makes them all ready here\. They aren’t sent anything, but the older InFlite will show each of them a sign-in by InFlite 2\.$/); assert.match(l.bringSaid(first({ waiting: { found: 1, brought: 1, stuck: [] } }))!, /^1 person is .* makes them ready .* will show them a sign-in by InFlite 2\.$/);
  const older = { part: 'older', n: 2, say: '2 people’s names and old Chat keys are only in the older InFlite.' }; assert.equal(l.bringSaid(first({ left: [older] })), `${older.say} This copies them here, still locked. Nothing there changes.`);
  assert.equal(l.broughtSaid(3), '3 brought. They can come in whenever they like, even after the older InFlite has gone.'); assert.deepEqual(l.stuckSaid([{ why: 'going', n: 1 }, { why: 'busy', n: 0 }, { why: 'toString', n: 2 }]), ['1 couldn’t be: they’re deleting their account there.', '2 couldn’t be.']); for (const why of ['going', 'busy', 'refused', 'gone']) assert.match(l.stuckSaid([{ why, n: 2 }])[0]!, /^2 couldn’t be: .+\.$/);
});
test('bringing one person’s things says where each has got to, for every area there is', () => {
  const said = (m: Record<string, string>) => l.movesSaid(Object.entries(m).map(([id, state]) => ({ id, state })) as Parameters<typeof l.movesSaid>[0]);
  assert.equal(said({ diary: 'moved', files: 'moved' }), 'It’s all here now.'); assert.equal(said({ diary: 'moving', files: 'moving', weather: 'moved', chat: 'waiting', mail: 'stuck' }), 'The diary and files are on their way. Weather is here. Chat waits for something only they can do. Mail couldn’t be moved just now.'); assert.equal(said({ files: 'moving' }), 'Files are on their way.');
  for (const id of Move.shape.id.options) assert.ok(!said({ [id]: 'moving', x: 'moved' }).toLowerCase().startsWith('undefined')); for (const s of Move.shape.state.options) assert.ok(said({ diary: s, files: 'stuck' }).toLowerCase().includes('diary'), s);
});
test('and what can’t be moved here yet is never said to have come', () => {
  const said = (m: Record<string, string>, part: string) => l.movesSaid(Object.entries(m).map(([id, state]) => ({ id, state })) as Parameters<typeof l.movesSaid>[0], part);
  assert.equal(said({ diary: 'moved' }, 'files'), 'Files can’t be brought here yet. The diary is here.'); assert.equal(said({ diary: 'moved' }, 'notes'), 'It’s all here now.'); assert.equal(said({ files: 'moving' }, 'files'), 'Files are on their way.');
  // (each part moves with one of the areas there are)
  const all = Object.fromEntries(Move.shape.id.options.map((id) => [id, 'moved'])); for (const part of Object.keys(PARTS)) assert.equal(said(all, part), 'It’s all here now.', part);
});
test('the address, and when the older one can be stopped: why not is always the first thing in the way', () => {
  const thing = { part: 'moves', n: 1, say: 'x.' }, why = (x: object) => l.whyNotYet(first(x), c); assert.equal(l.addressSaid(first()).title, 'InFlite can’t move to inflite.ai yet'); assert.equal(l.addressSaid(first({ move: true })).title, 'InFlite can move to inflite.ai'); assert.equal(l.addressSaid(first({ move: true, quiet: days(3) })).title, 'InFlite is at inflite.ai');
  const silent = [{ part: 'silent-live', n: 1, say: 'Connections couldn’t say what’s left just now.' }]; assert.equal(l.addressSaid(first({ left: silent })).title, 'Where InFlite is couldn’t be looked up', 'it may have moved long ago: only live’s answer says');
  assert.equal(why({ can: true }), null); assert.match(why({ left: [thing], quiet: days(9) })!, /There’s 1 thing left to do above/); assert.match(why({ left: [thing, { ...thing, part: 'ways' }] })!, /There are 2 things/); assert.match(why({})!, /has to move to inflite\.ai first/); assert.match(why({ quiet: days(29) })!, /until 2 April, so that a month has gone by/);
  assert.match(l.asleepSaid(1), /^1 device .* hasn’t been heard from for sixty days\. It stops nothing\.$/); assert.match(l.asleepSaid(2), /^2 devices .* haven’t .* They stop nothing\.$/);
  assert.equal(l.behindSaid([{ part: 'files', n: 1 }]), 'Files: 1 person left some behind. They chose to, and it stops nothing.'); assert.equal(l.behindSaid([{ part: 'files', n: 1 }, { part: 'notes', n: 2 }]), 'Files: 1 person left some behind. Notes: 2 people left some behind. They chose to, and it stops nothing.');
});
test('bringing everyone goes on until there’s nobody left to try, waits when it’s told to, and never goes round for ever', async () => {
  const run = async (answers: ({ brought: number; left: number } | { wait: number })[], on = () => true) => { const told: [number, boolean][] = [], rests: number[] = [], given = [...answers]; let asked = 0; const n = await l.bringAll(async () => { asked++; return given.length > 1 ? given.shift()! : given[0]!; }, { told: (...x) => { told.push(x); }, on, rest: async (s) => { rests.push(s); } }); return { n, asked, told, rests }; };
  assert.deepEqual(await run([{ brought: 10, left: 13 }, { wait: 40 }, { brought: 9, left: 3 }, { brought: 3, left: 0 }]), { n: 22, asked: 4, told: [[10, false], [10, true], [19, false], [22, false]], rests: [40] });
  assert.equal((await run([{ brought: 0, left: 5 }])).asked, 4, 'asking again gets nowhere'); let left = 2; assert.equal((await run([{ brought: 10, left: 90 }, { brought: 10, left: 80 }, { brought: 10, left: 70 }], () => left-- > 0)).n, 20, 'and it stops when the page has gone');
});
test('an answer goes to the address that was typed, and to nowhere else', () => {
  assert.equal(l.answerTo(letter()), 'mailto:sam@post.example?subject=Your%20message%20to%20InFlite'); assert.equal(l.answerTo(letter({ email: 'sam@post.example?bcc=all@post.example' })), null); assert.equal(l.answerTo(letter({ email: 'sam@post.example?bcc=x' })), 'mailto:sam@post.example%3Fbcc%3Dx?subject=Your%20message%20to%20InFlite'); for (const email of ['ring me', '', 'a@b,c@d', 'a b@c']) assert.equal(l.answerTo(letter({ email })), null, email);
});
test('an address that isn’t whole is said to be, once they’ve gone on from it, and not while they’re typing or when there’s nothing', () => {
  for (const half of ['maya', 'maya@', 'maya@home', '@home.example', 'maya home@home.example']) { assert.equal(addressSaid(half, true), 'That doesn’t look like a whole email address.', half); assert.equal(addressSaid(half, false), undefined, half); }
  for (const x of ['', '  ', 'maya@home.example', ' maya@home.example ']) assert.equal(addressSaid(x, true), undefined, x);
});
