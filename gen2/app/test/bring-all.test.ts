// Bringing everything over with one press, in words: every way all of it can stand together, and above all that "Everything's here" is never said
// while there's anything at all it isn't true of. How each area's own block stands is in moved.test.ts, and the page is tests/e2e/bring-all.test.ts.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { resolve } from 'node:path';
import { MoveId } from '@inflite/contract';
import * as w from '../src/parts/bring-all.ts'; import type { Move, Part } from '../src/parts/moved.ts';

type Bit = Partial<Part>; type State = Move['state'];
const NAMES: Partial<Record<MoveId, Record<string, string>>> = { diary: { 'gen1-people': 'People', 'gen1-calendar': 'Calendar', 'gen1-notes': 'Notes', 'gen1-reminders': 'Reminders' }, files: { files: 'Files', folders: 'Folders', versions: 'Earlier versions' }, photo: { photo: 'Your photo' }, weather: { places: 'Places' }, fitness: { activities: 'Activities', plan: 'Plan and numbers' }, mail: { mail: 'Mail' }, chat: { chats: 'Chats' }, money: { 'gen1-markets': 'Investments' }, astra: { astra: 'Astra' } };
const move = (id: MoveId, state: State, of: Bit[] = [], x: Partial<Move> = {}): Move => ({ id, state, canGoBack: state !== 'offered', left: [], parts: Object.entries(NAMES[id]!).map(([part, name], i) => ({ id: part, name, state, late: 0, held: 0, ...state === 'moved' ? { there: 6, here: 6 } : {}, ...of[i] })), ...x });
const list = (moves: Move[], offer?: Partial<NonNullable<w.List['offer']>>): w.List => ({ moves, ...offer ? { offer: { areas: [], show: true, notYet: [], ...offer } } : {} });
const stands = (l: w.List, links: Parameters<typeof w.standsOf>[1] = []) => { const s = w.standsOf(l, links); return [s.at, s.title, ...s.says]; }, lines = (...moves: Move[]) => w.standsOf(list(moves)).lines.map((l) => [l.title, l.state, l.detail ?? '', ...l.act ? [l.act] : []]);
const HERE = 'Everything’s here', MINE = ['diary', 'files', 'photo', 'weather'] as const, here = () => MINE.map((id) => move(id, 'moved')), GOES = 'You can close this. It carries on by itself.';

test('before it’s begun: each of them, what’s in it, and how much of it there is only when that’s known', () => {
  const s = w.standsOf(list(MINE.map((id) => move(id, 'offered')), { areas: [...MINE] })); assert.equal(s.at, 'offer'); assert.equal(s.title, 'Bring everything here'); assert.deepEqual(s.says, ['It’s copied, counted on both sides, and only then used here. Nothing in the older InFlite is deleted, and you can move any part back.']);
  assert.deepEqual(w.rowOf(s.offer[0]!), { id: 'diary', title: 'Your diary', detail: 'Calendar, notes, people and reminders' }); assert.equal(w.goOf(s.offer, false), 'Bring it all'); assert.equal(w.goOf(s.offer, true), 'Bring these too'); assert.equal(w.goOf(s.offer.slice(1, 2), true), 'Bring this too');
  const much = (id: MoveId, x?: w.Look) => w.muchOf(move(id, 'offered'), x); assert.equal(much('files', { parts: [], size: 340e6 }), 'Up to 340 MB'); assert.equal(much('fitness', { parts: [{ id: 'activities', there: 412 }, { id: 'plan', there: 9 }] }), '412 activities'); assert.equal(much('diary', { parts: [{ id: 'gen1-people', there: 1 }, { id: 'gen1-notes', there: 1204 }] }), '1 person and 1,204 notes');
  // (it couldn't be told: nothing's said, and never nought)
  assert.equal(much('files'), ''); assert.equal(much('files', { parts: [] }), ''); assert.equal(much('diary', { parts: [{ id: 'gen1-people', there: 0 }] }), '', 'only one of its four was counted'); assert.equal(much('weather', { parts: [{ id: 'places', there: 0 }] }), 'Nothing there');
  assert.ok(w.behindOf(s.offer).some((x) => x.id === 'files' && /Trash/.test(x.says.join()))); assert.ok(!w.behindOf(s.offer).some((x) => x.id === 'photo'), 'and one that leaves nothing isn’t there');
});
test('files that are more than there’s room for still all come, and that’s said first', () => { assert.match(w.roomSaid(700e6, { used: 400e6, limit: 1e9 })!, /They all still come/); assert.equal(w.roomSaid(600e6, { used: 400e6, limit: 1e9 }), null); assert.equal(w.roomSaid(undefined, { used: 1e9, limit: 1e9 }), null); assert.equal(w.roomSaid(9e9, undefined), null); });
test('chats: by themselves they’ve words of their own, and with the rest it isn’t promised that they can be moved back', () => {
  const alone = w.standsOf(list([move('chat', 'offered')], { areas: ['chat'] })); assert.equal(alone.title, 'Bring your chats here'); assert.ok(!alone.says.join(' ').includes('move any part back')); assert.equal(w.goOf(alone.offer, false), 'Bring my chats'); assert.match(w.cardOf(alone.offer).title, /your chats/);
  assert.match(stands(list([move('diary', 'offered'), move('chat', 'offered')], { areas: ['diary', 'chat'] })).at(-1)!, /move any part back except your chats\.$/);
});
test('only what may come is offered, and never what has begun, whichever of the two was read first', () => {
  assert.deepEqual(w.offerOf(list([move('diary', 'offered'), move('files', 'offered'), move('photo', 'moving')], { areas: ['diary', 'photo', 'mail'] })).map((m) => m.id), ['diary']); assert.deepEqual(w.offerOf(list([move('diary', 'offered')])), [], 'with no offer there’s none');
  assert.equal(stands(list([move('diary', 'offered')]))[0], 'none', 'and nothing’s said to be here that could be asked about');
});
test('with nothing to show, everything’s said to be here only to somebody who never had the older one', () => {
  const none = (l: w.List, older?: boolean) => { const s = w.standsOf(l, [], older); return [s.at, s.title, ...s.says]; }; assert.deepEqual(none(list([]), false), ['none', 'Nothing to bring', 'Everything you have is here.']);
  // (or, while nobody can say yet that there's nothing, what may still be found)
  assert.deepEqual(none({ moves: [], unsaid: true }, false), ['none', 'Nothing to bring just now', 'If InFlite finds anything of yours to bring, it shows here.']);
  // (nothing may move for them, or InFlite has no sign-in there just now: it's all still there)
  for (const l of [list([]), list([move('diary', 'offered')])]) assert.deepEqual(none(l, true), ['none', 'Nothing can come just now', 'Anything you have in the older InFlite is still there. It shows here when it can come.']); assert.deepEqual(none(list([])), none(list([]), true), 'nor when it isn’t said which');
  assert.deepEqual(none(list([], { notYet: ['files'] }), true), ['none', 'Nothing can come just now', 'Anything you have in Files there stays there for now. You’ll be told here when it can come.']);
});
const half = (x: Bit = {}) => move('diary', 'moved', [{}, {}, {}, { state: 'offered', there: undefined, here: undefined, ...x }]);
test('one that’s only partly here isn’t here: the line names what’s still there, and one press brings that', () => {
  const line = 'Still in the older InFlite: Reminders'; assert.deepEqual(lines(half()), [['Your diary', 'waiting', line]]);
  const may = w.standsOf(list([half(), move('photo', 'moved')], { areas: ['diary'] })); assert.equal(may.at, 'offer'); assert.deepEqual(may.offer.map((m) => m.id), ['diary']); assert.equal(w.rowOf(may.offer[0]!).detail, 'Reminders', 'and only that is said to come'); assert.equal(w.blockOf(list([half()], { areas: ['diary'], show: false }))?.go, 'See what comes');
  assert.equal(w.muchOf(half(), { parts: [{ id: 'gen1-notes', there: 12 }, { id: 'gen1-reminders', there: 3 }] }), '3 reminders');
  // (with another on its way it’s beside it)
  const s = w.standsOf(list([half(), move('files', 'moving')], { areas: ['diary'] })); assert.equal(s.at, 'going'); assert.deepEqual([s.lines[0]!.detail, s.offer.map((m) => m.id)], [line, ['diary']]);
  // (it may no longer move: that’s said of what’s there, and not of all their diary)
  assert.deepEqual(stands(list([half(), move('photo', 'moved')], { notYet: ['diary', 'money'] })), ['not-yet', 'That’s all that can come for now', 'Anything you have in Reminders or Money there stays there for now. You’ll be told here when it can come.']);
  assert.equal(w.toldOf(new Map([['diary', 'going']]), w.standsOf(list([half()])).lines), 'Your diary: partly here.');
  // (and what’s left was disconnected since: there’s nothing to press till it’s connected)
  const shut = w.standsOf(list([half({ note: 'Disconnected, so nothing will be brought.' })], { areas: ['diary'] })); assert.equal(shut.at, 'put'); assert.deepEqual(shut.lines.map((l) => [l.id, l.detail, l.act]), [['diary', 'Reminders: Disconnected, so nothing will be brought.', 'look']]);
});
test('with no word of what could come, nothing’s said to be all here', () => {
  const says = 'Anything that isn’t here yet stays in the older InFlite for now. You’ll be told here when it can come.'; assert.deepEqual(stands(list(here())), ['not-yet', 'That’s all that can come for now', says]); assert.equal(stands(list([...here(), move('chat', 'waiting', [{ needs: 'switch' }])]))[1], 'That’s all that can come for now');
});
test('a part they’d disconnected: it’s said before the press, with where to connect it, and afterwards that it stayed', () => {
  const m = move('diary', 'offered', [{}, {}, { note: 'Disconnected, so nothing will be brought.' }]), s = w.standsOf(list([m, move('files', 'offered')], { areas: ['diary', 'files'] })); assert.equal(s.at, 'offer'); assert.deepEqual(s.apart, [{ id: 'gen1-notes', title: 'Notes', detail: 'Disconnected, so nothing will be brought.', act: 'Connect it first', href: '/settings/connections/gen1-notes' }]);
  assert.equal(w.rowOf(m).detail, 'People, calendar and reminders', 'and it isn’t among what comes'); assert.equal(w.muchOf(m, { parts: [{ id: 'gen1-people', there: 3 }, { id: 'gen1-notes', there: 9 }] }), '3 people'); assert.deepEqual(w.standsOf(list([move('diary', 'offered')], { areas: ['diary'] })).apart, []);
  const stayed = 'Your notes: you disconnected them here, so they stay in the older InFlite.', after = w.standsOf(list([move('diary', 'moved', [{}, {}, { there: undefined, here: undefined, note: 'You disconnected this, so nothing was brought.' }], { left: [stayed] })], {})); assert.deepEqual([after.title, after.lines[0]!.detail, after.stayed[0]!.says], ['Everything that could come is here', 'Here, but for what stayed', [stayed]]);
});
test('while it’s going: a line for each, as far as it’s got, and never “here” until it is', () => {
  assert.deepEqual(stands(list([move('diary', 'moving'), move('photo', 'moved')])), ['going', 'Bringing your things here', GOES]);
  assert.deepEqual(lines(move('diary', 'moving'), move('files', 'moving', [{ there: 400, here: 300 }, { there: 60, here: 12 }, { there: 20, here: 0 }]), move('weather', 'moving', [{ there: 6, here: 6 }]), move('photo', 'moved'), move('fitness', 'moving', [{ there: 90, here: 90 }, {}])), [['Your diary', 'now', 'Finding what’s there'], ['Your files', 'now', '312 of 480'], ['Your places', 'now', '6 of 6'], ['Your photo', 'done', 'Here'], ['Your training', 'now', '90 so far']]);
  const held = 'This starts once your training has come.', down = 'The older InFlite isn’t answering. This carries on when it does.'; assert.deepEqual(lines(move('files', 'waiting', [{ note: held }])), [['Your files', 'waiting', held]]);
  // (the same thing said by several is said once, over them)
  const s = w.standsOf(list([move('files', 'waiting', [{ note: down }]), move('weather', 'waiting', [{ note: down, there: 6, here: 2 }])])); assert.deepEqual(s.says, [down, 'You can close this.'], 'nor that it carries on twice'); assert.deepEqual(s.lines.map((l) => l.detail), [undefined, '2 of 6']); assert.equal(s.at, 'going', 'it isn’t an error, and there’s nothing to press');
  assert.deepEqual(lines(move('weather', 'moved', [{ there: 1204, here: 1204 }]), move('files', 'moved', [{ there: 1, here: 1 }, { there: 0, here: 0 }, { there: 0, here: 0 }]), move('money', 'moved', [{ there: 0, here: 0 }]), move('fitness', 'moved', [{ there: 5, here: 6 }])).map((l) => l[2]), ['Here, all 1,204', 'Here', 'There wasn’t any', 'Here']);
});
test('one that needs them stops by itself: it says why, what to press, and that the rest carries on', () => {
  const why = 'Some of it comes out differently here. Look, then use it here.', training = move('fitness', 'waiting', [{ needs: 'switch', note: why }]); assert.deepEqual(stands(list([training, move('files', 'moving')])), ['needs', 'One thing needs you', 'The rest carries on.']); assert.deepEqual(stands(list([training, move('photo', 'moved')])), ['needs', 'One thing needs you'], 'with nothing else going, it isn’t said that it does'); assert.deepEqual(lines(training), [['Your training', 'stuck', why, 'look']]);
  const bells = move('diary', 'waiting', [{ state: 'moved' }, { state: 'moved' }, { state: 'moved' }, { needs: 'notify', note: 'Reminders will only reach you if notifications are on here.' }]); assert.equal(stands(list([training, bells]))[1], '2 things need you'); assert.equal(lines(bells)[0]![3], 'look');
  const stuck = move('files', 'stuck', [{ note: 'Two files couldn’t be read.' }]); assert.deepEqual(lines(stuck), [['Your files', 'stuck', 'Two files couldn’t be read. It’s still in the older InFlite, as it was.', 'again']]); assert.equal(lines(move('diary', 'stuck', [{ state: 'moved' }, { note: 'It couldn’t be read.' }]))[0]![2], 'It couldn’t be read. What’s already moved stays moved.'); assert.equal(lines(move('files', 'stuck', [{ needs: 'answer', note: '12 files have gone.' }]))[0]![3], 'look', 'a question isn’t tried again');
  assert.deepEqual(w.stopped(list([stuck, training, bells, move('photo', 'moved')])).map((m) => m.id), ['files', 'fitness', 'diary']); assert.deepEqual(w.stopped(list([move('diary', 'moved', [{ needs: 'calendars' }]), move('weather', 'moving'), move('files', 'returning')])), []);
  // (a calendar to connect again holds nothing up, so it isn't said to have stopped)
  assert.equal(stands(list([move('diary', 'moving', [{}, { state: 'moved', needs: 'calendars', note: 'Connect “Family” again by its own address.' }])]))[0], 'going');
});
test('signed out there, it’s one thing to do however many wait for it', () => {
  const out = [{ note: w.SIGN_IN }]; assert.match(readFileSync(resolve(import.meta.dirname, '../../services/live/src/moving.ts'), 'utf8'), new RegExp(`SIGN_IN = '${w.SIGN_IN}'`), 'live’s own words, which it’s told by'); const s = w.standsOf(list([move('diary', 'waiting', out), move('files', 'waiting', out), move('photo', 'moving')])); assert.equal(s.at, 'needs'); assert.equal(s.title, 'One thing needs you'); assert.ok(s.sign); assert.deepEqual(s.lines.map((l) => [l.state, l.detail]), [['waiting', undefined], ['waiting', undefined], ['now', 'Finding what’s there']]);
  assert.equal(w.standsOf(list([move('diary', 'waiting', out), move('files', 'stuck')])).title, '2 things need you');
});
test('everything’s here only when there’s nothing it isn’t true of', () => {
  const all = (moves = here(), offer: Partial<NonNullable<w.List['offer']>> = { show: false }, links?: Parameters<typeof w.standsOf>[1]) => stands(list(moves, offer), links), swap = (m: Move) => here().map((x) => x.id === m.id ? m : x);
  assert.deepEqual(all(), ['here', HERE, 'You don’t need the older InFlite for any of this now.']); 
  const forbids: [string, () => string[]][] = [
    ['one on its way', () => all(swap(move('files', 'moving')))], ['one that’s waiting', () => all(swap(move('files', 'waiting')))], ['one that has stopped', () => all(swap(move('files', 'stuck')))], ['one going back', () => all(swap(move('files', 'returning')))],
    ['one that hasn’t begun', () => all(swap(move('files', 'offered')))], ['one that’s only partly here', () => all(swap(half()))], ['no word of what could come', () => stands(list(here()))], ['one that could come', () => all(swap(move('files', 'offered')), { areas: ['files'], show: false })], ['one that can’t come yet', () => all(here(), { notYet: ['astra'] })],
    ['something left behind', () => all(swap(move('files', 'moved', [], { left: ['“Scan 4.pdf” couldn’t be read there.'] })))],
    ...(['calendars', 'resume', 'answer', 'rule', 'quiet', 'notify'] as const).map((needs): [string, () => string[]] => [needs, () => all(swap(move('diary', 'moved', [{ needs }])))]),
    ['chats that wait for everyone’s', () => all([...here(), move('chat', 'waiting', [{ needs: 'switch' }])])], ['Garmin, that may have to be connected', () => all([...here(), move('fitness', 'moved')], {}, [{ id: 'garmin', name: 'Garmin', on: false }])],
  ];
  for (const [what, f] of forbids) assert.notEqual(f()[1], HERE, what); assert.notEqual(w.standsOf(list([...here(), move('fitness', 'moved')], {})).title, HERE, 'nor before it’s known what’s connected'); assert.equal(all([...here(), move('fitness', 'moved')], {}, [{ id: 'garmin', name: 'Garmin', on: true }])[1], HERE);
});
test('when it’s over and not everything’s here, it says which of them that is, and why', () => {
  assert.deepEqual(stands(list(here(), { notYet: ['money', 'astra'] })), ['not-yet', 'That’s all that can come for now', 'Anything you have in Money or Astra there stays there for now. You’ll be told here when it can come.']); assert.match(stands(list([move('diary', 'moved')], { notYet: ['photo'] }))[2]!, /^Your photo there stays there for now\./);
  const chats = move('chat', 'waiting', [{ note: 'Your chats are here and ready. Everyone’s move at the same moment.' }]), wait = 'They’re ready. Everyone’s move at the same moment, when whoever runs InFlite says so. Until then, go on talking in the older one.'; assert.deepEqual(stands(list([...here(), chats], {})), ['chats', 'Everything’s here but your chats', wait]); assert.deepEqual(stands(list([chats], {})), ['chats', 'Your chats are ready', wait]);
  // (with something else still there it'd be untrue that only chats are)
  assert.deepEqual(stands(list([...here(), chats], { notYet: ['money'] })).slice(0, 2), ['not-yet', 'That’s all that can come for now']); assert.match(stands(list([...here(), chats], { notYet: ['money'] }))[3]!, /^Your chats are ready\./); assert.equal(stands(list([move('files', 'moved', [], { left: ['One.'] }), chats], {}))[1], 'Everything that could come is here, but your chats'); assert.match(stands(list([...here(), move('chat', 'waiting', [{ needs: 'switch' }])], {}))[2]!, /You can move everyone’s/, 'for whoever runs it');
  const s = w.standsOf(list([move('files', 'moved', [], { left: ['One.'] }), move('photo', 'moved', [], { left: ['It didn’t arrive whole.'] }), move('weather', 'moved')], {})); assert.equal(s.title, 'Everything that could come is here'); assert.deepEqual(s.stayed.map((x) => [x.title, x.says]), [['Your files', ['One.']], ['Your photo', ['It didn’t arrive whole.']]]); assert.equal(s.lines[0]!.detail, 'Here, but for what stayed', 'never that all of it is'); assert.deepEqual(s.lines[1], { id: 'photo', is: 'here', title: 'Your photo', state: 'waiting', detail: 'Your photo isn’t the same in both' }, 'never said to be here');
});
test('what’s to be done by hand is ticked by how things stand, and is only said once it’s here', () => {
  const links = [{ id: 'garmin', name: 'Garmin', on: true }, { id: 'strava', name: 'Strava', on: false }], hand = (...m: Move[]) => w.standsOf(list(m), links).hand.map((h) => [h.title, h.href, h.done]);
  assert.deepEqual(hand(move('fitness', 'moved')), [['Connect Garmin, if you use it', '/settings/connections/garmin', true], ['Connect Strava, if you use it', '/settings/connections/strava', false]]); assert.deepEqual(hand(move('fitness', 'moving')), []);
  assert.deepEqual(hand(move('diary', 'moved', [{}, { needs: 'calendars', note: 'Connect “Family” and “Work” again by their own address.' }])).map((h) => h[0]), ['Connect your “Family” calendar again', 'Connect your “Work” calendar again']); assert.deepEqual(hand(move('mail', 'moved', [{ needs: 'rule' }])), [['Have new mail come straight here', '/settings/moved', false]]);
});
test('one they sent back isn’t said to be here, and one that has to wait for something else says for what', () => {
  assert.equal(stands(list([move('files', 'returning'), move('diary', 'moved')]))[1], 'Taking some of it back'); assert.deepEqual(w.standsOf(list([move('files', 'offered'), move('diary', 'moved')], { areas: ['files'], show: false })).offer.map((m) => m.id), ['files'], 'and it can be brought again');
  const shut = move('diary', 'offered', Object.keys(NAMES.diary!).map(() => ({ note: 'Disconnected, so nothing will be brought.', needs: 'resume' as const }))); assert.deepEqual(stands(list([shut], { areas: [] })), ['put', 'One thing needs you', 'Put this right first, and it can come.']); const s = w.standsOf(list([shut, move('files', 'offered')], { areas: ['files'] })); assert.equal(s.at, 'offer'); assert.deepEqual(s.first.map((x) => x.id), ['diary']);
});
test('Settings has a block over the parts while there’s any to bring or on its way, or to be done or known once it’s over, and none after that', () => {
  assert.deepEqual(w.blockOf(list([move('diary', 'offered')], { areas: ['diary'], show: false }))?.go, 'See what comes'); assert.deepEqual(w.blockOf(list([move('diary', 'moving')])), { title: 'Bringing your things here', says: GOES, go: 'See how it’s going', main: false }); assert.equal(w.blockOf(list([move('diary', 'stuck')]))?.title, 'One thing needs you'); assert.equal(w.blockOf(list(here())), null); assert.equal(w.blockOf(list([move('diary', 'offered')])), null); assert.equal(w.blockOf(list(here(), { notYet: ['money'] })), null);
  // (over, with something still to do: the page that says what is a press away, and it isn’t the first thing to press)
  const garmin = (on: boolean) => [{ id: 'garmin', name: 'Garmin', on }], trained = [...here(), move('fitness', 'moved')], stayed = move('files', 'moved', [], { left: ['One.'] }); assert.deepEqual(w.blockOf(list(trained, {}), garmin(false)), { title: 'Everything that could come is here', says: 'There’s something left for you to do.', go: 'See what’s left to do', main: false }); assert.equal(w.blockOf(list(trained, {}), garmin(true)), null); assert.equal(w.blockOf(list(trained, {})), null, 'nor before it’s known what’s connected');
  assert.deepEqual(w.blockOf(list([stayed], {})), { title: 'Everything that could come is here', says: 'Some of it stayed in the older InFlite.', go: 'See what stayed', main: false }); assert.equal(w.blockOf(list([stayed], { notYet: ['money'] }))?.go, 'See what stayed'); assert.equal(w.blockOf(list(trained, { notYet: ['money'] }), garmin(false))?.go, 'See what’s left to do');
});
test('it’s said aloud when one of them comes to stand differently, and not for each number', () => {
  const at = (...m: Move[]) => w.standsOf(list(m)).lines, was = new Map(at(move('diary', 'moving'), move('files', 'moving')).map((l) => [l.id as string, l.is])); assert.equal(w.toldOf(was, at(move('diary', 'moving', [{ here: 4 }]), move('files', 'moving'))), ''); assert.equal(w.toldOf(was, at(move('diary', 'moved'), move('files', 'stuck'))), 'Your diary: here. Your files: needs you.'); assert.equal(w.toldOf(new Map(), at(move('diary', 'moved'))), '', 'nor as the page opens');
});
test('every area there is has a name here, and none of the words are ones nobody says', () => {
  for (const id of MoveId.options) { const m = move(id, 'offered'); assert.ok(w.rowOf(m).detail, id); assert.match(w.standsOf(list([move(id === 'diary' ? 'files' : 'diary', 'moved')], { notYet: [id] })).says[0]!, /stays there for now\./, id); }
  for (const f of ['bring-all.ts', 'bring-all.tsx']) assert.doesNotMatch(readFileSync(resolve(import.meta.dirname, '../src/parts', f), 'utf8'), /\bgen 1\b|migrat|\bsync\b/i, f);
});
