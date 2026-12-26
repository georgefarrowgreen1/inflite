// What an event in Astra says of itself: when it is, who's where in it, and what's offered for making one.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { AstraEntry, AstraEvent, AstraStanding } from '@inflite/contract';
import { championship, eligibleCourse, formats } from '@inflite/astra/rules/race-rules.js';
import * as w from '../src/screens/astra/event-words.ts';

const Z = 'Europe/London', NOW = Date.parse('2026-12-22T09:00:00Z'), MIN = 6e4, HOUR = 60 * MIN, DAY = 24 * HOUR;
const ev = (over: Partial<AstraEvent> = {}): AstraEvent => ({ id: 'ast_1', title: 'Sunday hill', kind: 'hill', course: 'summit8', starts: new Date(NOW + 2 * DAY).toISOString(), space: null, host: { account: 'acc_maya', name: 'Maya Lind' }, mine: false, entered: null, riders: 3, ...over });
const row = (account: string, over: Partial<AstraEntry> = {}): AstraEntry => ({ account, name: account[0]!.toUpperCase() + account.slice(1), me: account === 'maya', team: 1, metres: 0, finish: null, sensor: null, ruling: null, captain: false, ...over });

test('every kind can be made, on courses core will take, and those on laps offer none', () => {
  assert.deepEqual([...w.CHOICES].sort(), Object.keys(formats).sort());
  for (const k of w.CHOICES) { const all = w.coursesFor(k); assert.ok(all.every((c) => eligibleCourse(k, c.id))); assert.equal(all.length === 0, ['crit', 'track', 'series'].includes(k), k); }
  assert.equal(w.coursesFor('hill').length, 9); assert.equal(championship.length, 4);
});
test('it’s before, soon, on, then over: when half a day has gone, or everyone’s finished', () => {
  const at = (ms: number, over = {}, rows?: AstraEntry[]) => w.stageOf(ev({ starts: new Date(NOW + ms).toISOString(), ...over }), NOW, rows), done = [row('maya', { finish: 1 })];
  assert.deepEqual([at(31 * MIN), at(30 * MIN), at(0), at(-12 * HOUR), at(-HOUR, {}, done), at(HOUR, {}, done), at(-HOUR, { kind: 'group' }, done), at(-HOUR, {}, [])], ['before', 'soon', 'on', 'over', 'over', 'before', 'on', 'on']);
  assert.equal(w.mayJoin(ev({ starts: new Date(NOW - 11 * HOUR).toISOString() }), NOW), true); assert.equal(w.mayJoin(ev({ starts: new Date(NOW - 12 * HOUR).toISOString() }), NOW), false);
});
test('when it is, in words', () => {
  const said = (ms: number, stage: w.Stage = 'before') => w.whenSaid(ev({ starts: new Date(NOW + ms).toISOString() }), stage, NOW, Z);
  assert.equal(said(2 * DAY), 'Thursday 24 December, 09:00 (in 2 days)'); assert.equal(said(DAY), 'Tomorrow, 09:00'); assert.equal(said(25 * MIN, 'soon'), 'Today, 09:25 (in 25 min)'); assert.equal(said(3 * HOUR), 'Today, 12:00 (in 3 hours)');
  assert.equal(said(-HOUR, 'on'), 'On now. It started at 08:00'); assert.equal(said(-10 * HOUR, 'on'), 'On now. It started at 23:00 yesterday'); assert.equal(said(-DAY, 'over'), 'Yesterday, 09:00');
  assert.equal(w.whenShort(ev(), NOW, Z), 'Thursday, 09:00'); assert.equal(w.whenShort(ev({ starts: new Date(NOW).toISOString() }), NOW, Z), 'On now');
});
test('a new one is on Sunday at ten, is called what it is, and can’t be in the past or after 60 days', () => {
  assert.deepEqual(w.firstWhen(NOW, Z), { day: '2026-12-27', time: '10:00' }); assert.deepEqual(w.firstWhen(Date.parse('2026-12-27T09:00:00Z'), Z), { day: '2027-01-03', time: '10:00' });
  assert.equal(w.nameFor('hill', '2026-12-27'), 'Sunday hill climb'); assert.equal(w.whenWrong('2026-12-27', '10:00', NOW, Z), ''); assert.match(w.whenWrong('2026-12-22', '08:00', NOW, Z), /has passed/); assert.match(w.whenWrong('2027-03-01', '10:00', NOW, Z), /next 60 days/); assert.match(w.whenWrong('', '10:00', NOW, Z), /Choose a day/);
});
test('theirs come first, a championship is one line at its next round, and it isn’t among those that have been until its last', () => {
  const four = championship.map((r, i) => ev({ id: `s${i}`, kind: r.kind as AstraEvent['kind'], course: r.course, series: 's0', round: i, starts: new Date(NOW + (i - 1) * DAY).toISOString(), entered: 1 })), open = ev({ id: 'o' }), mine = ev({ id: 'm', mine: true });
  const p = w.parted([...four.slice(1), open, mine], [four[0]!, ev({ id: 'old' })], NOW); assert.deepEqual([p.yours, p.open, p.been].map((l) => l.map((x) => x.e.id)), [['s1', 'm'], ['o'], ['old']]); assert.equal(p.yours[0]!.round, 2);
  assert.deepEqual(w.parted([], four, NOW + 9 * DAY).been.map((x) => [x.e.id, x.round]), [['s3', 4]]);
  assert.equal(w.detailOf({ e: ev({ space: 'spc_f' }) }, () => 'Family'), 'Hill climb · Solara, Ember Mesa · with Family'); assert.equal(w.detailOf({ e: ev() }, () => undefined), 'Hill climb · Solara, Ember Mesa · from Maya Lind'); assert.equal(w.detailOf(p.yours[0]!, () => undefined), 'Championship, round 2 of 4: criterium · Harbour circuit · from Maya Lind');
});
test('how many are in it', () => { assert.deepEqual([w.ridersSaid(ev({ riders: 1, entered: 1 })), w.ridersSaid(ev({ riders: 0 })), w.ridersSaid(ev({ riders: 4 })), w.ridersSaid(ev({ riders: 1 }), true)], ['Only you so far', 'Nobody yet', '4 riding', '1 rider']); });
test('clocks and gaps', () => { assert.deepEqual([w.clock(2530300), w.clock(3730300), w.clock(59960), w.gapSaid(4200), w.gapSaid(64200), w.gapSaid(59970)], ['42:10.3', '1:02:10.3', '1:00.0', '+4.2 s', '+1:04.2', '+1:00.0']); });
test('while it’s on they’re placed by how far they are, and one who hasn’t set off has no place', () => {
  const r = w.ranked(ev(), [row('tom', { metres: 5200, sensor: true }), row('maya', { metres: 5100, sensor: true }), row('ada')], 'on'); assert.deepEqual(r.map((x) => [x.place, x.gap]), [[1, '5.2 km'], [2, '5.1 km'], [null, 'Not off yet']]);
});
test('results: gaps to the first, two who tie share a place, and what doesn’t count says why', () => {
  const r = w.ranked(ev(), [row('tom', { finish: 1000_000, sensor: true }), row('maya', { finish: 1000_000, sensor: true }), row('ada', { finish: 1004_200, sensor: true }), row('sam', { finish: 900_000, sensor: false }), row('lee', { finish: 950_000, sensor: true, ruling: 'course' }), row('kit', { metres: 400 })], 'over');
  assert.deepEqual(r.map((x) => [x.place, x.gap, x.note]), [[1, '16:40.0', undefined], [1, '16:40.0', undefined], [3, '+4.2 s', undefined], [null, '15:00.0', 'Sensor not seen'], [null, '15:50.0', 'Doesn’t count: left the course'], [null, 'Didn’t finish', undefined]]);
});
test('a group ride has no places and no finish', () => { assert.deepEqual(w.ranked(ev({ kind: 'group' }), [row('tom', { metres: 5200 }), row('ada')], 'over').map((x) => [x.place, x.gap]), [[null, '5.2 km'], [null, 'Didn’t ride']]); });
test('a team goes by its second rider, and one with one rider needs another', () => {
  const t = w.teams('team', [row('tom', { team: 2, finish: 100_000 }), row('maya', { finish: 101_000 }), row('ada', { finish: 103_000 }), row('sam', { team: 2, finish: 104_500 })]); assert.deepEqual(t.map((x) => [x.name, x.place, x.gap, x.colour]), [['Blue team', 1, '1:43.0', 'blue'], ['Orange team', 2, '+1.5 s', 'amber']]);
  assert.equal(w.teams('relay', [row('maya')])[0]!.note, 'Needs a second rider');
});
test('a championship says who leads, who’s the best sprinter and who climbs best', () => {
  const s = (account: string, rank: number, points: number, change = 0): AstraStanding => ({ account, name: account, me: false, team: 1, rank, points, wins: 0, starts: 1, division: 'Club', change }); const t = w.tableOf([s('tom', 1, 35, 1), s('maya', 2, 32), s('ada', 3, 1)], ['tom'], ['maya']);
  assert.deepEqual(t.map((x) => [x.colour, x.note, x.gap]), [['amber', 'Leader · Best sprinter · Blue team · Club, gone up', '35 points'], ['red', 'Best climber · Blue team · Club', '32 points'], [undefined, 'Blue team · Club', '1 point']]);
});
test('in a relay it’s the teams that are placed, and each rider’s time is their own half’s', () => {
  const r = w.ranked(ev({ kind: 'relay', course: 'lake' }), [row('tom', { team: 2, finish: 900_000 }), row('maya', { finish: 950_000 }), row('ada', { team: 2, finish: 1700_000 }), row('sam', { metres: 4200 })], 'on'); assert.deepEqual(r.map((x) => [x.place, x.gap]), [[null, '15:00.0'], [null, '15:50.0'], [null, '13:20.0'], [null, '4.2 km']]);
});
test('leaving says what would be lost, and nothing when nothing would', () => {
  const me = { metres: 0, captain: false }, four = { series: 's0' }; assert.equal(w.leavingSaid({}, me, false), ''); assert.equal(w.leavingSaid({}, me, true), ''); assert.equal(w.leavingSaid(four, me, false), '');
  assert.equal(w.leavingSaid({}, { ...me, metres: 900 }, true), 'What you’ve ridden goes too, and you won’t be in the results.'); assert.equal(w.leavingSaid(four, me, true), 'You’d leave all four rounds. What you’ve ridden goes too, and you won’t be in the results.'); assert.match(w.leavingSaid(four, { ...me, captain: true }, false), /^You’d leave all four rounds. You’re your team’s captain/);
});
test('cancelling counts whoever still has some of it to ride', () => {
  const all = [row('maya', { finish: 9 }), row('tom', { finish: 8 }), row('ada')], said = (e: { series?: string }, rows: AstraEntry[], begun: boolean, last: boolean) => w.cancellingSaid(e, rows, begun, last);
  assert.equal(said({}, all, true, true), '1 person will be told. This can’t be undone.'); assert.equal(said({}, [row('maya', { metres: 40 })], true, true), 'What’s been ridden goes too. Nobody else is in it. This can’t be undone.'); assert.equal(said({}, all.slice(0, 2), true, true), 'Everyone else has finished, so nobody will be told. This can’t be undone.');
  assert.equal(said({ series: 's0' }, all, true, false), 'All four rounds go. What’s been ridden goes too. 2 people will be told. This can’t be undone.');
});
test('a relay says who goes when', () => {
  const me = row('maya', { me: true }), ada = row('ada', { name: 'Ada Marsh' }); assert.equal(w.relaySaid('waiting', [ada, me]), 'You’re second. Ada goes first.'); assert.equal(w.relaySaid('second', [ada, me]), 'Ada has finished, so it’s your turn.'); assert.equal(w.relaySaid('first', [me, ada]), 'You go first, then Ada.'); assert.match(w.relaySaid('first', [me]), /Someone has to join/); assert.equal(w.relaySaid('first', [{ ...me, finish: 9 }, row('rider_1', { name: 'Another rider' })]), 'Your half’s done. It’s the other rider’s turn.');
});
