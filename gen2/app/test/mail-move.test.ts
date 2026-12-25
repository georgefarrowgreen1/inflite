// What the page about moving someone's mail says, at every point it can be at.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { asideSaid, crossingShort, finished, numbersOf, oldSaid, sinceSaid, stageOf, stepsOf, troubleOf, underWay, unread, wordsOf, type Crossing, type Move } from '../src/parts/crossing.ts';

const Z = 'Europe/London', NOW = Date.parse('2027-03-12T12:00:00Z');
const c = (o: Partial<Crossing> = {}): Crossing => ({ state: 'none', counts: [], same: false, stuck: [], waiting: 0, switched: null, direct: null, old: null, loud: 0, told: false, left: [], problem: null, ...o });
const m = (state: Move['state'], note?: string): Move => ({ id: 'mail', state, canGoBack: true, left: [], parts: [{ id: 'mail', name: 'Mail', state, late: 0, held: 0, ...(note ? { note } : {}) }] });
const on = (o: Partial<Crossing> = {}) => c({ state: 'on', same: true, switched: '2027-03-03T10:00:00Z', ...o }), gone = (o: Partial<Crossing> = {}) => on({ state: 'back', same: false, ...o });

test('where it is: what mail says, and what’s been asked for and not begun', () => {
  assert.equal(stageOf(c()), 'offered'); assert.equal(stageOf(c(), m('offered')), 'offered'); assert.equal(stageOf(c(), m('moving')), 'copying', 'pressed, and not yet begun'); assert.equal(stageOf(c({ state: 'copying' })), 'copying'); assert.equal(stageOf(c({ state: 'copying' }), m('stuck')), 'stopped');
  const copied = c({ state: 'copied', same: true }); assert.equal(stageOf(copied, m('waiting')), 'ready'); assert.equal(stageOf(copied, m('moving'), 'switch'), 'switching'); assert.equal(stageOf(copied, m('moving')), 'looking', 'another device may have pressed either'); assert.equal(stageOf(c({ state: 'copied' }), m('stuck')), 'differs');
  assert.equal(stageOf(c({ state: 'switching' })), 'switching'); assert.equal(stageOf(on()), 'here'); assert.equal(stageOf(on(), m('returning')), 'returning', 'going back shows from the moment it’s pressed'); assert.equal(stageOf(c({ state: 'going back' })), 'returning'); assert.equal(stageOf(gone(), m('returning')), 'returned', 'mail knows first'); assert.equal(stageOf(gone(), m('moving')), 'copying'); assert.equal(stageOf(c({ state: 'back' }), m('offered')), 'offered', 'only a copy was let go of: it never left there');
});
test('after the switch, the first thing that’s wanted of them is said first, and it isn’t finished until nothing is', () => {
  const said = (x: Crossing) => wordsOf('here', x, Z, NOW).title, direct = '2027-03-09T14:32:00Z';
  assert.equal(said(on({ loud: 1 })), 'New mail still arrives at the older InFlite'); assert.match(wordsOf('here', on(), Z, NOW).says[0]!, /Nothing has come either way since the switch\.$/); assert.doesNotMatch(wordsOf('here', on({ old: direct }), Z, NOW).says[0]!, /either way/);
  assert.equal(said(on({ direct, loud: 1 })), 'The older InFlite still notifies 1 device'); assert.equal(said(on({ direct, loud: 2, told: true })), 'The older InFlite still notifies 2 devices'); assert.equal(said(on({ direct })), 'Your calendar is still catching up'); assert.equal(said(on({ direct, told: true })), 'Moved on 3 March');
  assert.deepEqual([on({ told: true }), on({ direct }), on({ direct, told: true, loud: 1 }), on({ direct, told: true })].map(finished), [false, false, false, true]);
});
test('since when, and how long ago the last came by the old way', () => {
  assert.equal(sinceSaid('2027-03-09T14:32:00Z', Z, NOW), '14:32 on Tuesday'); assert.equal(sinceSaid('2027-03-12T09:05:00Z', Z, NOW), '09:05 today'); assert.equal(sinceSaid('2027-03-11T09:05:00Z', Z, NOW), '09:05 yesterday'); assert.equal(sinceSaid('2027-03-03T09:05:00Z', Z, NOW), '3 March');
  assert.equal(oldSaid({ old: '2027-03-03T09:05:00Z' }, Z, NOW), 'Nothing has come by the old way for 9 days.'); assert.equal(oldSaid({ old: '2027-03-11T23:50:00Z' }, Z, NOW), 'Nothing has come by the old way for 1 day.'); assert.equal(oldSaid({ old: '2027-03-12T09:05:00Z' }, Z, NOW), 'One came by the old way at 09:05, and InFlite fetched it.'); assert.equal(oldSaid({ old: null }, Z, NOW), 'Nothing has come by the old way since the switch.');
});
test('going back says how many it has read in, one or many, and nothing it doesn’t know', () => {
  const back = (state: Crossing['state'], there: number, here: number) => gone({ state, counts: [{ what: 'Messages taken back', there, here }] }), says = (x: Crossing) => wordsOf(stageOf(x), x, Z, NOW).says[0];
  assert.equal(says(back('going back', 3, 7)), 'Taking what’s new back to the older InFlite: 3 of 7.'); assert.equal(says(c({ state: 'going back' })), 'Taking what’s new back to the older InFlite.'); assert.equal(says(back('back', 6, 7)), 'It has 6 of the 7 that came or went since.'); assert.equal(says(back('back', 7, 7)), 'It has all 7 that came or went since.'); assert.equal(says(back('back', 1, 1)), 'It has the one that came or went since.'); assert.equal(says(back('back', 0, 1)), 'It hasn’t read in what came since yet.'); assert.equal(says(gone()), undefined);
});
test('the steps: what’s done, what’s happening, and what needs them', () => {
  const states = (x: Crossing, y?: Move) => stepsOf(stageOf(x, y), x, y).map((i) => i.state ?? '-').join(' ');
  assert.equal(states(c()), '- - - - - -'); assert.equal(states(c({ state: 'copying' })), 'now - - - - -'); assert.equal(states(c({ state: 'copying' }), m('stuck')), 'stuck - - - - -'); assert.equal(states(c({ state: 'copied', same: true }), m('waiting')), 'done done - - - -', 'the button says it, and nothing’s wrong'); assert.equal(states(c({ state: 'copied' }), m('stuck')), 'done stuck - - - -'); assert.equal(states(c({ state: 'copied' }), m('moving')), 'done now - - - -'); assert.equal(states(c({ state: 'switching' })), 'done done now - - -');
  assert.equal(states(on({ loud: 1 })), 'done done done stuck stuck now'); assert.equal(states(on({ direct: '2027-03-09T14:32:00Z', told: true, loud: 1 })), 'done done done done stuck done'); assert.equal(states(on({ direct: '2027-03-09T14:32:00Z', told: true })), '', 'nothing’s left to list'); assert.equal(states(gone()), '');
});
test('the numbers that differ are apart, and what’s stuck isn’t said twice', () => {
  const x = c({ state: 'copied', counts: [{ what: 'Conversations', there: 1204, here: 1204 }, { what: 'Files', there: 310, here: 308 }], stuck: [{ what: 'plan.pdf', why: 'It couldn’t be read there.' }] });
  assert.deepEqual(numbersOf(x), { differ: [['Files', '310 there, 308 here']], alike: [['Conversations', '1,204 there, 1,204 here']] }); assert.equal(troubleOf(x, m('stuck', 'plan.pdf: It couldn’t be read there.')), null); assert.equal(troubleOf(x, m('waiting', 'Sign in to the older InFlite once to carry on.')), 'Sign in to the older InFlite once to carry on.'); assert.equal(troubleOf(c({ problem: 'One message is still being sent by the older InFlite. Try again in a minute.' })), 'One message is still being sent by the older InFlite. Try again in a minute.');
});
test('a few that couldn’t be brought are said with everything that could, and again once it has moved', () => {
  const one = [{ what: 'plan.pdf', why: 'It couldn’t be copied.' }], x = c({ state: 'copied', same: true, stuck: one }), said = wordsOf(stageOf(x, m('waiting')), x, Z, NOW); assert.equal(said.title, 'Everything matches but 1 message'); assert.match(said.says.join(' '), /^It couldn’t be brought here, so it stays in the older InFlite\. InFlite goes on trying\. Switch/);
  assert.match(wordsOf('ready', { ...x, stuck: [...one, ...one] }, Z, NOW).says[0]!, /^They couldn’t/); assert.equal(wordsOf('ready', c({ state: 'copied', same: true }), Z, NOW).title, 'Everything matches'); assert.match(asideSaid(on({ stuck: one }))!, /goes on trying/); assert.deepEqual([asideSaid(on()), asideSaid(x)], [null, null]);
});
test('one that won’t match says when it’s being tried again by itself, and one that never does has only the button', () => {
  const says = (waiting: number) => wordsOf('differs', c({ state: 'copied', waiting }), Z, NOW).says.join(' '); assert.match(says(2), /InFlite is trying again by itself\.$/); assert.doesNotMatch(says(0), /by itself/);
});
test('what the older one hasn’t read in is named with why, apart from what going back couldn’t carry', () => {
  const x = gone({ stuck: [{ what: 'Ada Lind: Dinner on Friday', why: 'being read' }, { what: 'Tom Reyes: The wheel', why: 'not read' }], left: ['Notifications: turn them on again in the older InFlite, on each device you want told.'] }); assert.deepEqual(unread(x), [{ what: 'Ada Lind: Dinner on Friday', why: 'It’s still being read there.' }, { what: 'Tom Reyes: The wheel', why: 'It wasn’t read in there.' }]);
});
test('sizes that match are read as sizes, and those that don’t to the byte', () => {
  const size = (here: number) => numbersOf(c({ counts: [{ what: 'Size of the files, in bytes', there: 12_400_300, here }] })); assert.deepEqual(size(12_400_300).alike, [['Size of the files', '12 MB there, 12 MB here']]); assert.deepEqual(size(12_400_299).differ, [['Size of the files, in bytes', '12,400,300 there, 12,400,299 here']]);
});
test('once it has moved, only what mail itself says is wrong: the machine’s note of it may be from before', () => {
  const said = 'One message is still going. Try again in a minute.'; assert.equal(troubleOf(on({ problem: said }), m('moved', said)), said); assert.equal(troubleOf(on(), m('moved', said)), null);
});
test('the row in Settings, and when it’s worth looking again', () => {
  const short = (x: Crossing, y?: Move) => crossingShort(x, y, Z, NOW); assert.equal(short(c(), m('offered')), 'Ready to move'); assert.equal(short(c({ state: 'copied', same: true })), 'Ready to switch'); assert.equal(short(c({ state: 'copied' })), 'Needs a look'); assert.equal(short(on()), 'New mail still arrives at the older InFlite'); assert.equal(short(on({ direct: '2027-03-09T14:32:00Z', told: true })), 'Moved on 3 March'); assert.equal(short(gone()), 'Kept in the older InFlite');
  const soon = (x: Crossing, y?: Move) => underWay(stageOf(x, y), x, y); assert.deepEqual([c(), c({ state: 'copying' }), c({ state: 'copied', same: true }), c({ state: 'copied' }), on(), on({ told: true }), c({ state: 'going back' })].map((x) => soon(x)), [false, true, false, false, true, false, true]); assert.equal(soon(c({ state: 'copied' }), m('moving')), true, 'tried again by itself');
  const told = on({ told: true, loud: 1 }); assert.equal(underWay('here', told, m('moved'), 'spare'), true, 'they’ve just said that device has gone'); assert.equal(underWay('here', on({ told: true }), m('moved'), 'spare'), false);
});
