// What people have shared, bikes and shoes, and goals: what's said of each, and what a "Well done" or a comment comes to before InFlite has it.
import { afterEach, test } from 'node:test'; import assert from 'node:assert/strict';
import { FitSettings, Gear as Whole, routes, type Shared } from '@inflite/contract';
import { boardRows, boardSaid, countNow, doneWith, figuresOf, likedNow, likedSaid, refusedSaid, sending, tooLong, withJob, wordsNow, type Job } from '../src/parts/fit/outings.ts';
import { IDEAS, away, everyMetres, firstFor, ideasFor, lookMoved, lookSaid, lookShare, onIt, sportsSaid, wholeOf } from '../src/parts/fit/gear.ts';
import { aimOf, bodyOf, goalSaid, goalWent, goalWrong, valueSaid, wholeOf as goalWhole, type Aim } from '../src/parts/fit/goals.ts';
import { METRIC, units } from '../src/parts/words.ts'; import { TODAY, gear, goal, on, shared } from './fit-answers.ts';

const miles = { ...METRIC, distance: 'mi' as const, speed: 'mph' as const }; afterEach(() => { units.value = METRIC; });
const at = { space: shared.space, item: shared.id }, T = Date.parse(`${TODAY}T09:00:00Z`);
const like = (on: boolean, x: object = {}): Job => ({ key: `k${on}`, at: T, ...at, name: shared.name, do: 'kudos', on, ...x }), say = (id: string, text: string, x: object = {}): Job => ({ key: id, at: T, ...at, name: shared.name, do: 'say', id: `wrd_${id}`, text, ...x }), unsay = (word: string, x: object = {}): Job => ({ key: `u${word}`, at: T, ...at, name: shared.name, do: 'unsay', word, from: T + 9000, ...x });

/* ---- well done ---- */
test('"Well done" shows at once, once, and is taken back the same way', () => {
  const k: Shared['kudos'] = { count: 1, mine: false, names: ['Ada'] };
  assert.deepEqual(likedNow(k, []), k); assert.deepEqual(likedNow(k, [like(true)]), { count: 2, mine: true, names: ['Ada', 'you'] });
  // (InFlite has it by now and the page has been told, so it isn't counted twice)
  const has = { count: 2, mine: true, names: ['Ada', 'you'] }; assert.deepEqual(likedNow(has, [like(true)]), has); assert.deepEqual(likedNow(has, [like(false)]), k); assert.deepEqual(likedNow(k, [like(false)]), k);
  assert.deepEqual(likedNow(k, [like(true), like(false)]), k, 'the last of them is what stands');
  assert.deepEqual(likedNow(k, [like(true, { done: { kudos: { count: 4, mine: true, names: ['Ada', 'Tom', 'Jo', 'you'] } } })]).count, 4, 'what InFlite said last');
});
test('who said well done is said in words', () => {
  const said = (names: string[]) => likedSaid({ count: names.length, mine: names.at(-1) === 'you', names });
  assert.deepEqual([[], ['you'], ['Ada'], ['Ada', 'you'], ['Ada', 'Tom', 'you'], ['Ada', 'Tom', 'Jo', 'Sam', 'you'], ['Ada', 'Tom', 'Jo', 'Sam']].map(said), ['', 'You said well done', 'Ada said well done', 'You and Ada said well done', 'You, Ada and Tom said well done', 'You, Ada and 3 others said well done', 'Ada, Tom and 2 others said well done']);
});

/* ---- words ---- */
const said = { id: 'wrd_1', account: 'acc_ada', who: 'Ada', mine: false, text: 'You said that last week.', at: `${on(-2)}T13:20:00.000Z` };
test('a comment is there as soon as it’s sent, says that it’s waiting, and is there once', () => {
  assert.deepEqual(wordsNow([said], [], 'Maya'), [said]);
  const now = wordsNow([said], [say('a', 'Same time next week?')], 'Maya'); assert.deepEqual(now[1], { id: 'wrd_a', who: 'Maya', mine: true, text: 'Same time next week?', at: `${TODAY}T09:00:00.000Z`, waiting: true });
  assert.equal(wordsNow([said, { ...said, id: 'wrd_a', mine: true }], [say('a', 'Same time next week?')], 'Maya').length, 2, 'InFlite has it, and it’s still in the queue');
  assert.equal(wordsNow([said], [say('a', 'x', { done: { count: 2 } })], 'Maya')[1]!.waiting, undefined, 'it’s gone, and the list hasn’t been asked for again yet');
  assert.deepEqual(wordsNow([said], [unsay('wrd_1')], 'Maya'), []);
});
test('how many there are goes with them', () => {
  assert.equal(countNow(1, [say('a', 'x'), say('b', 'y')]), 3); assert.equal(countNow(1, [unsay('wrd_1')]), 0); assert.equal(countNow(0, [unsay('wrd_1')]), 0, 'never less than none');
  assert.equal(countNow(2, [say('a', 'x', { done: { count: 2 } })]), 2, 'the page has been told'); assert.equal(countNow(1, [say('a', 'x', { done: { count: 2 } }), say('b', 'y')]), 3, 'and one more since');
});
test('a comment has 500 letters at most, and says how many too many', () => { assert.equal(tooLong('x'.repeat(500)), null); assert.equal(tooLong(`  ${'x'.repeat(500)}  `), null); assert.equal(tooLong('x'.repeat(501)), 'That’s 1 letter too many. 500 is the most.'); assert.equal(tooLong('x'.repeat(1520)), 'That’s 1,020 letters too many. 500 is the most.'); });

/* ---- what's waiting ---- */
test('only the last "Well done" of one is kept, and a comment taken back before it’s gone never goes', () => {
  assert.deepEqual(withJob([like(true)], like(false)).map((j) => j.do === 'kudos' && j.on), [false]); const other = like(true, { item: 'itm_other', key: 'o' }); assert.equal(withJob([other], like(false)).length, 2);
  assert.deepEqual(withJob([like(true, { done: { kudos: shared.kudos } })], like(false)).length, 2, 'one that’s been has been');
  assert.deepEqual(withJob([say('a', 'x'), like(true)], unsay('wrd_a')).map((j) => j.do), ['kudos']); assert.deepEqual(withJob([say('a', 'x', { sent: true })], unsay('wrd_a')).map((j) => j.do), ['say', 'unsay'], 'it may have got there, though no answer came'); assert.deepEqual(withJob([], unsay('wrd_1')).length, 1);
  assert.deepEqual(withJob([like(true)], like(true)).length, 1, 'asked for twice');
});
test('what’s to go now: in order, not what can still be taken back, unless they’re leaving', () => {
  const all = [like(true, { done: { kudos: shared.kudos } }), say('a', 'x'), unsay('wrd_1')]; assert.deepEqual(sending(all, T).map((j) => j.do), ['say']); assert.deepEqual(sending(all, T + 9000).map((j) => j.do), ['say', 'unsay']); assert.deepEqual(sending(all, T, true).map((j) => j.do), ['say', 'unsay']);
});
test('each comes back from InFlite in its own way', () => { assert.deepEqual(doneWith({ kudos: shared.kudos }), { kudos: shared.kudos }); assert.deepEqual(doneWith({ words: [said] }), { count: 1 }); });
test('what couldn’t be is said, unless it’s what they wanted', () => {
  assert.equal(refusedSaid(like(true), { code: 'not_found', message: 'That isn’t here any more.' }), null); assert.equal(refusedSaid(unsay('wrd_1'), { code: 'not_found', message: 'That isn’t here any more.' }), null);
  assert.equal(refusedSaid(say('a', 'x'), { code: 'not_found', message: 'That isn’t here any more.' }), 'Your comment on “Hill repeats” wasn’t sent. It isn’t shared any more.');
  assert.equal(refusedSaid(say('a', 'x'), { code: 'cannot', message: 'There’s no room for more comments on this one.' }), 'Your comment on “Hill repeats” wasn’t sent. There’s no room for more comments on this one.'); assert.equal(refusedSaid(unsay('wrd_1'), { code: 'not_allowed', message: 'Only whoever wrote it can.' }), 'Only whoever wrote it can.');
});

/* ---- an outing, and the month ---- */
test('its figures are those it has, in what they read', () => {
  assert.deepEqual(figuresOf(shared), [['21 km', 'distance'], ['62 min', 'time'], ['640 m', 'climbing']]); assert.deepEqual(figuresOf({ minutes: 45, distance: 0, climb: 0 }), [['45 min', 'time']]); assert.deepEqual(figuresOf({ minutes: 45 }), [['45 min', 'time']]);
  units.value = miles; assert.deepEqual(figuresOf(shared).map(([v]) => v), ['13 miles', '62 min', '2,100 ft']);
});
test('the month has whoever said yes to it, furthest first, and you by "You"', () => {
  const row = (account: string, name: string, distance: number, minutes = 0, climb = 0, count = 0) => ({ account, name, distance, minutes, climb, count });
  assert.deepEqual(boardRows([row('a', 'Tom', 312_000, 760, 4100, 11), row('m', 'Maya', 0)], 'm'), [['Tom', '312 km', '12 h 40 min', '4,100 m'], ['You', 'Nothing yet', '', '']]);
  assert.deepEqual(boardRows([row('a', 'Tom', 0, 90, 0, 2)], 'm'), [['Tom', '0 km', '90 min', '0 m']], 'a pool, or a gym');
  const say = (...rows: Parameters<typeof boardSaid>[0]) => boardSaid(rows, 'm'); assert.equal(say(), 'Nobody’s been anywhere yet this month.'); assert.equal(say(row('m', 'Maya', 0)), 'Nobody’s been anywhere yet this month.'); assert.equal(say(row('m', 'Maya', 21_000, 62, 640, 1)), 'You’ve been 21 km.');
  assert.equal(say(row('a', 'Tom', 21_000, 62, 640, 1), row('m', 'Maya', 0)), 'Tom has been furthest, 21 km. Together it’s 21 km, in 1 outing.'); assert.equal(say(row('a', 'Tom', 312_000, 760, 4100, 11), row('m', 'Maya', 204_000, 545, 2300, 9)), 'Tom has been furthest, 312 km. Together it’s 516 km, in 20 outings.');
});

/* ---- bikes and shoes ---- */
test('a change to one sends all of it, or what isn’t sent is gone', () => {
  const g: Whole = { ...gear, cda: .32, crr: .004 }, sent = routes['gear.set'].body!.parse(wholeOf(g)); assert.deepEqual(sent, { kind: 'bike', name: 'Blue bike', weight: 8.2, cda: .32, crr: .004, usual: ['ride'], began: 4_200_000, look: gear.look });
  assert.deepEqual(Object.keys(wholeOf({ ...g, retired: '2026-12-01' })).includes('retired'), true); assert.equal(Object.keys(wholeOf(g)).includes('retired'), false);
  for (const k of Object.keys(Whole.shape).filter((k) => !['id', 'distance', 'count', 'last', 'due', 'retired'].includes(k))) assert.ok(k in sent, `${k} would be lost`);
});
test('what to look after says how far it’s been since', () => {
  const l = { id: 'chain', name: 'Chain', every: 3_000_000, done: 0 }; assert.deepEqual(lookSaid(l, 2_840_000), ['2,840 km since it was new', 'every 3,000 km']); assert.equal(lookSaid({ ...l, done: 1_000_000 }, 2_840_000)[0], '1,840 km since you last saw to it');
  assert.equal(lookShare(l, 1_500_000), .5); assert.equal(lookShare(l, 9_000_000), 1); assert.equal(lookShare({ ...l, done: 2e6 }, 1e6), 0, 'a ride was taken away since'); assert.equal(lookSaid({ ...l, done: 2e6 }, 1e6)[0], '0 km since you last saw to it');
  units.value = miles; assert.deepEqual(lookSaid(l, 2_840_000), ['1,765 miles since it was new', 'every 1,864 miles']);
});
test('what was seen to stays as long ago when how far it had been is put right', () => {
  const look = [{ id: 'chain', name: 'Chain', every: 3e6, done: 4e6 }, { id: 'tyres', name: 'Tyres', every: 5e6, done: 0 }]; assert.deepEqual(lookMoved(look, 0, 2e6).map((l) => l.done), [6e6, 0], 'one that’s never been seen to counts from new'); assert.deepEqual(lookMoved(look, 2e6, 1e6).map((l) => l.done), [3e6, 0]); assert.deepEqual(lookMoved(look, 5, 5), look);
});
test('what wears out is offered in round numbers of what they read', () => { assert.deepEqual(ideasFor('bike'), IDEAS.bike); units.value = miles; assert.deepEqual(ideasFor('bike').map((i) => lookSaid({ id: 'x', done: 0, ...i }, 0)[1]), ['every 1,900 miles', 'every 3,100 miles', 'every 1,200 miles', 'every 3,700 miles']); });
test('how often is typed in what they read', () => {
  assert.equal(everyMetres('3000'), 3_000_000); assert.equal(everyMetres('3,000'), 3_000_000); assert.equal(everyMetres('2.5'), 2500); assert.equal(everyMetres('0'), null); assert.equal(everyMetres(''), null); assert.equal(everyMetres('often'), null); assert.equal(everyMetres('0', true), 0); assert.equal(everyMetres('', true), 0, 'nothing, for how far it had been'); assert.equal(everyMetres('-3', true), null);
  units.value = miles; assert.equal(everyMetres('10'), 16_093); assert.equal(away(16_093), '10');
});
test('what it’s for, and what a new one’s for before anyone says', () => {
  assert.equal(sportsSaid(['ride']), 'For rides'); assert.equal(sportsSaid(['run', 'walk']), 'For runs and walks'); assert.equal(sportsSaid([]), ''); assert.deepEqual(firstFor('bike', []), ['ride']); assert.deepEqual(firstFor('bike', [gear]), [], 'another has them'); assert.deepEqual(firstFor('shoes', [gear]), ['run', 'walk']); assert.deepEqual(firstFor('shoes', [{ ...gear, usual: ['run'] }]), ['walk']); assert.deepEqual(firstFor('bike', [{ ...gear, retired: TODAY }]), ['ride']); assert.deepEqual(firstFor('other', []), []);
  assert.ok(IDEAS.bike.every((i) => i.every > 0)); assert.equal(onIt({ kind: 'bike', count: 141 }), '141 rides'); assert.equal(onIt({ kind: 'shoes', count: 1 }), '1 time out'); assert.equal(onIt({ kind: 'other', count: 0 }), 'Not used yet');
});

/* ---- goals ---- */
const aim = (x: Partial<Aim>): Aim => ({ kind: 'distance', sport: '', value: '100', per: 'week', by: '', ...x });
test('a goal is said as someone would say it', () => {
  assert.equal(goalSaid({ kind: 'ftp', value: 265, by: '2027-05-01' }, TODAY), '265 W by 1 May'); assert.equal(goalSaid({ kind: 'kilo', value: 3.5 }, TODAY), '3.5 W/kg'); assert.equal(goalSaid({ kind: 'distance', value: 100_000, per: 'week', sport: 'ride' }, TODAY), 'Ride 100 km a week'); assert.equal(goalSaid({ kind: 'distance', value: 100_000, per: 'month' }, TODAY), '100 km a month');
  assert.equal(goalSaid({ kind: 'time', value: 300, per: 'week' }, TODAY), '5 hours a week'); assert.equal(goalSaid({ kind: 'count', value: 3, per: 'week', sport: 'run' }, TODAY), '3 runs a week'); assert.equal(goalSaid({ kind: 'count', value: 1, per: 'week' }, TODAY), '1 activity a week'); assert.equal(goalSaid({ kind: 'climb', value: 50_000, per: 'year', sport: 'ride' }, TODAY), '50,000 m of climbing a year, on rides');
  assert.equal(goalSaid({ kind: 'distance', value: 500_000, by: '2027-01-31' }, TODAY), '500 km by 31 January'); units.value = miles; assert.equal(goalSaid({ kind: 'distance', value: 160_934, per: 'week' }, TODAY), '100 miles a week'); assert.equal(goalSaid({ kind: 'climb', value: 3048, per: 'month' }, TODAY), '10,000 ft of climbing a month');
});
test('how it’s going: what InFlite says, and when they’d be there', () => {
  assert.equal(goalWent(goal, TODAY), '15 watts to go. At this rate, 10 April.'); assert.equal(goalWent({ ...goal, expect: null }, TODAY), '15 watts to go.'); assert.equal(goalWent({ ...goal, reached: on(-1), say: 'You’ve done it.', share: 1 }, TODAY), 'You’ve done it. That was yesterday.'); assert.equal(goalWent({ ...goal, reached: on(-20), say: 'You’ve done it.', share: 1 }, TODAY), 'You’ve done it. That was on 2 December.');
  assert.equal(goalWent({ ...goal, expect: '2027-05-20' }, TODAY), '15 watts to go. At this rate, 20 May, which is after the day you chose.');
});
test('what’s typed is what’s sent, and back', () => {
  assert.deepEqual(bodyOf(aim({})), { kind: 'distance', value: 100_000, per: 'week' }); assert.deepEqual(bodyOf(aim({ sport: 'run', per: 'by', by: '2027-01-31' })), { kind: 'distance', sport: 'run', value: 100_000, by: '2027-01-31' }); assert.deepEqual(bodyOf(aim({ kind: 'time', value: '5' })), { kind: 'time', value: 300, per: 'week' }); assert.deepEqual(bodyOf(aim({ kind: 'time', value: '1.5' })).value, 90);
  assert.deepEqual(bodyOf(aim({ kind: 'ftp', value: '265', per: 'week', sport: 'ride', by: '2027-05-01' })), { kind: 'ftp', value: 265, by: '2027-05-01' }); assert.deepEqual(bodyOf(aim({ kind: 'kilo', value: '3,5' })), { kind: 'kilo', value: 3.5 }); assert.deepEqual(bodyOf(aim({ kind: 'climb', value: '1,500' })).value, 1500);
  for (const a of [aim({}), aim({ kind: 'time', value: '5' }), aim({ kind: 'climb', value: '1500', sport: 'ride' }), aim({ kind: 'count', value: '3' }), aim({ kind: 'kilo', value: '3.5', per: 'by' }), aim({ per: 'by', by: '2027-01-31' })]) { const b = bodyOf(a); assert.deepEqual(aimOf(b), a); assert.ok(routes['goals.set'].body!.safeParse(b).success); }
  units.value = miles; assert.equal(aimOf(bodyOf(aim({ value: '100' }))).value, '100'); assert.equal(aimOf(bodyOf(aim({ kind: 'climb', value: '10000' }))).value, '10000'); assert.equal(valueSaid('distance'), 'Miles'); assert.equal(valueSaid('climb'), 'Feet of climbing');
});
test('a goal that’s changed or put back is the same to the metre, but for what was changed', () => {
  const was = { kind: 'distance', sport: 'ride', value: 160_934, per: 'week' } as const; assert.equal(aimOf(was).value, '160.93'); assert.deepEqual(goalWhole(was), was); assert.deepEqual(bodyOf({ ...aimOf(was), per: 'month' }, was), { ...was, per: 'month' }); assert.equal(bodyOf({ ...aimOf(was), value: '170' }, was).value, 170_000); assert.equal(bodyOf({ ...aimOf(was), kind: 'climb' }, was).value, 161, 'the same figure of something else'); assert.deepEqual(goalWhole(goal), { kind: 'ftp', sport: 'ride', value: 265, by: '2027-05-01' });
});
test('one that couldn’t be is said under the field it’s about', () => {
  const no = (x: Partial<Aim>) => goalWrong(aim(x), TODAY); assert.equal(no({}), null); assert.deepEqual(no({ value: '' }), { field: 'value', say: 'Say how many.' }); assert.equal(no({ kind: 'ftp', value: '' })!.say, 'Say how many watts.'); assert.equal(no({ value: '0' })!.field, 'value'); assert.equal(no({ value: 'lots' })!.field, 'value'); assert.equal(no({ kind: 'ftp', value: '900' })!.say, 'FTP is usually between 50 and 600 W.'); assert.equal(no({ kind: 'kilo', value: '12' })!.say, 'Watts a kilo are usually between 0.5 and 10.');
  assert.deepEqual(no({ per: 'by', by: '' }), { field: 'by', say: 'Choose the day.' }); assert.equal(no({ per: 'by', by: on(-1) })!.field, 'by'); assert.equal(no({ kind: 'ftp', value: '265', per: 'by', by: '' }), null, 'no day is a fine one for this');
  const far = { field: 'by', say: 'That’s more than ten years away. Choose a sooner day.' }; for (const x of [{ per: 'by' as const }, { kind: 'ftp' as const, value: '265', per: 'by' as const }]) { assert.equal(no({ ...x, by: on(3653) }), null, 'ten years is as far as InFlite takes'); assert.deepEqual(no({ ...x, by: on(3654) }), far); assert.deepEqual(no({ ...x, by: '12027-01-01' }), far, 'a year with a figure too many'); }
  assert.equal(goalWrong(aim({ per: 'by', by: on(3654) }), TODAY, on(3654)), null, 'the day it had stands');
  assert.equal(no({ kind: 'count', value: '2.5' })!.say, 'That needs to be a whole number.'); assert.equal(no({ kind: 'count', value: '101' })!.field, 'value');
});
test('what Settings changes is what the contract knows', () => { for (const s of [{ maps: 'now' }, { maps: 'ask' }, { ask: false }]) assert.ok(FitSettings.partial().safeParse(s).success); });
