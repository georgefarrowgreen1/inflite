// What Fitness works out for itself: the week, what's to come, moving a session, form in words, and lines on a map.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { badStart, besideOf, betterTime, daysFor, daysOf, firstSlot, formSaid, fromHash, missed, mondayOf, outThen, paceOf, reasonOf, saidOf, signed, stateSaid, sumsOf, takenIn, toFive, toHash, trainers, weekName, weeksOf, type Session, type Week } from '../src/screens/fitness/week.ts';
import { decode, drawn, encode, evenly, keepable, lineSaid, longest, metresFrom, type Line } from '../src/screens/fitness/route.ts';
import { lengthName } from '../src/parts/words.ts';

const ZONE = 'Europe/London', TODAY = '2026-12-16', NOW = Date.parse('2026-12-16T12:00:00Z'); let n = 0;
const act = (title: string, starts: string, data: object = {}, more: object = {}) => ({ id: `a${++n}`, type: 'activity', title, space: 'me', by: 'x', at: starts, version: 1, starts, links: [], source: 'inflite', readonly: false, data: { sport: 'ride', planned: false, done: false, ...data }, ...more }) as unknown as Session;
const week = (all: Session[]): Week => ({ from: '2026-12-14', days: [{ date: '2026-12-14', planned: all.filter((i) => i.data.planned), done: all.filter((i) => !i.data.planned) }], goal: null, load: null, weeks: [], form: null, plan: null }) as unknown as Week;

test('a week begins on Monday and is called what people call it', () => {
  assert.equal(mondayOf('2026-12-20'), '2026-12-14'); assert.equal(mondayOf('2026-12-14'), '2026-12-14');
  assert.deepEqual(['2026-12-14', '2026-12-07', '2026-12-21'].map((d) => weekName(d, TODAY)), ['This week', 'Last week', 'Next week']); assert.match(weekName('2026-11-02', TODAY), /^2 to 8 November/);
});
test('each session is on the day it’s on now, and one that was done is said once', () => {
  const plan = act('Tempo ride', '2026-12-15T17:30:00Z', { planned: true, minutes: 60, load: 50 }), did = act('Evening ride', '2026-12-15T17:40:00Z', { minutes: 64, load: 55 }), run = act('Easy run', '2026-12-17T12:00:00Z', { planned: true, sport: 'run', minutes: 40, load: 30 }), lost = act('Long ride', '2026-12-14T09:00:00Z', { planned: true, minutes: 180, load: 120 });
  const days = daysOf(week([plan, did, run, lost]), ZONE); assert.deepEqual(days.map((d) => [d.planned.length, d.done.length]), [[1, 0], [0, 1], [0, 0], [1, 0], [0, 0], [0, 0], [0, 0]]); assert.equal(days[1]!.done[0]!.was, plan); assert.equal(missed(lost, ZONE, TODAY, NOW), true); assert.equal(missed(run, ZONE, TODAY, NOW), false);
  assert.deepEqual(sumsOf(days, ZONE, TODAY, NOW), { done: { minutes: 64, load: 55, count: 1 }, left: { minutes: 40, load: 30, count: 1 } }, 'the one missed is in neither');
  assert.deepEqual([saidOf(180, 75, lengthName), saidOf(0, 40, lengthName), saidOf(60, 0, lengthName), saidOf(0, 0, lengthName)], [`${lengthName(180)} done, ${lengthName(75)} to come`, `${lengthName(40)} to come`, `${lengthName(60)} done`, 'Nothing yet']);
});
test('two planned and one done leaves one planned, and another sport doesn’t stand for it', () => {
  const a = act('Hills', '2026-12-15T09:00:00Z', { planned: true }), b = act('Spin', '2026-12-15T17:00:00Z', { planned: true }), run = act('Run', '2026-12-15T12:00:00Z', { sport: 'run' }), ride = act('Ride', '2026-12-15T13:00:00Z');
  const day = daysOf(week([a, b, run, ride]), ZONE)[1]!; assert.deepEqual(day.planned, [b]); assert.deepEqual(day.done.map((d) => d.was?.title), [undefined, 'Hills']);
});
test('the reason is why it moved, or what it’s for', () => {
  assert.equal(reasonOf(act('x', '2026-12-17T09:00:00Z', { planned: true, notes: 'Three efforts of ten minutes.\nRest well.' })), 'Three efforts of ten minutes.');
  assert.equal(reasonOf(act('x', '2026-12-17T09:00:00Z', {}, { because: { kind: 'rule', title: 'Moved from 17:30', text: 'Rain at 17:30', at: '2026-12-16T09:00:00Z' } })), 'Moved from 17:30. Rain at 17:30.'); assert.equal(reasonOf(act('x', '2026-12-17T09:00:00Z')), '');
});
test('speed and pace only from numbers that are there', () => {
  assert.deepEqual(paceOf(act('x', '2026-12-15T09:00:00Z', { distance: 48_000, minutes: 120 })), ['Speed', '24.0 km/h']); assert.deepEqual(paceOf(act('x', '2026-12-15T09:00:00Z', { sport: 'run', distance: 10_000, minutes: 52.5 })), ['Pace', '5:15 a km']);
  assert.equal(paceOf(act('x', '2026-12-15T09:00:00Z', { minutes: 60 })), null); assert.equal(paceOf(act('x', '2026-12-15T09:00:00Z', { sport: 'strength', distance: 0, minutes: 60 })), null);
});
test('form in words, at its edges', () => { assert.deepEqual([16, 15, -9, -10, -29, -30].map((x) => formSaid(x).word), ['Fresh', 'Steady', 'Steady', 'Building', 'Building', 'Overdoing it']); assert.deepEqual([3, 0, -7].map(signed), ['+3', '0', '−7']); });
test('the weeks as a chart, and one beside the ones like it', () => {
  const pts = weeksOf({ weeks: [{ from: '2026-12-07', minutes: 90, distance: 30_000, climb: 0, load: 40, count: 2 }, { from: '2026-12-14', minutes: 0, distance: 0, climb: 0, load: 0, count: 0 }] }, 'minutes', TODAY); assert.deepEqual(pts.map((p) => [p.at, p.value, p.said.includes('2 activities')]), [['Last week', 1.5, true], ['This week', 0, false]]);
  const old = [30, 40, 50].map((km, i) => act(`Ride ${i}`, `2026-12-0${i + 1}T09:00:00Z`, { distance: km * 1000 })), mine = act('Big one', '2026-12-13T09:00:00Z', { distance: 60_000 }), r = besideOf(mine, [...old, mine, act('Run', '2026-12-04T09:00:00Z', { sport: 'run', distance: 5000 })], ZONE, TODAY)!;
  assert.equal(r.points.length, 4); assert.equal(r.points[3]!.value, 60); assert.equal(r.summary, '50% further than your last 3 rides, on average'); assert.equal(besideOf(mine, old.slice(0, 1), ZONE, TODAY), null);
  assert.equal(besideOf(act('Same', '2026-12-13T09:00:00Z', { distance: 40_500 }), old, ZONE, TODAY)!.summary, 'About as far as your last 3 rides, on average');
});
test('where a session can go: the first generation’s plan has one a day, and no time that has passed', () => {
  const own = act('x', '2026-12-18T09:00:00Z', { planned: true }, { source: 'gen1-fitness' }); assert.deepEqual(takenIn([own, act('y', '2026-12-22T09:00:00Z', { planned: true }, { source: 'gen1-fitness' }), act('z', '2026-12-19T09:00:00Z', { planned: true }), act('w', '2026-12-20T09:00:00Z', {}, { source: 'gen1-fitness' })], own.id, ZONE), ['2026-12-22'], 'next week’s as well, but not its own, one of ours, or one that was ridden'); assert.deepEqual(daysFor(own, TODAY, ['2026-12-17']).map((d) => d.value), ['2026-12-16', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22']); assert.equal(daysFor(act('x', '2026-12-18T09:00:00Z'), TODAY, ['2026-12-17']).length, 28);
  assert.deepEqual(['18:18', '18:43', '23:59', '09:00', ''].map(toFive), ['18:20', '18:45', '23:55', '09:00', '']);
  assert.match(badStart(TODAY, '09:00', ZONE, NOW)!, /passed/); assert.equal(badStart(TODAY, '18:00', ZONE, NOW), null); assert.match(badStart(TODAY, '', ZONE, NOW)!, /Choose a time/);
  assert.deepEqual(firstSlot(act('x', '2026-12-14T08:00:00Z', { planned: true }), daysFor(own, TODAY, []), ZONE, NOW), { day: TODAY, time: '13:00' }, 'one that was missed opens on the next hour');
});
test('the weather then, and a better time only when it’s clearly better', () => {
  const hours = Array.from({ length: 24 }, (_, h) => ({ at: `2026-12-17T${String(h).padStart(2, '0')}:00:00.000Z`, time: `${String(h).padStart(2, '0')}:00`, temp: h < 10 ? -2 : 8, feels: 5, rain: h >= 14 && h < 19, mm: h >= 14 && h < 19 ? 1.5 : 0, chance: 0, wind: 12, gust: 14, words: '', light: true })) as unknown as Parameters<typeof outThen>[0];
  assert.equal(outThen(hours, Date.parse('2026-12-17T11:00:00Z'), 60)!.say, 'Dry, 8°, wind up to 12 km/h'); assert.match(outThen(hours, Date.parse('2026-12-17T09:30:00Z'), 60)!.say, /−2 to 8°/); assert.match(outThen(hours, Date.parse('2026-12-17T13:00:00Z'), 120)!.say, /^Rain from 14:00/); assert.equal(outThen(hours, Date.parse('2026-12-19T09:00:00Z'), 60), null);
  assert.equal(betterTime(hours, '2026-12-17', '17:00', 60, ZONE, NOW)!.time, '19:00', 'the nearest dry hour'); assert.equal(betterTime(hours, '2026-12-17', '11:00', 60, ZONE, NOW), null);
});
test('what brings it in, and what’s wrong with it', () => {
  const c = (id: string, state: string, more = {}) => ({ id, name: id, kind: 'rides', state, reads: ['activity'], ...more }) as unknown as Parameters<typeof stateSaid>[0], r = trainers([c('a', 'on'), c('b', 'off'), c('m', 'on', { reads: ['message'] }), c('s', 'soon'), c('o', 'signed-out')]); assert.deepEqual([r.on.map((x) => x.id), r.off.map((x) => x.id)], [['a', 'o'], ['b']]);
  assert.equal(stateSaid(c('o', 'signed-out'), NOW, ZONE).wrong, true); assert.match(stateSaid(c('a', 'on', { lastSync: '2026-12-16T11:00:00Z' }), NOW, ZONE).say, /^Read at 11:00$/); assert.match(stateSaid(c('a', 'on'), NOW, ZONE).say, /first read/);
});
test('the first generation’s addresses go there and back', () => {
  for (const [rest, hash] of [['today', '#today'], ['act/s:12~3', '#act=s%3A12~3'], ['routes', '#routes']] as const) { assert.equal(toHash(rest), hash); assert.equal(toHash(decodeURIComponent(fromHash(hash).slice(9))), hash); } assert.equal(fromHash(''), '/fitness/today'); assert.equal(toHash(''), '#today'); assert.equal(fromHash('#act=%'), '/fitness/act/%25');
});
test('a line is kept in a few characters, comes back, and is drawn to scale', () => {
  assert.equal(encode([[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]), '_p~iF~ps|U_ulLnnqC_mqNvxq`@'); const line: Line = [[51.23, -.33], [51.3, -.2], [51.23, -.33]]; assert.deepEqual(decode(encode(line)), line); assert.deepEqual(decode('not a line \u0001'), []); assert.deepEqual(decode(''), []);
  const d = drawn(line)!; assert.equal(d.to, undefined, 'a loop has one end'); assert.ok(d.h >= 220 && d.h <= 420); assert.ok(drawn(line.slice(0, 2))!.to); assert.equal(drawn([[1, 1]]), null); assert.match(lineSaid(line, 48_000, 610), /^A loop of 48 km with 610 m of climbing, out to the north-east$/); assert.doesNotMatch(drawn([[1, 1], [1, 1]])!.d, /NaN/);
  const long: Line = Array.from({ length: 90_000 }, (_, i) => [51 + Math.sin(i) / 9, i / 1e4]), s = keepable(long); assert.ok(s.length <= 190_000); assert.deepEqual(decode(s).at(-1), long.at(-1)!.map((x) => Math.round(x * 1e5) / 1e5));
});
test('heights are even along the way, and a distance is only a distance', () => {
  assert.deepEqual(evenly([[0, 0], [0, 1], [0, 4]], [0, 10, 40], 5), [0, 10, 20, 30, 40]); assert.equal(evenly([[0, 0], [0, 1]], [1, 2], 500).length, 500); assert.deepEqual([' 48 km', '30.5', '0', '301', 'ten', '4e2', '0.5', '20 miles'].map(metresFrom), [48_000, 30_500, null, null, null, null, null, 32_187]); assert.equal(longest(), 300);
});
