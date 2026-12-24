// Moving here from the older InFlite, in words: how each area stands, part by part, what's asked, and which one thing comes first;
// and calendars by their links, of which there can be several.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { MoveId } from '@inflite/contract';
import * as w from '../src/parts/moved.ts'; import * as g from '../src/parts/getting-in.ts';

const L = 'Europe/London', now = Date.parse('2027-01-12T10:00:00Z'), AT = '2027-01-03T09:00:00.000Z', NAMES = { 'gen1-people': 'People', 'gen1-calendar': 'Calendar', 'gen1-notes': 'Notes', 'gen1-reminders': 'Reminders' } as const;
type Bit = Partial<w.Part>; const part = (id: string, name: string, x: Bit = {}): w.Part => ({ id, name, state: 'offered', late: 0, held: 0, ...x });
const move = (id: MoveId, state: w.Move['state'], parts: w.Part[], x: Partial<w.Move> = {}): w.Move => ({ id, state, canGoBack: state !== 'offered', parts, left: [], ...state === 'moved' ? { at: AT } : {}, ...x });
/** The four of a diary, in order. */
const diary = (state: w.Move['state'], ...of: Bit[]) => move('diary', state, Object.entries(NAMES).map(([id, name], i) => part(id, name, { state, ...of[i] })));
const files = (state: w.Move['state'], ...of: Bit[]) => move('files', state, ['Files', 'Folders', 'Earlier versions'].map((name, i) => part(name.toLowerCase().split(' ').at(-1)!, name, { state, ...of[i] })));
const steps = (m: w.Move) => w.stepsOf(m).map((s) => [s.title, s.detail ?? '', s.state]);
const done = (n: number, x: Bit = {}): Bit => ({ state: 'moved', there: n, here: n, at: AT, ...x });

test('Settings says how it all stands, and there’s no row for someone with nothing there', () => {
  const said = (...all: w.Move[]) => w.movedSaid(all, now, L); assert.equal(said(), null);
  assert.equal(said(diary('offered')), 'Ready to move'); assert.equal(said(diary('moving')), 'Moving'); assert.equal(said(diary('waiting')), 'Moving', 'it’s waiting by itself, and nothing’s theirs to do'); assert.equal(said(diary('returning')), 'Going back'); assert.equal(said(diary('stuck')), 'Needs a look'); assert.equal(said(diary('moved')), 'Moved on 3 January');
  assert.equal(said(diary('moved'), files('offered')), 'Ready to move'); assert.equal(said(diary('moved'), files('moved')), 'Moved on 3 January'); assert.equal(said(move('files', 'moved', [], { at: '2026-05-09T09:00:00Z' }), diary('moved')), 'Moved on 3 January', 'the last of them');
  assert.equal(said(files('moving'), diary('moved', {}, done(4, { needs: 'calendars' }))), 'Needs a look', 'what needs them comes first, moved or not'); for (const needs of ['answer', 'notify', 'resume'] as const) assert.equal(said(diary('waiting', {}, { needs })), 'Needs a look', needs);
  assert.equal(said(move('photo', 'moved', [], { at: undefined })), 'Moved');
});
test('what needs them is first when the page opens, and nothing changes places after that', () => {
  const all = [diary('moved'), files('offered'), move('weather', 'stuck', [])]; assert.deepEqual(w.inOrder(all), ['weather', 'diary', 'files']);
  assert.deepEqual(w.inOrder([diary('moved'), files('stuck'), move('weather', 'moving', [])], ['weather', 'diary', 'files']), ['weather', 'diary', 'files']); assert.deepEqual(w.inOrder([diary('moved'), move('photo', 'offered', [])], ['weather', 'diary']), ['diary', 'photo'], 'one that’s gone goes, and a new one is last');
});
test('one thing on the page is the thing to do', () => {
  const main = (...all: w.Move[]) => w.mainOf(all); assert.equal(main(diary('moving'), files('offered'), move('photo', 'offered', [])), 'files'); assert.equal(main(diary('moved')), undefined); assert.equal(main(diary('moved', { held: 2, needs: 'answer' }), files('offered')), 'diary'); assert.equal(main(files('stuck'), diary('offered')), 'files', 'the first on the page, whatever order live gives them in'); assert.equal(w.mainOf([files('offered'), diary('stuck')], true), undefined, 'something above them has it');
  assert.deepEqual([diary('offered'), diary('moving'), diary('waiting'), diary('waiting', {}, {}, {}, { needs: 'notify' }), diary('stuck'), diary('stuck', { state: 'stuck', needs: 'answer', held: 3 }, { state: 'moved' }, { state: 'moved' }, { state: 'moved' }), diary('moved'), diary('returning')].map(w.actOf), ['go', null, null, 'notify', 'again', 'answer', null, null]);
});

test('the diary, before it’s begun: what will happen, and that a part they’d disconnected won’t be brought', () => {
  const m = diary('offered', {}, { note: 'Disconnected, so nothing will be brought.' }, { note: 'Paused. Carry on with Notes first.', needs: 'resume' }), x = w.wordsOf('diary');
  assert.equal(w.titleOf(m), 'Move your diary here'); assert.deepEqual(x.says, ['Your calendar, notes, people and reminders show here, but they’re still kept in the older InFlite. Moving them makes this their home.']); assert.deepEqual(x.happens, ['Everything is counted on both sides first', 'Nothing in the older InFlite is deleted', 'You can go back']); assert.equal(x.go, 'Move my diary');
  assert.deepEqual(w.firstOf(m), [{ id: 'gen1-calendar', title: 'Calendar', detail: 'Disconnected, so nothing will be brought.', act: 'Connect it first', href: '/settings/connections/gen1-calendar' }, { id: 'gen1-notes', title: 'Notes', detail: 'Paused. Carry on with Notes first.', act: 'Open its connection', href: '/settings/connections/gen1-notes' }]); assert.deepEqual(w.firstOf(diary('offered')), []);
  assert.deepEqual(w.staysOf(m), []); assert.deepEqual(w.staysOf({ ...m, left: ['One link'] }), ['One link']); assert.deepEqual(w.staysOf(files('offered')), ['What’s in its Trash. Put anything you want back there first.']);
});
test('while it moves: how far each part has got, and only what’s being read is now', () => {
  const m = diary('moving', done(13), { here: 0 }); assert.equal(w.titleOf(m), 'Moving your diary here'); assert.deepEqual(w.leadOf(m), ['You can close this. It carries on by itself.']);
  assert.deepEqual(steps(m), [['People', '13 of 13', 'done'], ['Calendar', 'Reading', 'now'], ['Notes', '', 'waiting'], ['Reminders', '', 'waiting']]);
  assert.deepEqual(steps(diary('moving', done(13), { here: 1200 }, { there: 214, here: 41 })), [['People', '13 of 13', 'done'], ['Calendar', '1,200 so far', 'now'], ['Notes', '41 of 214', 'now'], ['Reminders', '', 'waiting']]);
  assert.deepEqual(steps(files('moving', { there: 3, here: 2 }, done(1))), [['Files', '2 of 3', 'now'], ['Folders', '1 of 1', 'done'], ['Earlier versions', '', 'waiting']]);
  // (they kept what had gone there: there’s more of it here than there, and that’s not so many “of” none)
  assert.deepEqual(steps(diary('moving', done(2, { there: 0 }), done(5, { there: 3 }), done(0), { here: 1 })), [['People', '2 here', 'done'], ['Calendar', '5 here', 'done'], ['Notes', 'None there', 'done'], ['Reminders', '1 so far', 'now']]);
  assert.deepEqual(steps(diary('moving', { state: 'moved', note: 'You disconnected this, so nothing was brought.' })).at(0), ['People', 'You disconnected this, so nothing was brought.', 'done']);
});
test('while it waits: why, said once however many wait for it, and what’s theirs to do opens where it’s done', () => {
  const down = 'The older InFlite isn’t answering. This carries on when it does.', all = diary('waiting', done(13), { note: down }, { note: down }, { note: down }); assert.deepEqual(w.leadOf(all), [down], 'it says that it carries on already'); assert.deepEqual(steps(all).slice(1), [['Calendar', '', 'waiting'], ['Notes', '', 'waiting'], ['Reminders', '', 'waiting']]);
  const one = 'One change made here hasn’t reached the older InFlite yet. This carries on when it has.'; assert.deepEqual(steps(diary('waiting', done(13), done(4), { note: one }))[2], ['Notes', one, 'waiting']); assert.deepEqual(w.leadOf(diary('waiting', done(13), done(4), { note: one })), [], 'its own words say whether it carries on by itself: one that waits to be signed in to doesn’t');
  const paused = diary('waiting', done(13), { note: 'Paused. Carry on with Calendar first.', needs: 'resume' }, done(2), done(3)), s = w.stepsOf(paused)[1]!; assert.deepEqual([s.detail, s.state, s.href], ['Paused. Carry on with Calendar first.', 'stuck', '/settings/connections/gen1-calendar']); assert.deepEqual(w.leadOf(paused), []); assert.equal(w.titleOf(paused), 'Moving your diary needs a look');
});
test('stuck: which part, why, and that the rest is safe', () => {
  const why = '2 notes in the older InFlite couldn’t be read, so notes stay there for now.', m = diary('stuck', done(13), done(40), { state: 'stuck', note: why }, done(9)); assert.deepEqual(steps(m)[2], ['Notes', why, 'stuck']); assert.equal(w.titleOf(m), 'Moving your diary needs a look'); assert.deepEqual(w.leadOf(m), []); assert.equal(w.safeSaid(m), 'What’s already moved stays moved.'); assert.equal(w.safeSaid(diary('stuck')), 'Everything’s still in the older InFlite.');
  assert.ok(w.wordsOf('files').without); assert.ok(!w.wordsOf('diary').without);
  // (what core copies stops all at once, and only its first part is told why: ../../services/live/src/carry.ts)
  assert.deepEqual(steps(files('stuck', { there: 3, here: 2, note: 'One couldn’t be brought.' }, { there: 1, here: 1 }, { there: 0, here: 0 })), [['Files', 'One couldn’t be brought.', 'stuck'], ['Folders', '1 of 1', 'waiting'], ['Earlier versions', 'None there', 'waiting']], 'one thing needs them, not three'); assert.deepEqual(steps(files('stuck')).map((s) => s[2]), ['stuck', 'stuck', 'stuck'], 'with no word from any, all of them do');
});
test('a calendar to connect again doesn’t hold up what’s still moving, nor say that it does', () => {
  const m = diary('moving', done(13), done(4, { needs: 'calendars', note: 'Connect “A” again by its own address. Until then it still arrives through the older InFlite.' }), {}, {}); assert.equal(w.titleOf(m), 'Moving your diary here'); assert.deepEqual(w.leadOf(m), ['You can close this. It carries on by itself.']); assert.deepEqual(w.calendarsOf(m)!.all, [{ name: 'A' }]); assert.equal(w.movedSaid([m], now, L), 'Needs a look');
});
test('a part that didn’t come is said to be there still, beside those that did', () => { assert.deepEqual(w.standsOf(diary('moved', done(13), done(4), { state: 'offered' }, done(2)), now, L).rows.map((r) => `${r.title}: ${r.detail}`)[2], 'Notes: Still kept in the older InFlite.'); });
test('a photo isn’t moved, so it isn’t said to be when it needs a look', () => { assert.equal(w.titleOf(move('photo', 'stuck', [part('photo', 'Your photo', { state: 'stuck', note: 'x' })])), 'Your photo needs a look'); });
test('some that have gone from there: the question is asked in full, once, with an answer that fits how many', () => {
  const note = 'The older InFlite says 12 people have gone. They’ve been kept here.', m = diary('moved', done(13, { held: 12, needs: 'answer', note }), done(4), done(2), done(3)); assert.deepEqual(w.asksOf(m).map((a) => [a.id, a.note, a.keep, a.remove]), [['gen1-people', note, 'Keep them', 'Remove them here too']]); assert.equal(w.standsOf(m, now, L).rows[0]!.detail, '13 there, 13 here.', 'and the row doesn’t ask it again');
  const one = w.asksOf(diary('stuck', {}, {}, { held: 1, needs: 'answer', note: 'x' }))[0]!; assert.deepEqual([one.keep, one.remove], ['Keep it', 'Remove it here too']); const who = w.asksOf(diary('stuck', { held: 1, needs: 'answer', note: 'x' }))[0]!; assert.equal(who.keep, 'Keep them', 'a person is never “it”');
  assert.deepEqual([m, diary('stuck', {}, {}, { held: 1, needs: 'answer' })].map((x) => w.asksOf(x)[0]!.lost), ['If you remove them, they’re in the Bin for 30 days.', 'If you remove it, you can undo that in Changes.'], 'only what’s here already goes in the Bin');
  assert.deepEqual(steps(diary('stuck', { held: 12, needs: 'answer', note }))[0], ['People', '', 'stuck'], 'nor does its step'); assert.match(w.asksOf(diary('stuck', { held: 2, needs: 'answer' }))[0]!.note, /^Some people have gone from the older InFlite\./);
});
test('once it’s here: both sides counted, the day it moved said once, and what came late', () => {
  const m = diary('moved', done(13), done(1204), done(214, { late: 4 }), done(1, { late: 1 })), s = w.standsOf(m, now, L); assert.equal(w.titleOf(m), 'Your diary lives here now'); assert.equal(s.when, 'Moved 3 January.'); assert.deepEqual(s.rows.map((r) => `${r.title}. ${r.detail}`), ['People. 13 there, 13 here.', 'Calendar. 1,204 there, 1,204 here.', 'Notes. 214 there, 214 here. 4 changes came late, and are here too.', 'Reminders. 1 there, 1 here. 1 change came late, and is here too.']);
  const two = w.standsOf(diary('moved', done(13), done(4, { at: '2027-01-05T09:00:00Z' }), { state: 'moved', at: AT, note: 'You disconnected this, so nothing was brought.' }, done(2)), now, L); assert.equal(two.when, undefined); assert.deepEqual(two.rows.map((r) => r.detail), ['13 there, 13 here. Moved 3 January.', '4 there, 4 here. Moved 5 January.', 'You disconnected this, so nothing was brought.', '2 there, 2 here. Moved 3 January.']);
  assert.deepEqual(w.wordsOf('diary').kept, ['The older InFlite keeps its copy as it was that day. Changes you make here don’t go back to it.']); assert.equal(w.standsOf(files('moved', done(3), done(1), done(2)), now, L).rows[0]!.detail, '3 there, 3 here. Every one was checked.'); assert.equal(w.standsOf(files('moved', done(0), done(0), done(0)), now, L).rows[0]!.detail, 'There weren’t any.');
  const photo = w.standsOf(move('photo', 'moved', [part('photo', 'Your photo', done(1))]), now, L); assert.deepEqual([photo.when, photo.rows], ['Since 3 January.', []], 'one photo isn’t counted');
  // (and when it isn’t in both, nothing says that it is)
  const left = ['Your photo there didn’t arrive whole. It’s tried again by itself.'], one = move('photo', 'moved', [part('photo', 'Your photo', done(1))]), apart = { ...one, left }; assert.deepEqual([w.titleOf(one), w.titleOf(apart), w.standsOf(apart, now, L).when, w.staysOf(apart)], ['You have one photo in both', 'Your photo isn’t the same in both', undefined, left]); assert.equal(w.titleOf({ ...files('moved', done(1)), left: ['1 you’ve removed here is left out.'] }), 'Your files live here now');
});
test('calendars to connect again are named, and what else was said about them is still said', () => {
  const of = (note: string | undefined) => w.calendarsOf(diary('moved', {}, done(4, { needs: 'calendars', note })));
  assert.deepEqual(of('Connect “School terms” again by its own address. Until then it still arrives through the older InFlite.'), { all: [{ name: 'School terms' }], until: 'Until then it still arrives through the older InFlite.', rest: '' });
  assert.deepEqual(of('“Club fixtures” couldn’t be read directly. It still arrives through the older InFlite. Connect “A”, “B and C” and “D” again by their own address. Until then they still arrive through the older InFlite. One thing you’d added to “Tides” couldn’t be matched.'), { all: [{ name: 'Club fixtures', again: true }, { name: 'A' }, { name: 'B and C' }, { name: 'D' }], until: 'Until then they still arrive through the older InFlite.', rest: 'One thing you’d added to “Tides” couldn’t be matched.' });
  assert.deepEqual(of(`“${"x".repeat(20)}`), { all: [{ name: '' }], until: 'Until then it still arrives through the older InFlite.', rest: `“${'x'.repeat(20)}` }, 'one that was cut short still has somewhere to go'); assert.deepEqual(of('Connect “A” and “B” again by their own address.')?.all, [{ name: 'A' }, { name: 'B' }], 'and so has one that was cut at the end of a sentence'); assert.equal(w.calendarsOf(diary('moved', {}, done(4))), null);
  assert.equal(w.standsOf(diary('moved', done(1), done(4, { needs: 'calendars', note: 'Connect “A” again by its own address. Until then it still arrives through the older InFlite. “Tides” is here up to 26 January 2028.' }), done(1), done(1)), now, L).rows[1]!.detail, '4 there, 4 here. “Tides” is here up to 26 January 2028.');
});
test('on the way back: what has gone back, what’s going, and what went wrong', () => {
  const m = diary('returning', { state: 'offered' }, {}, { note: 'Something went wrong on the way back. InFlite will keep trying.' }); assert.equal(w.titleOf(m), 'Taking your diary back'); assert.deepEqual(steps(m), [['People', 'Kept in the older InFlite', 'done'], ['Calendar', 'Going back', 'now'], ['Notes', 'Something went wrong on the way back. InFlite will keep trying.', 'waiting'], ['Reminders', '', 'waiting']]);
  assert.deepEqual(w.wordsOf('diary').back, ['Your diary will be kept in the older InFlite again. What you’ve changed here since is sent there first.', 'A few things it can’t hold, like events that repeat, stay only here. Changes will say if any did.']);
});
test('every area has all its words, one that’s new has some that make sense, and none of them breaks the house rules', () => {
  for (const id of MoveId.options) {
    const x = w.wordsOf(id), all = [x.title, ...x.says, ...x.happens, ...x.stays ?? [], x.go, x.here, ...x.kept, ...x.back, ...(['offered', 'moving', 'waiting', 'stuck', 'moved', 'returning'] as const).map((s) => w.titleOf(move(id, s, [])))];
    assert.ok(x.says.length && x.happens.length && x.back.length, id); for (const s of all) { assert.ok(s.length > 3, `${id}: ${s}`); assert.doesNotMatch(s, /['"]|\.\.\.|successfully|undefined|gen1|migrat/i, `${id}: ${s}`); } for (const s of [x.title, x.go, x.here, ...x.happens]) assert.doesNotMatch(s, /\.$/, s); for (const s of [...x.says, ...x.kept, ...x.back]) assert.match(s, /\.$/, s);
  }
  assert.equal(new Set(MoveId.options.map((id) => w.wordsOf(id).title)).size, MoveId.options.length); assert.equal(w.wordsOf('files').title, 'Move your files here'); assert.equal(w.wordsOf('photo').title, 'Keep one photo in both'); assert.equal(w.wordsOf('files').go, 'Move my files'); assert.ok(w.wordsOf('files').says.includes('If there’s more of it than you have room for here, it all still comes. You can’t add more until you’ve cleared some.'), 'said before it’s begun, where it can’t be folded away');
});

/* ---- Fitness, copied first and used when they say so ---- */
const training = (state: w.Move['state'], ...of: Bit[]) => move('fitness', state, ['Activities', 'Files', 'Plan and numbers', 'Planned route', 'Outings'].map((name, i) => part(['activities', 'files', 'plan', 'route', 'outings'][i]!, name, { state, ...of[i] })));
test('someone’s training: what comes, what stays, and that nothing changes until they say so', () => {
  const m = training('offered'), x = w.wordsOf('fitness'); assert.equal(w.titleOf(m), 'Bring your training here'); assert.equal(x.go, 'Bring it here'); assert.equal(x.happens[0], 'Nothing changes until all of it is here and you say so'); assert.deepEqual(w.staysOf({ ...m, left: ['Two clubs stay in the older InFlite'] }).length, 4); assert.match(w.staysOf(m)[0]!, /^Garmin and Strava\. Connect each here once/);
  assert.deepEqual(steps(training('moving', { there: 1972, here: 812 })), [['Activities', '812 of 1,972', 'now'], ['Files', '', 'waiting'], ['Plan and numbers', '', 'waiting'], ['Planned route', '', 'waiting'], ['Outings', '', 'waiting']]);
});
test('once it’s all here and matches, it’s theirs to say when: nothing is wrong, and nothing is held up', () => {
  const m = training('waiting', { there: 1972, here: 1972, note: 'All 1,972 are here, and match.', needs: 'switch' }, { there: 1960, here: 1960 }, { there: 41, here: 41 }, { there: 0, here: 0 }); assert.equal(w.actOf(m), 'switch'); assert.equal(w.mainOf([diary('moved'), m]), 'fitness'); assert.equal(w.needsYou(m), false); assert.equal(w.movedSaid([m, diary('moved')], now, L), 'Ready to move'); assert.equal(w.movedSaid([m, diary('moving')], now, L), 'Moving'); assert.equal(w.titleOf(m), 'Your training is here, and ready'); assert.equal(w.wordsOf('fitness').use, 'Use Fitness here');
  assert.deepEqual(w.leadOf(m), ['All 1,972 are here, and match.', 'Until you use it here, the older InFlite goes on as it was.']); assert.deepEqual(steps(m), [['Activities', '1,972 of 1,972', 'done'], ['Files', '1,960 of 1,960', 'done'], ['Plan and numbers', '41 of 41', 'done'], ['Planned route', 'None there', 'done'], ['Outings', '', 'done']], 'what it says of them is said once, above them');
  for (const s of w.notNow(m)) assert.match(s, /\.$/); assert.match(w.notNow(m)[0]!, /copy of your training .* is deleted/);
});
test('what comes out differently here is told before it’s used, all of it, and never as something still there', () => {
  const left = ['Your form today comes out at 12 here and 15 in the older InFlite.', '2 files came across differently each time.', 'One club stays in the older InFlite: Hill Riders.'], ready = { needs: 'switch' as const, note: 'All 1,972 are here, and match.' };
  assert.deepEqual(w.restOf({ ...training('waiting', ready), left }), { label: 'Before you use it here', says: left, all: true }); assert.deepEqual(w.restOf({ ...training('moved', done(1972)), left }), { label: 'Worth knowing', says: left, all: false });
  assert.deepEqual(w.restOf({ ...training('stuck', { note: `${left[1]} Nothing has changed here yet.` }), left }).says, [left[0], left[2]], 'what a part says is said once'); assert.deepEqual(w.restOf({ ...training('returning'), left }).says, []); assert.deepEqual(w.restOf({ ...diary('moved'), left: ['One link'] }), { label: 'Still in the older InFlite', says: ['One link'], all: false });
});
test('some of it that won’t come is said, and the rest can come without it', () => {
  const why = '2 files came across differently each time. Nothing has changed here yet.', m = training('stuck', { there: 1972, here: 1972, note: why }, { there: 1960, here: 1958 }); assert.deepEqual(steps(m)[0], ['Activities', why, 'stuck']); assert.ok(w.wordsOf('fitness').without); assert.equal(w.safeSaid(m), 'Everything’s still in the older InFlite.'); assert.equal(w.actOf(m), 'again');
  assert.equal(w.standsOf(training('moved', done(1972), done(1960), done(41), done(1), done(0)), now, L).rows[0]!.detail, '1,972 there, 1,972 here. Every one was checked.'); assert.match(w.wordsOf('fitness').back.join(' '), /It stays in your diary, and you can download it\./);
  const loud = training('moved', done(1972, { needs: 'notify', note: 'Nothing here can tell you yet.' })); assert.equal(w.actOf(loud), 'notify'); assert.doesNotMatch(w.standsOf(loud, now, L).rows[0]!.detail, /tell you/, 'that’s said once, over the button for it');
});

/* ---- calendars by their links ---- */
const link = (x: object = {}) => ({ id: 'calendar-link~0123abcd', name: 'School terms', account: 'School terms', kind: 'calendar', gives: 'Any calendar with a link, to read', reads: ['event'], writes: [], signIn: 'fields', state: 'on', read: 4, changed: 0, many: true, lastSync: new Date(now - 4 * 60e3).toISOString(), ...x }) as unknown as g.Connection;
test('each calendar by its link goes by its own name, and says what it is', () => {
  const rows = (...all: g.Connection[]) => g.saidOnce(all, now, L).rows.map((r) => r.detail); assert.deepEqual(rows(link(), link({ id: 'calendar-link~89abcdef', name: 'Club fixtures', account: 'Club fixtures' })), ['Calendar by link', 'Calendar by link']); assert.deepEqual(rows(link()), ['Calendar by link, read 4 min ago']);
  assert.deepEqual(rows(link({ state: 'paused' })), ['Calendar by link, paused']); assert.deepEqual(rows(link({ lastSync: undefined })), ['Calendar by link, reading for the first time']); assert.deepEqual(rows(link({ state: 'signed-out' })), ['Needs you to sign in again']); assert.deepEqual(rows(link({ state: 'failing', note: 'Its address has stopped working.' })), ['Its address has stopped working.'], 'what’s wrong is said by itself');
  assert.deepEqual(rows(link({ id: 'calendar-link', name: 'Calendar link', account: undefined, state: 'off' })), ['Any calendar with a link, to read'], 'the way to add one says what it’s for');
});
test('its own page says what it is too', () => { assert.equal(g.byLink(link()), 'Calendar by link'); assert.equal(g.byLink(link({ state: 'off' })), undefined); assert.equal(g.byLink(link({ id: 'google', many: undefined })), undefined); });
test('the one to add another with is found from any of them, and by whoever has none', () => {
  const base = link({ id: 'calendar-link', name: 'Calendar link', account: undefined, state: 'off' }); assert.equal(g.kindOf(link(), [base, link()])?.id, 'calendar-link'); assert.equal(g.kindOf({ id: 'calendar-link~ffffffff' }, []), undefined); const old = link({ id: 'calendar-link' }); assert.equal(g.kindOf(old, [old]), old, 'one from before there could be several');
});

test('investments have words of their own: a question about two numbers, what’s kept while they’re away, and mail that waits to be switched', () => {
  const money = (state: w.Move['state'], x: Bit = {}) => move('money', state, [part('gen1-markets', 'Investments', { state, ...x })]), two = money('moved', { needs: 'answer', note: 'Rolls-Royce: 1,130.5 in the older InFlite, and the buys you wrote here come to 160.' }), [a] = w.asksOf(two); assert.deepEqual([w.titleOf(money('offered')), w.titleOf(money('moved'))], ['Move your investments here', 'Your investments live here now']);
  assert.deepEqual([a!.keep, a!.remove, a!.said], ['Use my buys', 'Keep 1,130.5', { keep: 'Your buys are back', remove: 'Kept 1,130.5' }]); assert.match(a!.under!, /listed in Changes\.$/); const [gone] = w.asksOf(money('moved', { needs: 'answer', held: 3 })); assert.deepEqual([gone!.keep, gone!.under, gone!.said], ['Keep them', undefined, undefined]);
  const [kept] = w.firstOf(money('offered', { note: '2 buys you wrote here are kept, and go back if you move again.' })); assert.deepEqual([kept!.detail, kept!.act, kept!.href], ['2 buys you wrote here are kept, and go back if you move again.', undefined, undefined], 'there’s nothing to put right first'); assert.equal(w.firstOf(money('offered', { note: 'Disconnected.' }))[0]!.act, 'Connect it first');
  const mail = (state: w.Move['state'], x: Bit = {}) => move('mail', state, [part('mail', 'Mail', { state, ...x })]); assert.deepEqual([mail('offered'), mail('waiting', { needs: 'switch' }), mail('stuck'), mail('moved', { needs: 'rule' }), mail('moved', { needs: 'notify' })].map(w.actOf), ['go', 'go', 'again', null, 'notify']); assert.equal(w.mainOf([mail('moved', { needs: 'rule' }), money('offered')]), 'money', 'mail that has moved has no button of its own to be the lime one');
});
test('what’s said where it’s asked isn’t said again in the list, nor what going back would leave', () => {
  const note = 'The older InFlite goes on telling you about prices until notifications are on here.', m = move('money', 'moved', [part('gen1-markets', 'Investments', done(8, { needs: 'notify', note, leaves: '1 buy was added here. It won’t be in the older InFlite, and is kept for if you move again.' }))]); assert.deepEqual(w.standsOf(m, now, L).rows.map((r) => r.detail), ['8 there, 8 here.']);
});
test('each question goes back with its answer, by what it’s about', () => {
  const [a] = w.asksOf(move('money', 'moved', [part('gen1-markets', 'Investments', { state: 'moved', needs: 'answer', about: 'itm_1', note: 'Rolls-Royce: 130 in the older InFlite, and the buys you wrote here come to 160.' })])); assert.equal(a!.about, 'itm_1'); assert.equal(w.asksOf(diary('moved', done(13, { held: 2, needs: 'answer', about: 'gone' })))[0]!.about, 'gone');
});
test('with nothing that could be brought, what’s to be put right is the thing to press; and with nothing here yet, there’s nothing to take back', () => {
  const off = 'Disconnected, so nothing will be brought.', all = [{ note: off }, { note: off }, { note: off }, { note: off }]; assert.equal(w.waitsFirst(diary('offered', ...all)), true); assert.equal(w.waitsFirst(diary('offered', { note: off })), false, 'the rest of it can come'); assert.equal(w.waitsFirst(diary('offered')), false); assert.equal(w.waitsFirst(move('money', 'offered', [part('gen1-markets', 'Investments', { note: '2 buys you wrote here are kept, and go back if you move again.' })])), false);
  assert.deepEqual([diary('stuck'), diary('stuck', done(13)), diary('moved', done(13))].map(w.someHere), [false, true, true]);
});

/* ---- chats ---- */
const READY = 'Your chats are here and ready. Everyone’s move at the same moment, when whoever runs InFlite says so.', chat = (state: w.Move['state'], p: Bit = {}, x: Partial<w.Move> = {}) => move('chat', state, [part('chats', 'Chats', { state, ...p })], { canGoBack: false, ...x });
const brought = (all: number, open: number, state: 'done' | 'looking' | 'stopped' = 'done') => ({ state, all, open, left: 0 }), stands = (m: w.Move, opened?: Parameters<typeof w.cameSaid>[1], at = now) => w.chatOf(m, { now: at, zone: L, opened });
test('chats: how far it’s got while they come, and nothing to press', () => {
  const s = stands(chat('moving', { there: 230, here: 212 })); assert.deepEqual([s.title, s.going, s.lines, s.act, s.back], ['Your messages are being brought across', { label: '212 of 230', value: 212 / 230 }, ['You can close this. It carries on by itself.'], null, false]); assert.equal(w.titleOf(chat('moving')), s.title);
  assert.deepEqual(stands(chat('moving')).going, { label: 'Finding what there is to bring' }); assert.deepEqual(stands(chat('moving', { here: 1200 })).going, { label: '1,200 so far' }); assert.equal(stands(chat('moving', { there: 3, here: 5 })).going!.value, 1, 'never more than all of them');
  const o = stands(chat('offered')); assert.equal(o.act, 'go'); assert.equal(o.going, undefined); assert.match(o.lines[0]!, /still sealed/);
});
test('chats: theirs are ready, and it’s for whoever runs InFlite to say when', () => {
  const m = chat('waiting', { there: 212, here: 212, note: READY }), s = stands(m); assert.deepEqual([s.title, s.going, s.act], ['Your chats are ready to move', undefined, null]); assert.deepEqual(s.lines, ['All 212 of your messages are here.', 'Everyone’s move at the same moment, when whoever runs InFlite says so.']);
  assert.equal(w.movedSaid([m], now, L), 'Your chats are ready'); assert.equal(w.movedSaid([m, diary('moved')], now, L), 'Moved on 3 January', 'nothing’s moving'); assert.equal(w.movedSaid([m, files('moving')], now, L), 'Moving'); assert.equal(w.mainOf([m]), undefined);
  // (the words are live's, and which ones they are is known by how they begin)
  assert.ok(readFileSync(new URL('../../services/live/src/moves/chat.ts', import.meta.url), 'utf8').includes("MINE = 'Your chats are here and ready. '"));
});
test('chats: only the owner is asked, and hears who isn’t ready', () => {
  const note = '3 of 4 are ready. Still to come: Tom.', m = chat('waiting', { there: 40, here: 40, needs: 'switch', note }), s = stands(m); assert.deepEqual([s.title, s.act, s.lines[1]], ['Your chats are ready to move', 'switch', note]); assert.equal(w.mainOf([m]), 'chat'); assert.equal(w.movedSaid([m], now, L), 'Ready to move', 'an offer isn’t a trouble'); assert.equal(w.needsYou(m), false);
});
test('chats: the older one isn’t answering, or it’s stopped', () => {
  const down = 'The older Chat isn’t answering. Nothing’s lost: it carries on from here by itself.', s = stands(chat('waiting', { there: 230, here: 100, note: down })); assert.deepEqual([s.title, s.lines, s.act, s.going!.label], ['Your messages are being brought across', [down], 'again', '100 of 230']); assert.equal(w.mainOf([chat('waiting', { note: down })]), undefined, 'it’s tried again by itself, so it isn’t what the page is for'); assert.match(stands(chat('waiting')).lines[0]!, /InFlite will try again/);
  const m = chat('stuck', { note: 'It’s stopped, and both are kept.' }), t = stands(m); assert.deepEqual([t.title, t.act, t.lines], ['Your messages aren’t all across', 'again', ['It’s stopped, and both are kept.', 'The older Chat still has them all.']]); assert.equal(w.movedSaid([m], now, L), 'Needs a look');
});
test('chats: here, with what came, whether it opens, why it may differ, and until when the older one is still read', () => {
  const m = chat('moved', { there: 212, here: 212, at: AT }, { left: ['2 photos or files had already gone from the older Chat.'] }), s = stands(m, brought(212, 212)); assert.equal(s.title, 'Chats are here'); assert.deepEqual(s.lines, ['All 212 of your messages are here, and open.', 'What’s said in the older Chat still arrives until 7 February. Read it there if you like, but talk here.']); assert.deepEqual(s.apart, m.left); assert.equal(s.back, false);
  assert.equal(stands(m, brought(212, 209)).lines[0], '3 of 212 messages can’t be opened on this device.'); assert.equal(stands(m, brought(212, 100, 'looking')).lines[0], 'All 212 of your messages are here.', 'nothing’s said of them until it’s looked'); assert.equal(stands(m, { ...brought(212, 209), said: '3 of 212 can’t be opened on this device. 1 unsent message or draft from the older Chat is for someone you don’t chat with here, so it’s still there.' }).lines[0]!.slice(0, 41), '3 of 212 can’t be opened on this device. ', 'in its own words, once it has some'); assert.equal(stands(m, { ...brought(212, 100, 'stopped'), said: 'The older Chat can’t be reached just now.' }).lines[0], '112 of 212 messages can’t be opened on this device.');
  assert.equal(stands(m).lines[0], 'All 212 of your messages are here.'); assert.equal(stands(m, undefined, now + 40 * 864e5).lines.length, 1, 'after that it isn’t read any more');
  const came = (there: number, here: number, b?: Parameters<typeof w.cameSaid>[1]) => w.cameSaid(chat('moved', { there, here }), b); assert.equal(came(0, 0), 'You had no messages there.'); assert.equal(came(1, 1, brought(1, 1)), 'Your one message is here, and open.'); assert.equal(came(212, 215), '212 there, 215 here.'); assert.equal(w.cameSaid(chat('moved')), undefined);
  // (looked at while they were still coming, the first few are no answer to how many there are; but one that doesn't open, or that this device is waiting to fetch, is still said)
  assert.equal(came(212, 212, { ...brought(5, 5), said: 'All 5 of your messages are here, and open.' }), 'All 212 of your messages are here.'); assert.equal(came(212, 212, brought(5, 4)), '1 of 5 messages can’t be opened on this device.'); assert.equal(came(212, 212, { ...brought(5, 5), part: true, said: 'This device is saving data, so your older messages come as you look back for them.' }), 'This device is saving data, so your older messages come as you look back for them.');
  assert.equal(stands({ ...m, canGoBack: true }).back, true, 'the owner may'); const loud = stands(chat('moved', { needs: 'notify', note: 'Nothing here can tell you.', at: AT })); assert.equal(loud.act, 'notify'); assert.ok(!loud.lines.includes('Nothing here can tell you.'), 'it’s said once, over the button'); assert.equal(w.movedSaid([m], now, L), 'Moved on 3 January');
});
test('Astra says what comes, what each device brings, and that Fitness goes first', () => {
  const x = w.wordsOf('astra'), parts = (state: w.Move['state'], ...of: Bit[]) => move('astra', state, [['garage', 'Garage'], ['road', 'Your road'], ['times', 'Best times']].map(([id, name], i) => part(id!, name!, { state, ...of[i] }))), m = parts('offered', { note: 'Your rides are saved in Fitness, so move that here first.' });
  assert.equal(w.titleOf(m), 'Move Astra here'); assert.deepEqual(w.firstOf(m).map((f) => [f.title, f.detail, f.href]), [['Fitness', 'Your rides are saved in Fitness, so move that here first.', undefined]]); assert.ok(x.happens.includes('Your times are only yours here, until you share them')); assert.ok(x.happens.includes('Nothing in the older InFlite is deleted')); assert.deepEqual(w.staysOf(m), ['Events, and the cafés clubs chose. Make or choose them again here.']); assert.equal(x.without, true);
  assert.equal(w.titleOf(parts('moving')), 'Moving Astra here'); assert.equal(w.titleOf(parts('returning')), 'Taking Astra back'); assert.equal(w.titleOf(parts('moved', done(1), done(0), done(4))), 'Astra lives here now'); assert.deepEqual(steps(parts('moving', { there: 1, here: 1 }, { there: 0, here: 0 }, { there: 4, here: 2 })).map((s) => s[1]), ['1 of 1', '', '2 of 4']);
});
