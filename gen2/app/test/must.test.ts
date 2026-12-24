// What has to come here from the older InFlite, in words: the one page that says so, and that nothing anywhere then offers a way to say no or to go back; what's
// theirs to do, and only that; and never something that can't be done. The page is tests/e2e/must.test.ts, and when it's to be shown is live's to say.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { MoveId } from '@inflite/contract';
import * as w from '../src/parts/bring-all.ts'; import * as m from '../src/parts/must.ts'; import { leadOf, movedSaid, plainly, stepsOf, titleOf, wordsFor, wordsOf, type Move, type Part } from '../src/parts/moved.ts';

type Bit = Partial<Part>; type State = Move['state'];
const NAMES: Partial<Record<MoveId, Record<string, string>>> = { diary: { 'gen1-people': 'People', 'gen1-calendar': 'Calendar', 'gen1-notes': 'Notes', 'gen1-reminders': 'Reminders' }, files: { files: 'Files', folders: 'Folders' }, photo: { photo: 'Your photo' }, weather: { places: 'Places' }, fitness: { activities: 'Activities', plan: 'Plan and numbers' }, mail: { mail: 'Mail' }, chat: { chats: 'Chats' }, money: { 'gen1-markets': 'Investments' } };
const move = (id: MoveId, state: State, of: Bit[] = [], x: Partial<Move> = {}): Move => ({ id, state, canGoBack: false, left: [], parts: Object.entries(NAMES[id]!).map(([part, name], i) => ({ id: part, name, state, late: 0, held: 0, ...state === 'moved' ? { there: 6, here: 6 } : {}, ...of[i] })), ...x });
const ALL: MoveId[] = ['diary', 'files', 'photo', 'weather', 'money', 'fitness', 'chat'], must = (moves: Move[], x: Partial<m.Must> = {}, areas = ALL): w.List => ({ moves, offer: { areas: [], show: false, notYet: [] }, must: { areas, show: true, ...x } });
const OUT = 'Sign in to the older InFlite once to carry on.', met = (l: w.List) => { const s = m.meetOf(l); return [s.title, ...s.says]; }, needs = (l: w.List, links?: Parameters<typeof m.needOf>[1]) => m.needOf(l, links)?.title;

test('the page says what’s coming, whichever way it stands, and what’s true of it', () => {
  const s = m.meetOf(must([])); assert.equal(s.title, 'Your things are moving here'); assert.deepEqual(s.says, ['This is the new InFlite. What you kept in the older one comes here by itself, and nothing there is deleted.', 'There’s nothing you need to do. Go on, and it comes while you use InFlite. Files may take a while.']);
  assert.deepEqual(s.rows.map((r) => r.title), ['Your diary', 'Your files', 'Your photo', 'Your places', 'Your investments', 'Your training', 'Your chats']); assert.equal(s.rows[0]!.detail, 'Calendar, notes, people and reminders'); assert.ok(s.rows.every((r) => r.state === 'waiting' && r.detail));
  const on = m.meetOf(must([move('diary', 'moving', [{ here: 3, there: 6 }]), move('files', 'moved')], {}, ['diary', 'files'])); assert.deepEqual(on.rows.map((r) => [r.state, r.detail]), [['now', 'Calendar, notes, people and reminders'], ['done', 'Folders and earlier versions too']], 'only how each stands changes, so nothing moves as it’s read'); assert.doesNotMatch(on.says.join(), /Files/, 'they’re here');
  const words = [...s.says, s.title, ...s.rows.flatMap((r) => [r.title, r.detail])].join(' '); assert.doesNotMatch(words, /go back|not now|later/i);
});
test('here already by the time they’re told; with nothing there after all; and what had nothing in it isn’t named', () => {
  assert.deepEqual(met(must([move('diary', 'moved'), move('weather', 'moved')], {}, ['diary', 'weather'])), ['Your things are here', 'This is the new InFlite. What you kept in the older one is here now, and nothing there was deleted.']);
  const none = [{ there: 0, here: 0 }, { there: 0, here: 0 }, { there: 0, here: 0 }, { there: 0, here: 0 }]; assert.deepEqual(m.meetOf(must([move('diary', 'moved'), move('files', 'moved', none)], {}, ['diary', 'files'])).rows.map((r) => r.id), ['diary']);
  assert.deepEqual(met(must([move('files', 'moved', none)], {}, ['files'])), ['There was nothing to move', 'InFlite looked in the older one, and there was nothing of yours there.']);
});
test('what stayed there, or stopped, isn’t said to be here', () => {
  assert.deepEqual(met(must([move('files', 'moved', [], { left: ['“Old.mov” couldn’t be read, so it stays in the older InFlite.'] })], {}, ['files'])), ['Everything that could come is here', 'This is the new InFlite. What couldn’t come is still in the older one, as it was.', 'What stayed, and why, is in Settings, under From the older InFlite.']);
  const s = m.meetOf(must([move('fitness', 'stuck', [{ note: 'The numbers don’t agree yet.' }])], {}, ['fitness'])); assert.equal(s.title, 'Your things are moving here'); assert.deepEqual([s.rows[0]!.state, s.rows[0]!.detail], ['waiting', 'The numbers don’t agree yet. It’s still in the older InFlite, as it was. InFlite tries again by itself.']);
});
test('a guest has only their chats, and is told of those', () => {
  const s = m.meetOf(must([move('chat', 'moving')], {}, ['chat'])); assert.equal(s.title, 'Your chats are moving here'); assert.deepEqual(s.says, ['This is the new InFlite. Your messages are copied as they are, still sealed, so only you can read them.', 'Everyone’s chats move together, by themselves, once they’re all here. Until then, go on chatting as usual.']); assert.deepEqual(s.rows, [], 'a line for them would say it again');
  assert.deepEqual(met(must([move('chat', 'moved')], {}, ['chat'])), ['Your chats are here', 'This is the new InFlite. Your messages from the older one are here now, and nothing there was deleted.']);
});
test('it’s shown to those live says, once on this device, and never to somebody who only seems signed out there because they’ve nothing there', () => {
  const l = must([]), came = { gen1: true, older: 'here' as const }, made = { gen1: true };
  assert.equal(m.toMeet(l, made, []), true); assert.equal(m.toMeet(l, made, ALL), false, 'told here, and InFlite hasn’t it yet'); assert.equal(m.toMeet(l, made, ['diary']), true); assert.equal(m.toMeet({ ...l, must: { ...l.must!, show: false } }, came, []), false); assert.equal(m.toMeet({ moves: [] }, came, []), false);
  const out = must([], { sign: true }); assert.equal(m.toMeet(out, came, []), true); assert.equal(m.toMeet(out, made, []), false); assert.equal(m.toMeet(l, { gen1: false }, []), false);
});
test('signed out there: a button only where there’s somewhere to do it, and otherwise it’s InFlite that keeps trying', () => {
  const l = must([move('diary', 'waiting', [{ note: OUT }, { note: OUT }, { note: OUT }, { note: OUT }]), move('files', 'waiting', [{ note: OUT }, { note: OUT }])], {}, ['diary', 'files']);
  assert.equal(w.standsOf(plainly(l, true)).sign, true); assert.equal(needs(plainly(l, true)), 'Sign in to the older InFlite once, so the rest of your things can come');
  const no = plainly(l, false); assert.equal(w.standsOf(no).sign, false); assert.equal(w.standsOf(no).at, 'going'); assert.equal(needs(no), undefined, 'there’s nothing they could do'); assert.match(JSON.stringify([w.standsOf(no), no.moves.map(leadOf)]), /can’t get into your older account just now\. It keeps trying, and there’s nothing for you to do/); assert.doesNotMatch(JSON.stringify([w.standsOf(no), no.moves.map(leadOf)]), /Sign in/);
  const all = must([], { sign: true }); assert.equal(needs(plainly(all, true)), 'Sign in to the older InFlite once, so the rest of your things can come'); assert.equal(needs(plainly(all, true, false)), undefined, 'and never somebody whose account there was only made for them'); assert.equal(needs(plainly(all, false)), undefined); assert.equal(m.meetOf(all).sign, true); assert.equal(m.meetOf(l).sign, true); assert.equal(m.meetOf(must([])).sign, false);
});
test('the page that says how it’s going never says it waits for a press that isn’t theirs, nor that it can go back', () => {
  const chats = w.standsOf(must([move('diary', 'moved'), move('chat', 'waiting', [{ note: 'Your chats are here and ready. Everyone’s move at the same moment, by themselves, once everyone’s are here.' }])], {}, ['diary', 'chat'])); assert.equal(chats.at, 'chats'); assert.match(chats.says.join(' '), /by themselves, once they’re all here/); assert.doesNotMatch(chats.says.join(' '), /whoever runs/);
  const not = w.standsOf(must([], {}, ['diary', 'files'])); assert.deepEqual([not.at, not.title], ['going', 'Bringing your things here']); assert.deepEqual(not.lines.map((x) => [x.title, x.state]), [['Your diary', 'waiting'], ['Your files', 'waiting']], 'what hasn’t begun is on its way, and isn’t left out');
  const stuck = w.standsOf(must([move('files', 'stuck', [{ note: 'It couldn’t be read.' }])], {}, ['files'])); assert.match(stuck.lines[0]!.detail!, /InFlite tries again by itself\.$/); assert.equal(stuck.lines[0]!.act, 'again');
  assert.doesNotMatch(w.standsOf({ moves: [move('files', 'stuck', [{ note: 'It couldn’t be read.' }])] }).lines[0]!.detail!, /by itself/, 'and what doesn’t have to come is as it was');
});
test('nowhere in Settings is there a word of going back, or of their saying so, of what has to come', () => {
  for (const id of [...ALL, 'mail', 'astra'] as MoveId[]) { const x = wordsFor(id, true); assert.doesNotMatch([...x.says, ...x.happens, ...x.stays ?? [], ...x.kept].join(' '), /can go back|you say so|when whoever runs/i, id); assert.ok(x.happens.length || id === 'photo', id); assert.deepEqual(wordsFor(id, false), wordsOf(id)); }
  assert.match(wordsOf('diary').happens.join(), /You can go back/, 'and today’s are as they were');
});
test('Garmin and Strava: theirs to connect only where they can be, and otherwise what’s true, that their rides still come', () => {
  const l = must([move('fitness', 'moved')], {}, ['fitness']), link = (id: string, name: string, x: object) => ({ id, name, on: false, ...x }), s = w.standsOf(l, [link('garmin', 'Garmin', {}), link('strava', 'Strava', { soon: true })]);
  assert.deepEqual(s.hand.map((h) => h.title), ['Connect Garmin, if you use it']); assert.deepEqual(s.know, ['If you have Strava in the older InFlite, your rides from it go on coming here through that.']);
  const none = w.standsOf(l, [link('garmin', 'Garmin', { soon: true }), link('strava', 'Strava', { soon: true })]); assert.deepEqual([none.hand, none.at], [[], 'here']); assert.deepEqual(none.know, ['If you have Garmin or Strava in the older InFlite, your rides from them go on coming here through that.']); assert.doesNotMatch(none.says.join(), /don’t need the older InFlite/, 'as they do, for those');
  assert.deepEqual(w.standsOf(l, [link('garmin', 'Garmin', { on: true }), link('strava', 'Strava', { on: true })]).know, []); assert.equal(needs(l, [link('garmin', 'Garmin', {}), link('strava', 'Strava', { soon: true })]), undefined, 'and nobody’s nagged about one they may not have');
  assert.doesNotMatch(wordsOf('fitness').stays!.join(' '), /Connect each/); assert.match(wordsOf('fitness').stays!.join(' '), /Your rides go on coming here through it/);
});
test('at the top of Day: what only they can do, by name, until it’s done; and nothing when there’s nothing', () => {
  assert.equal(m.needOf(must([move('diary', 'moving')], {}, ['diary'])), null); assert.equal(m.needOf(must([move('diary', 'moved')], {}, ['diary'])), null);
  assert.deepEqual(m.needOf(must([move('diary', 'moving', [{ state: 'moved' }, { state: 'moved' }, { state: 'moved' }, { state: 'waiting', needs: 'notify' }])], {}, ['diary'])), { title: 'Turn on notifications, so your reminders can come here', href: '/settings/moved' });
  assert.deepEqual(m.needOf(must([move('diary', 'moved', [{}, { needs: 'calendars', note: 'Connect “Club” again by its own address. Until then it still arrives through the older InFlite.' }])], {}, ['diary'])), { title: 'Connect your “Club” calendar again', href: '/settings/moved' });
  assert.equal(needs(must([move('mail', 'moved', [{ needs: 'rule' }])], {}, ['mail'])), 'Have new mail come straight here'); assert.equal(needs(must([move('money', 'stuck', [{ note: 'They differ.' }])], {}, ['money'])), 'Your investments haven’t come across yet. InFlite keeps trying'); assert.equal(needs(must([move('mail', 'waiting', [{ needs: 'switch' }])], {}, ['mail'])), 'Your mail needs you');
  const rings = must([move('fitness', 'moved', [{ needs: 'notify' }]), move('chat', 'moved', [{ needs: 'notify' }])], {}, ['fitness', 'chat']); assert.equal(needs(rings), undefined, 'the older one goes on telling them, so nothing’s lost'); assert.deepEqual(w.standsOf(rings).hand.map((h) => h.title), ['Turn on notifications'], 'and it’s one thing to do, however many it’s for');
  const two = m.needOf(must([move('diary', 'moved', [{}, { needs: 'calendars', note: 'Connect “Club” again by its own address.' }]), move('mail', 'moved', [{ needs: 'rule' }])], {}, ['diary', 'mail'])); assert.deepEqual(two, { title: '2 things from the older InFlite need you', href: '/settings/bring' });
  assert.equal(m.needOf({ moves: [move('diary', 'moved', [{}, { needs: 'calendars' }])] }), null, 'only of what has to come: the rest is as it was');
});
test('an area that hasn’t come says it’s on its way, and never one that has, or that nothing’s been said of', () => {
  const on = m.onItsWay(must([move('files', 'moving')]), 'files', true)!; assert.equal(on.title, 'Your files are on their way'); assert.equal(on.says, 'They’re coming from the older InFlite by themselves. It may take a while.');
  assert.match(m.onItsWay({ moves: [move('files', 'stuck')] }, 'files', true)!.says, /haven’t all come yet\. InFlite keeps trying/); assert.equal(m.onItsWay(must([move('files', 'moved')]), 'files', true), null); assert.equal(m.onItsWay({ moves: [move('files', 'offered')] }, 'files', true), null); assert.equal(m.onItsWay({ moves: [] }, 'files', true), null); assert.equal(m.onItsWay(undefined, 'files', true), null);
  assert.equal(m.onItsWay(must([]), 'diary', true, 'the people you know')!.title, 'The people you know are on their way'); assert.equal(m.onItsWay(must([move('diary', 'moving', [{}, { state: 'moved' }])]), 'diary', true, undefined, 'gen1-calendar'), null, 'what’s looked for there has come, though the rest hasn’t'); assert.ok(m.onItsWay(must([]), 'diary', true), 'not begun, and it has to come'); assert.equal(m.onItsWay(must([]), 'diary', false), null, 'unless there may never have been any'); assert.equal(titleOf(move('files', 'moving')), 'Moving your files here');
});
test('what’s said under the list is true of how it stands: signing in, one reason for several, reminders that wait', () => {
  const says = (l: w.List) => m.meetOf(l).says, sign = says(must([], { sign: true })); assert.deepEqual(sign, ['This is the new InFlite. What you kept in the older one comes here, and nothing there is deleted.', 'You can go on and do this later. Day reminds you until it’s done.']); assert.doesNotMatch(sign.join(), /by itself|nothing you need/);
  const down = 'The older InFlite isn’t answering. This carries on when it does.', away = m.meetOf(must([move('files', 'waiting', [{ note: down }]), move('weather', 'waiting', [{ note: down }])], {}, ['files', 'weather'])); assert.equal(away.says[1], `${down} You can go on meanwhile.`); assert.ok(away.rows.every((r) => r.detail !== down), 'once, and not on every line');
  const rings = m.meetOf(must([move('diary', 'waiting', [{ state: 'moved' }, { state: 'moved' }, { state: 'moved' }, { needs: 'notify', note: 'Reminders will only reach you if notifications are on here.' }])], {}, ['diary'])); assert.equal(rings.rings, true); assert.equal(rings.rows[0]!.detail, 'Calendar, notes, people and reminders', 'what’s beside the list asks for that'); assert.equal(rings.says[1], 'You can go on now, and it comes while you use InFlite.');
});
test('what has stopped and has to come is tried again by InFlite, so nobody’s told it needs them', () => {
  const why = [{ note: 'The numbers don’t agree yet.' }], files = move('files', 'stuck', why), l = must([files, move('weather', 'stuck', why)], {}, ['files', 'weather']), s = w.standsOf(l); assert.deepEqual([s.at, s.title], ['going', 'Bringing your things here']); assert.deepEqual(s.lines.map((x) => [x.state, x.act]), [['waiting', 'again'], ['waiting', 'again']], 'though they may, if they like');
  assert.equal(needs(l), 'Some of your things haven’t come across yet. InFlite keeps trying'); assert.equal(movedSaid([files], 0, 'Europe/London', [], ['files']), 'Moving'); assert.equal(movedSaid([files], 0, 'Europe/London'), 'Needs a look', 'what doesn’t have to come is as it was');
  assert.equal(titleOf(files, true), 'Moving your files here'); assert.equal(stepsOf(files, true)[0]!.state, 'waiting'); assert.equal(stepsOf(files)[0]!.state, 'stuck');
  // (and with something that is theirs to do, that alone is counted and said)
  const both = must([files, move('mail', 'moved', [{ needs: 'rule' }])], {}, ['files', 'mail']); assert.equal(needs(both), 'Have new mail come straight here'); assert.equal(w.standsOf(must([files, move('diary', 'stuck', [{ needs: 'answer', note: '12 have gone.' }])], {}, ['files', 'diary'])).title, 'One thing needs you');
});
test('what waits for them to sign in there isn’t said to be on its way by itself', () => {
  const l = must([], { sign: true }), on = m.onItsWay(l, 'files', true)!; assert.deepEqual([on.title, on.says], ['Your files aren’t here yet', 'Sign in to the older InFlite once, and they come by themselves.']); assert.equal(m.onItsWay(l, 'files', true, undefined, undefined, false)!.says, 'InFlite can’t get into your older account just now. It keeps trying.', 'where there’s nowhere to');
});
