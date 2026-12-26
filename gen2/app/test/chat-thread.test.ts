// A conversation in words (app/src/screens/chat/words.ts): who said what without a stop, how the newest stands, what's said in place of a message,
// links, and names in what's being written. Nobody in it is real.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Chat, Line, Them, WhoIsHere } from '../src/chat/index.ts';
import { atSaid, bareLink, copied, couldBe, happenedSaid, headSaid, insteadSaid, itemIn, lineSaid, moved, naming, newOf, notYetSaid, parted, pieces, standsSaid, whoSaid } from '../src/screens/chat/words.ts';

const T = Date.parse('2026-12-23T14:00:00Z'), MIN = 60e3, clock = { zone: 'Europe/London', now: T }, them = (name: string): Them => ({ account: `acc_${name.split(' ')[0]!.toLowerCase()}`, name, avatar: null, online: false, lastSeen: null, came: true, keyChanged: false, checked: false }), [maya, tom, ada, sam] = ['Maya Okafor', 'Tom Reyes', 'Ada Lind', 'Sam Hill'].map(them) as [Them, Them, Them, Them];
let n = 0; const line = (by: Them, at: number, o: Partial<Line> = {}): Line => ({ id: `msg_${++n}`, at, mine: by === maya, by: by.account, name: by.name, avatar: null, body: { v: 1, t: `line ${n}` }, files: [], marks: [], can: { edit: false, back: false, forward: true, mark: true }, ...o });
const shape = (all: Line[], from?: string) => pieces(all, 'Europe/London', from).map((p) => p.is === 'run' ? p.lines.length : p.is === 'day' ? p.day : p.is);

test('a run is one person’s, under five minutes apart, on one day, and nothing between', () => {
  assert.deepEqual(shape([]), []); assert.deepEqual(shape([line(tom, T), line(tom, T + 4 * MIN), line(tom, T + 8 * MIN), line(tom, T + 13 * MIN), line(maya, T + 13 * MIN)]), ['2026-12-23', 3, 1, 1]);
  const late = Date.parse('2026-12-23T23:59:00Z'), b = line(tom, late + 2 * MIN); assert.deepEqual(shape([line(tom, late), b], b.id), ['2026-12-23', 1, '2026-12-24', 'new', 1]);
  assert.deepEqual(shape([line(tom, T), line(tom, T, { body: undefined, happened: { is: 'joined', who: [ada] } }), line(tom, T)]), ['2026-12-23', 1, 'note', 1]);
  // (one that's waited since yesterday goes last, and isn't under yesterday again)
  assert.deepEqual(shape([line(tom, T), line(maya, T - 864e5, { going: { state: 'waiting' } })]), ['2026-12-23', 1, 1]);
});
test('what happened is said with who did it', () => {
  const said = (by: Them, happened: Line['happened']) => happenedSaid(line(by, T, { happened }), maya.account);
  assert.deepEqual([said(tom, { is: 'joined', who: [ada, maya] }), said(ada, { is: 'joined', who: [ada] }), said(ada, { is: 'left', who: [ada] }), said(maya, { is: 'out', who: [sam] }), said(ada, { is: 'named', who: [], name: 'Sunday riders' }), said(ada, { is: 'named', who: [], name: ' ' }), said(tom, { is: 'key', who: [tom] }), said(maya, { is: 'key', who: [maya] }), said(tom, { is: 'fades', who: [], days: 7 }), said(tom, { is: 'fades', who: [], days: 1 }), said(tom, { is: 'fades', who: [], days: null })],
    ['Tom added Ada and you', 'Ada joined', 'Ada left', 'You took Sam out', 'Ada changed the name to Sunday riders', 'Ada took the name away', 'Tom’s key changed', 'Your key changed', 'Messages fade 7 days after they’re read', 'Messages fade a day after they’re read', 'Messages stay for 30 days from now on']);
});
test('what can’t be shown says why, and every message has one line for it', () => {
  assert.deepEqual((['back', 'locked', 'newer', 'stranger'] as const).map((not) => insteadSaid(line(sam, T, { not }))), ['Taken back', 'This can’t be opened on this device', 'Update InFlite to read this', 'From Sam Hill, who nobody here added.']); assert.equal(insteadSaid(line(maya, T, { not: 'back' })), 'You took this back');
  const file = { id: 'cfl_1', k: 'k', kind: 'photo' as const, mime: 'image/jpeg', size: 1 }; assert.equal(lineSaid(line(tom, T, { body: { v: 1, files: [file, file] }, files: [file, file] })), '2 photos'); assert.equal(lineSaid(line(tom, T, { body: { v: 1, files: [{ ...file, once: true }] }, files: [{ ...file, once: true, seen: true }] })), 'Photo, seen'); assert.equal(lineSaid(line(tom, T, { body: undefined, not: 'back' })), 'Taken back');
  assert.equal(copied([line(tom, T, { body: { v: 1, t: 'One' } })], clock), 'One'); assert.equal(copied([line(tom, T, { body: { v: 1, t: 'One' } }), line(ada, T, { body: undefined, not: 'locked' }), line(maya, T, { body: { v: 1, t: 'Two' } })], clock), 'Tom Reyes, 14:00: One\nMaya Okafor, 14:00: Two');
});
test('the newest of yours says how far it’s got, and never “sent” before it is', () => {
  const at = (o: Partial<Line>, group = false, read: Them[] = []) => standsSaid(line(maya, T, o), group, { read: read.map((who) => ({ who, at: T + 5 * MIN })) }, clock);
  assert.deepEqual([at({ going: { state: 'sending' } }), at({ going: { state: 'waiting' } }), at({ going: { state: 'stopped', why: 'no' } }), at({ got: 'sent' }), at({ got: 'delivered' }), at({ got: 'read' }, false, [tom]), at({ got: 'read' })], ['Sending', 'Waiting to send', '', 'Sent', 'Delivered', 'Read 14:05', 'Read']);
  assert.deepEqual([at({ got: 'sent', readBy: 0 }, true), at({ got: 'delivered', readBy: 1 }, true, [tom]), at({ got: 'delivered', readBy: 2 }, true, [tom, ada]), at({ got: 'read', readBy: 4 }, true, [tom, ada, sam, tom]), at({ got: 'delivered', readBy: 2 }, true)], ['Sent', 'Read by Tom', 'Read by Tom and Ada', 'Read by Tom and 3 others', 'Read by 2']);
  // (a change to one that's gone doesn't make it unsaid)
  assert.equal(at({ got: 'delivered', going: { state: 'waiting' } }), 'Delivered'); assert.equal(atSaid(T - 864e5, clock), 'yesterday at 14:00'); assert.equal(atSaid(Date.parse('2026-12-01T09:30:00Z'), clock), '1 December at 09:30');
});
test('the top says who’s typing, who’s here, or who’s in it', () => {
  const c = (o: Partial<Chat>) => ({ id: 'cht_1', kind: 'friend', name: 'Tom Reyes', people: [{ ...tom, online: true }], ...o }) as Chat;
  const top = (o: Partial<Chat>, typing: string[] = [], who?: WhoIsHere) => headSaid(c(o), typing, clock, who).said, group: Partial<Chat> = { kind: 'group', people: [tom, ada] };
  assert.deepEqual([top({}), top({}, ['Tom']), top({}, ['Tom', 'Ada']), top({ over: 'ended' }), top(group), top({ ...group, over: 'left' })], ['Here now', 'Tom is typing', 'Tom and Ada are typing', '', 'You, Tom and Ada', 'Tom and Ada']);
  // (somebody nobody here added isn't one of them, and it's sealed for nobody knows whom until that's put right)
  const wrong: WhoIsHere = { state: 'wrong', unknown: [sam] }, all: Partial<Chat> = { kind: 'group', people: [tom, ada, sam] }; assert.equal(whoSaid(c(all), wrong), 'You, Tom and Ada'); assert.deepEqual(headSaid(c(all), [], clock, wrong), { sealed: false, said: 'Check who’s here' }); assert.deepEqual(headSaid(c({ ...all, over: 'left' }), [], clock, wrong), { sealed: true, said: 'Tom and Ada' }); assert.equal(headSaid(c(all), [], clock, { state: 'right', unknown: [] }).sealed, true);
});
test('a bare link shows its site first, one of ours is known, and one that pretends isn’t a link at all', () => {
  const at = (t: string) => bareLink(t, 'https://in.example'); assert.deepEqual(at(' https://www.routes.example/box-hill?day=2 '), { href: 'https://www.routes.example/box-hill?day=2', site: 'routes.example', rest: '/box-hill?day=2' }); assert.deepEqual(at('https://routes.example')?.rest, '');
  for (const t of ['see https://routes.example', 'javascript:alert(1)', 'https://bank.example@evil.example/', 'https://']) assert.equal(at(t), null, t);
  assert.equal(itemIn(at('https://in.example/item/itm_ab-1?x=1')!.path), 'itm_ab-1'); assert.equal(itemIn(at('https://in.example/settings')!.path), null); assert.equal(itemIn(undefined), null); assert.equal(itemIn('/people/itm_ada'), 'itm_ada');
  // (two strokes after our own address would be another site's, once it's a link)
  assert.equal(at('https://in.example//bank.example/sign-in')!.path, undefined); assert.equal(at(`https://routes.example/${'a'.repeat(200)}`)!.rest.length, 80);
});
test('a name after an @ is found, stays with its words as they change, and goes when it’s written in', () => {
  assert.deepEqual(naming('Ask @to', 7), { from: 4, q: 'to' }); assert.deepEqual(naming('@', 1), { from: 0, q: '' }); assert.equal(naming('tom@reyes', 9), null); assert.equal(naming('Ask @tom re now', 15), null); assert.deepEqual(naming('@Tom Re', 7), { from: 0, q: 'tom re' });
  assert.deepEqual(couldBe([tom, ada, sam], 're'), [tom]); assert.deepEqual(couldBe([tom, ada, sam], ''), [tom, ada, sam]); assert.deepEqual(couldBe([tom, ada], 'tom r'), [tom]); assert.deepEqual(couldBe([tom, ada], 'zz'), []);
  const was = 'Ask @Tom about it', at = [{ who: tom.account, from: 4, to: 8 }]; assert.deepEqual(moved(at, was, `So: ${was}`), [{ who: tom.account, from: 8, to: 12 }]); assert.deepEqual(moved(at, was, `${was}!`), at); assert.deepEqual(moved(at, was, 'Ask @Tim about it'), []); assert.deepEqual(moved(at, was, ''), []);
  assert.deepEqual(parted(was, at), [{ t: 'Ask ' }, { t: '@Tom', who: tom.account }, { t: ' about it' }]); assert.deepEqual(parted('Hi', [{ who: 'x', from: 1, to: 9 }]), [{ t: 'Hi' }]); assert.deepEqual(parted(''), []);
});
test('where the new ones begin is counted from the newest of theirs', () => {
  const [a, b, c, d, e] = [line(tom, T), line(tom, T, { happened: { is: 'left', who: [ada] }, body: undefined }), line(maya, T), line(tom, T, { not: 'back', body: undefined }), line(tom, T)], all = [a, b, c, d, e]; assert.deepEqual([newOf(all, 1), newOf(all, 2), newOf(all, 0), newOf(all, 3), newOf([], 1)], [e.id, a.id, undefined, undefined, undefined]);
});
test('whoever writes to somebody who hasn’t come yet is told how long it’s kept for them, and is promised no more', () => {
  assert.equal(notYetSaid('Tom Reed'), 'Tom hasn’t opened the new InFlite yet. What you send will be there if they come within 30 days.');
});
