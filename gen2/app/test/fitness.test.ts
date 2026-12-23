// What Fitness works out for itself: the week, what's to come, moving a session, form in words, and lines on a map.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { badStart, besideOf, betterTime, daysFor, daysOf, firstSlot, formSaid, fromHash, missed, mondayOf, outThen, paceOf, reasonOf, saidOf, signed, stateSaid, sumsOf, takenIn, toFive, toHash, trainers, weekName, weeksOf, type Session, type Week } from '../src/screens/fitness/week.ts';
import { askedDay, asNow, bestSaid, briefSaid, clashOf, comingSaid, eating, fitsSaid, hardSaid, headSaid, kilojoules, lateOf, lightSaid, linesOf, markOf, matchSaid, monthLoad, movedSaid, nextSaid, nightSaid, placed, planWeeks, sendSaid, sizeSaid, spotsOf, stoppedOf, strengthAfter, stripOf, swapOf, todayOf, weekAfter, weekDetail, weekSums, weeksChart, zoneMinutes, type Planned, type Spot } from '../src/screens/fitness/week.ts';
import type { Fitness } from '@inflite/contract'; import { answers, brief, session as asked, settings, workout } from './fit-answers.ts';
import { decode, encode, evenly, keepable, type Line } from '@inflite/fit/route/line.ts'; import { drawn, lineSaid, longest, metresFrom } from '../src/screens/fitness/route.ts';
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
  const long: Line = Array.from({ length: 90_000 }, (_, i) => [51 + Math.sin(i / 3000) / 9 + (i * 7919 % 13) * 2e-5, i / 3e4]), s = keepable(long); assert.ok(s.length <= 190_000); assert.deepEqual(decode(s).at(-1), long.at(-1)!.map((x) => Math.round(x * 1e5) / 1e5));
});
test('heights are even along the way, and a distance is only a distance', () => {
  assert.deepEqual(evenly([[0, 0], [0, 1], [0, 4]], [0, 10, 40], 5), [0, 10, 20, 30, 40]); assert.equal(evenly([[0, 0], [0, 1]], [1, 2], 500).length, 500); assert.deepEqual([' 48 km', '30.5', '0', '301', 'ten', '4e2', '0.5', '20 miles'].map(metresFrom), [48_000, 30_500, null, null, null, null, null, 32_187]); assert.equal(longest(), 300);
});

/* ---- sessions with their workouts ---- */
const ses = (id: string, day: string, over: Partial<Planned> = {}, is: Partial<Planned['is']> = {}): Planned => ({ ...asked, id, day, starts: null, state: 'planned', activity: null, went: null, by: 'plan', held: false, eased: null, ...over, is: { minutes: 60, load: 50, intensity: .7, hard: false, ...is }, workout: { ...workout, name: 'Easy spin', kind: 'Endurance', ...over.workout } });
const itemOf = (s: Planned, data: object = {}): Session => ({ ...act(s.workout.name, '', { sport: s.sport, planned: true, minutes: s.is.minutes, load: s.is.load, ...data }), id: s.id, ...(s.starts ? { starts: s.starts } : { starts: undefined, allDay: s.day }) }) as unknown as Session;
const full = (sessions: Planned[], done: Session[] = [], items = sessions.map((s) => itemOf(s))) => ({ from: '2026-12-14', days: Array.from({ length: 7 }, (_, n) => `2026-12-${14 + n}`).map((date) => ({ date, planned: items.filter((i) => i.allDay === date || i.starts?.startsWith(date)), done: done.filter((i) => i.starts?.startsWith(date)), sessions: sessions.filter((s) => s.day === date) })) }) as unknown as Week;
const named = (name: string) => ({ workout: { ...workout, name } });

test('a day has each thing once: what was done stands for what was planned, and the rest says what became of it', () => {
  const did = act('Lunch ride', '2026-12-14T12:00:00Z', { minutes: 70, load: 55 }), a = ses('s1', '2026-12-14', { state: 'done', activity: did.id }), lost = ses('s2', '2026-12-15', { state: 'missed' }), now = ses('s3', '2026-12-16'), off = ses('s4', '2026-12-17', { state: 'skipped' }), told = ses('s5', '2026-12-15', { state: 'done', sport: 'strength' });
  const days = linesOf(full([a, lost, now, off, told], [did]), ZONE, TODAY); assert.deepEqual(days.map((d) => d.lines.map((l) => [l.id, l.state])), [[[did.id, 'done']], [['s2', 'missed'], ['s5', 'done']], [['s3', 'ahead']], [['s4', 'skipped']], [], [], []]); assert.equal(days[0]!.lines[0]!.it?.id, 's1', 'and says what it was done for');
  assert.deepEqual(weekSums(days), { done: { minutes: 130, load: 105, count: 2 }, left: { minutes: 60, load: 50, count: 1 }, asked: { minutes: 300, load: 250, count: 5 }, kept: 2 });
  assert.deepEqual(weekSums(linesOf(full([]), ZONE, TODAY)), { done: { minutes: 0, load: 0, count: 0 }, left: { minutes: 0, load: 0, count: 0 }, asked: { minutes: 0, load: 0, count: 0 }, kept: 0 });
});
test('one moved on this device a moment ago is on its new day, whatever InFlite last said', () => {
  const s = ses('s1', '2026-12-16'), w = full([s], [], [itemOf(ses('s1', '2026-12-18'))]); assert.deepEqual(linesOf(w, ZONE, TODAY).map((d) => d.lines.length), [0, 0, 0, 0, 1, 0, 0]); assert.equal(linesOf(w, ZONE, TODAY)[4]!.lines[0]!.it?.workout.name, 'Easy spin');
});
test('the week’s cells say each day whole, and a race by its name', () => {
  const did = act('Lunch ride', '2026-12-14T12:00:00Z', { minutes: 70, load: 55 }), cells = stripOf(linesOf(full([ses('s1', '2026-12-14', { activity: did.id, state: 'done' }), ses('s2', '2026-12-15', { state: 'missed' }), ses('s3', '2026-12-16')], [did]), ZONE, TODAY), TODAY, { name: 'Spring sportive', day: '2026-12-20' }, (d) => `/x?day=${d}`);
  assert.deepEqual(cells.map((c) => [c.name, c.planned, c.done]), [['Mon', 60, 70], ['Tue', 60, 0], ['Wed', 60, 0], ['Thu', 0, 0], ['Fri', 0, 0], ['Sat', 0, 0], ['Sun', 0, 0]]);
  assert.deepEqual([0, 1, 2, 3, 6].map((i) => cells[i]!.said), ['Monday 14 December, Lunch ride, 1 h 10 min done', 'Tuesday 15 December, Easy spin, 1 h, not done', 'Wednesday 16 December, Easy spin, 1 h planned', 'Thursday 17 December, nothing planned', 'Sunday 20 December, Spring sportive']); assert.equal(cells[6]!.word, 'Race'); assert.equal(cells[0]!.href, '/x?day=2026-12-14');
});
test('today is a session, what was done, a day of rest, or nothing planned at all', () => {
  const f = (over: object, plan: object = { is: 'rhythm', since: '2026-12-01' }) => ({ next: null, today: { day: TODAY, session: null, done: [], night: null, check: null, ready: null, best: null, ...over }, settings: { ...settings, plan } }) as unknown as Fitness, is = (x: Fitness, changes: Parameters<typeof asNow>[2]) => todayOf(asNow(x, [], changes, ZONE, TODAY)), none = new Map(), s = ses('s1', TODAY, { starts: `${TODAY}T17:00:00Z` });
  assert.deepEqual(is(f({ session: s }), none), { is: 'session', session: s }); assert.deepEqual(is(f({}), none), { is: 'rest' }); assert.deepEqual(is(f({}, { is: 'none' }), none), { is: 'open' });
  assert.deepEqual(is(f({ session: { ...s, state: 'done', activity: 'a9' }, done: ['a9'] }), none), { is: 'done', session: { ...s, state: 'done', activity: 'a9' }, at: 'a9' }); assert.deepEqual(is(f({ done: ['a8'] }), none), { is: 'done', session: null, at: 'a8' }); assert.equal(is(f({ session: { ...s, state: 'skipped' } }), none).is, 'skipped');
  assert.equal(is(f({ session: s }), new Map([['s1', { item: null }]])).is, 'rest', 'taken out on this device'); assert.equal(is(f({ session: s }), new Map([['s1', { item: itemOf(ses('s1', '2026-12-17')) }]])).is, 'rest', 'or moved');
  const later = is(f({ session: s }), new Map([['s1', { item: itemOf({ ...s, starts: `${TODAY}T19:00:00Z` }) }]])); assert.equal(later.is === 'session' && later.session.starts, `${TODAY}T19:00:00Z`);
});
test('today is as this device has it: what’s been put there, taken out or ticked off here, and nothing said of another day', () => {
  const s = ses('s1', TODAY), two = ses('s2', TODAY, { sport: 'run' }), next = ses('s3', '2026-12-17'), last = ses('s4', '2026-12-19'), night = { day: TODAY }, at = (x: Planned, day: string, data: object = {}) => [x.id, { item: itemOf({ ...x, day }, data) }] as const, none = new Map<string, { item: null }>();
  const f = (over: object = {}, more: object = {}) => ({ settings, next, today: { day: TODAY, session: s, done: [], night, check: null, ready: { word: 'Ready' }, best: { from: `${TODAY}T16:00:00Z` }, ...over }, ...more }) as unknown as Fitness, now = (x: Fitness, changes: Parameters<typeof asNow>[2], today = TODAY, all = [s, two, next, last]) => { const a = asNow(x, all, changes, ZONE, today); return [a.today.session?.id, a.next?.id]; };
  const plain = f(); assert.equal(asNow(plain, [s, two, next, last], none, ZONE, TODAY), plain, 'as InFlite says it, when nothing’s been changed'); assert.deepEqual(now(f({ session: null }), none), [undefined, 's3'], 'a week that’s behind doesn’t bring one back');
  assert.deepEqual(now(f({ session: null }), new Map([at(next, TODAY)])), ['s3', 's4'], 'tomorrow’s, brought to today'); assert.deepEqual(now(f({}, { next: next }), new Map([['s3', { item: null }]])), ['s1', 's4'], 'tomorrow’s, taken out'); assert.deepEqual(now(f(), new Map([['s1', { item: null }]])), ['s2', 's3'], 'the other one there is today'); assert.deepEqual(now(f(), new Map([at(s, '2026-12-18')]), TODAY, [s, last]), [undefined, 's3']);
  assert.equal(asNow(f(), [], new Map([at(s, TODAY, { done: true })]), ZONE, TODAY).today.session?.state, 'done'); assert.equal(todayOf(asNow(f(), [], new Map([at(s, TODAY, { done: true })]), ZONE, TODAY)).is, 'done');
  // (the front page opened the next morning, with no connection since)
  const a = asNow(f({ done: ['a1'] }), [], none, ZONE, '2026-12-17'); assert.deepEqual([a.today.day, a.today.session?.id, a.today.done, a.today.night, a.today.ready, a.today.best, a.next], ['2026-12-17', 's3', [], null, null, null, null]); assert.deepEqual(now(f(), none, '2026-12-18'), [undefined, 's4']);
});
test('one brought here from another week is in this one before InFlite has heard, and only sessions of their own', () => {
  const s = itemOf(ses('s9', '2026-12-18')), changes = new Map([['s9', { item: s }], ['s8', { item: { ...itemOf(ses('s8', '2026-12-18')), space: 'spc_club' } as Session }], ['s7', { item: itemOf(ses('s7', '2026-12-25')) }], ['s6', { item: null }]]), days = linesOf(full([]), ZONE, TODAY, changes);
  assert.deepEqual(days.map((d) => d.lines.map((l) => [l.id, l.state])), [[], [], [], [], [['s9', 'ahead']], [], []]); assert.deepEqual(linesOf(full([ses('s9', '2026-12-15')], [], [s]), ZONE, TODAY, changes).map((d) => d.lines.length), [0, 0, 0, 0, 1, 0, 0], 'once');
});
test('what the plan hasn’t settled says so, from the day it begins, and one put somewhere by hand is settled', () => {
  const s = (id: string, day: string, over: Partial<Planned> = {}) => ses(id, day, { light: true, ...over }), said = (all: Planned[], changes?: Parameters<typeof linesOf>[3]) => lightSaid(linesOf(full(all), ZONE, '2026-12-13', changes));
  assert.equal(said([ses('a', '2026-12-14'), ses('b', '2026-12-16')]), null); assert.equal(said([s('a', '2026-12-15'), s('b', '2026-12-17')]), 'This may still change, so that your plan can follow how you’re doing.'); assert.equal(said([ses('a', '2026-12-14'), s('b', '2026-12-17')]), 'From Thursday on, this may still change, so that your plan can follow how you’re doing.');
  const b = s('b', '2026-12-17'), moved = new Map([['b', { item: itemOf(ses('b', '2026-12-19')) }]]); assert.equal(said([ses('a', '2026-12-14'), b], moved), null); assert.equal(placed(b, new Map(), ZONE)?.light, true); assert.equal('light' in placed(b, moved, ZONE)!, false);
});
test('an address can ask for any day a plan could have, and for one that couldn’t be it’s today', () => { assert.deepEqual(['2026-12-16', '1901-01-01', '1899-12-31', '9899-01-01', '2026-02-30', 'soon', undefined].map(askedDay), ['2026-12-16', '1901-01-01', undefined, undefined, undefined, undefined, undefined]); });
test('what’s next, and how what was done compares', () => {
  assert.deepEqual([nextSaid(null, TODAY), nextSaid(ses('a', '2026-12-17'), TODAY), nextSaid(ses('a', '2026-12-19', {}, { minutes: 90 }), TODAY), nextSaid(ses('a', '2026-12-28'), TODAY)], ['', 'Tomorrow: Easy spin, 1 h.', 'Next: Easy spin, 1 h 30 min, on Saturday.', 'Next: Easy spin, 1 h, on 28 December.']);
  assert.deepEqual([[60, 62], [60, 78], [60, 40], [180, 196], [60, 55], [60, 140], [30, 24]].map(([a, b]) => matchSaid(a!, b!)), ['Matches what was planned', '18 minutes longer than planned', '20 minutes shorter than planned', 'Matches what was planned', 'Matches what was planned', '1 h 20 min longer than planned', '6 minutes shorter than planned']);
});
test('a new best is said by its length, and only when there was one to beat', () => {
  const b = (kind: string, at: number, name: string, value: number, before?: number, id = 'x') => ({ kind, at, name, value, id, day: TODAY, ...(before === undefined ? {} : { before }) }) as unknown as Parameters<typeof bestSaid>[1][number];
  assert.equal(bestSaid('x', [b('power', 300, '5 minutes', 300, 290), b('power', 1200, '20 minutes', 268, 259)]), 'Your best 20 minutes yet: 268 W, 9 W more'); assert.equal(bestSaid('x', [b('power', 3600, 'An hour', 240, 236)]), 'Your best hour yet: 240 W, 4 W more'); assert.equal(bestSaid('x', [b('power', 5, '5 seconds', 800, 790)]), 'Your best 5 seconds yet: 800 W, 10 W more');
  assert.equal(bestSaid('x', [b('distance', 5000, '5 km', 1490, 1514)]), 'Your fastest 5 km yet: 24:50, 24 seconds quicker'); assert.equal(bestSaid('x', [b('distance', 21_097, 'half marathon', 6300, 6400)]), 'Your fastest half marathon yet: 1:45:00, 1:40 quicker');
  assert.equal(bestSaid('x', [b('power', 1200, '20 minutes', 268)]), null); assert.equal(bestSaid('y', [b('power', 1200, '20 minutes', 268, 259)]), null); assert.equal(bestSaid('x', []), null);
});
test('a night in figures, and only those there are', () => {
  assert.deepEqual(nightSaid(null), []); assert.deepEqual(nightSaid({ day: TODAY, source: 'garmin', minutes: 460, rest: 48, hrv: 40, low: 49, high: 66 } as never), [['7 h 40 min', 'asleep'], ['48', 'resting heart rate'], ['40 ms', 'heart rate variability, under your usual']]); assert.deepEqual(nightSaid({ day: TODAY, source: 'you', minutes: 450 } as never), [['7 h 30 min', 'asleep']]);
});
test('what has stopped sending says so, and what has just been connected says how far it is', () => {
  const c = (id: string, state: string, more: object = {}) => ({ id, name: cap1(id), state, reads: ['activity'], ...more }) as never, cap1 = (s: string) => s[0]!.toUpperCase() + s.slice(1);
  assert.deepEqual(stoppedOf([c('garmin', 'signed-out'), c('strava', 'on')]).map((x) => [x.id, x.say, x.todo]), [['garmin', 'Garmin has stopped sending.', 'Sign in again']]); assert.deepEqual(stoppedOf([]), []);
  assert.equal(comingSaid([], 0, 0), null); assert.equal(comingSaid([c('garmin', 'on')], 140, 60), 'Garmin is connected. Your activities are coming in: 140 so far.'); assert.equal(comingSaid([c('garmin', 'on')], 0, 0), 'Garmin is connected. Your activities are coming in.');
  assert.equal(comingSaid([c('garmin', 'on', { lastSync: `${TODAY}T08:00:00Z` })], 0, 0), 'Garmin is connected, with nothing there yet. What you record next comes here by itself.'); assert.equal(comingSaid([c('garmin', 'on')], 140, 0), null, 'they’ve come');
});
test('two hard days together are asked about, with the week it would make', () => {
  const spots: Spot[] = spotsOf([ses('a', '2026-12-15', named('Threshold'), { hard: true }), ses('b', '2026-12-17', named('Sweet spot'), { hard: true, minutes: 90 }), ses('c', '2026-12-19', named('Hills'), { hard: true }), ses('d', '2026-12-20')], new Map(), ZONE);
  assert.equal(clashOf(spots, 'a', '2026-12-16'), 'That puts two hard days together. Move it anyway?'); assert.equal(clashOf(spots, 'a', '2026-12-18'), 'That puts three hard days together. Move it anyway?'); assert.equal(clashOf(spots, 'a', '2026-12-17'), 'That puts two hard sessions on one day. Move it anyway?'); assert.equal(clashOf(spots, 'a', '2026-12-14'), null); assert.equal(clashOf(spots, 'd', '2026-12-16'), null, 'an easy one goes anywhere'); assert.equal(clashOf(spots, 'nobody', '2026-12-16'), null);
  const after = weekAfter(spots, 'a', '2026-12-16'); assert.equal(after.summary, 'Hard on Wednesday, Thursday and Saturday, rest on Monday, Tuesday and Friday. 4 h 30 min in all.'); assert.deepEqual(after.points.map((p) => [p.value, p.level]), [[0, 2], [0, 2], [1, 5], [1.5, 5], [0, 2], [1, 5], [1, 2]]); assert.equal(after.points[3]!.said, 'Sweet spot, 1 h 30 min, hard');
  assert.equal(clashOf(spotsOf([ses('a', '2026-12-15', {}, { hard: true }), ses('b', '2026-12-17', { state: 'skipped' }, { hard: true })], new Map(), ZONE), 'a', '2026-12-16'), null, 'one that was skipped tires nobody');
  assert.equal(spotsOf([ses('a', '2026-12-15')], new Map([['a', { item: itemOf(ses('a', '2026-12-18')) }]]), ZONE)[0]!.day, '2026-12-18'); assert.deepEqual(spotsOf([ses('a', '2026-12-15')], new Map([['a', { item: null }]]), ZONE), []);
});
test('a month has six weeks, what was done and what’s to come, and each week’s total and phase', () => {
  const rows = monthLoad('2026-12', { spots: spotsOf([ses('a', '2026-12-15', { state: 'missed' }), ses('b', '2026-12-16'), ses('c', '2026-12-31', named('Threshold'), { hard: true, load: 74, minutes: 65 })], new Map(), ZONE), done: [{ ...brief, id: 'q', title: 'Hills', day: '2026-12-14', minutes: 90, load: 80, sport: 'ride' }], weeks: [{ from: '2026-12-14', phase: 'build' }, { from: '2026-12-28', phase: 'easier' }], race: { name: 'Spring sportive', day: '2027-01-03' }, today: TODAY, on: '2026-12-18', hrefOf: (d) => `?day=${d}` });
  assert.equal(rows.length, 6); assert.ok(rows.every((r) => r.days.length === 7)); assert.equal(rows[0]!.days[0]!.date, '2026-11-30'); assert.equal(rows[0]!.days[0]!.out, true); assert.deepEqual([rows[2]!.total, rows[2]!.phase, rows[1]!.total, rows[4]!.phase], ['2 h 30 min', 'Build', 'Nothing', 'Easier week']);
  const [mon, tue, wed] = rows[2]!.days; assert.deepEqual([mon!.said, mon!.load, mon!.ahead, mon!.glyph], ['Monday 14 December, Hills, 1 h 30 min done, load 80', 80, false, 'bike']); assert.deepEqual([tue!.said, tue!.word, tue!.load], ['Tuesday 15 December, Easy spin, not done', 'Not done', undefined]); assert.deepEqual([wed!.today, wed!.ahead, wed!.said], [true, true, 'Wednesday 16 December, Easy spin, 1 h planned, load 50']); assert.equal(rows[2]!.days[4]!.on, true); assert.equal(rows[4]!.days[6]!.word, 'Spring sportive'); assert.equal(rows[4]!.days[6]!.mark, true); assert.match(rows[4]!.days[6]!.said, /Spring sportive, race day/);
});
test('every week of the plan: done behind, planned ahead, and both in this one', () => {
  const spots = spotsOf([ses('a', '2026-12-15', { state: 'done' }), ses('b', '2026-12-17', {}, { hard: true }), ses('c', '2026-12-22', {}, { hard: true, minutes: 120 }), ses('d', '2026-12-24', {}, { hard: true })], new Map(), ZONE);
  const all = planWeeks({ from: '2026-12-07', to: '2026-12-31', done: [{ from: '2026-12-07', minutes: 200, load: 150 }, { from: '2026-12-14', minutes: 60, load: 50 }], spots, phases: [{ from: '2026-12-14', phase: 'build' }, { from: '2026-12-21', phase: 'easier' }], counted: '2026-12-07', today: TODAY });
  assert.deepEqual(all.map((w) => [w.from, w.n, w.minutes, w.hard, w.is]), [['2026-12-07', 1, 200, 0, 'past'], ['2026-12-14', 2, 120, 1, 'now'], ['2026-12-21', 3, 180, 2, 'ahead'], ['2026-12-28', 4, 0, 0, 'ahead']]); assert.deepEqual(all.map(weekDetail), ['3 h 20 min, no hard days', '2 h, a hard day', '3 h, two hard days, an easier week', 'Nothing planned']);
  const c = weeksChart(all, TODAY, { name: 'Spring sportive', day: '2026-12-29' }); assert.equal(c.ahead, 2); assert.equal(c.first, 1); assert.deepEqual(c.points.map((p) => p.at), ['Week 1', 'Week 2, this week', 'Week 3', 'Week 4']); assert.equal(c.points[1]!.tick, 'Now, week 2'); assert.deepEqual(c.marks, [{ at: 3, label: 'Spring sportive' }]); assert.equal(c.summary, 'About 2 h 45 min a week. The most is 3 h 20 min, in week 1.'); assert.equal(c.points[2]!.said, '3 h planned, easier week');
  const plain = weeksChart(planWeeks({ from: '2026-11-23', to: '2026-12-28', done: [{ from: '2026-11-23', minutes: 300, load: 1 }, { from: '2026-11-30', minutes: 60, load: 1 }, { from: '2026-12-07', minutes: 60, load: 1 }], spots: [], phases: [], today: TODAY }), TODAY, null); assert.equal(plain.summary, 'About 2 h 15 min a week. The most is 5 h, in the week of 23 to 29 November.'); assert.equal(weeksChart([], TODAY, null).summary, 'Nothing yet.'); assert.deepEqual(weeksChart(planWeeks({ from: '2027-01-04', to: '2027-01-24', done: [], spots: [], phases: [], counted: '2027-01-04', today: TODAY }), TODAY, null).points.map((x) => x.tick), ['Week 1', undefined, undefined], 'one that hasn’t begun isn’t at its first week'); assert.deepEqual([0, 1, 2, 7].map(hardSaid), ['no hard days', 'a hard day', 'two hard days', 'seven hard days']);
});
test('a plan is named with where it’s got to, and says back what they told it', () => {
  assert.equal(headSaid({ name: 'x', week: 6, of: 16 }, 'build'), 'Build, week 6 of 16'); assert.equal(headSaid({ name: 'x' }, 'easier'), 'Easier week'); assert.equal(headSaid({ name: 'x', week: 6, of: 16 }, null), 'Week 6 of 16'); assert.equal(headSaid(null, null), undefined);
  const s = { ...settings, days: [0, 75, 0, 60, 0, 150, 90], aim: 'threshold' as const, run: true, swim: false, plan: { is: 'rhythm' as const, since: '2026-12-01' } }; assert.deepEqual(fitsSaid(s), [['Days you train', 'Tue, Thu, Sat, Sun'], ['Hours a week', 'Up to 6 h 15 min'], ['Aiming for', 'Holding a hard pace'], ['As well as rides', 'Running']]); assert.deepEqual(fitsSaid({ ...s, days: [0, 0, 0, 0, 0, 0, 0], run: false }).slice(0, 2), [['Days you train', 'None yet'], ['Hours a week', 'None yet']]);
});
test('a session can be made easier, shorter or indoors by what InFlite says it offers', () => {
  const x = (say: string) => ({ workout, is: asked.is, say }), all = [x('What it was going to be: Threshold, 1 h 5 min.'), x('Easier: Endurance, 1 h.'), x('Shorter: 45 min.')]; assert.equal(swapOf(all, 'easier'), all[1]); assert.equal(swapOf(all, 'shorter'), all[2]); assert.equal(swapOf(all, 'was'), all[0]); assert.equal(swapOf(all, 'indoors'), null); assert.equal(swapOf([], 'easier'), null);
  assert.ok(swapOf(answers['session.get'].instead, 'easier'));
});
test('its work, its food, and strength after a hard one', () => {
  assert.equal(kilojoules([{ secs: 600, from: .5, to: .7 }, { secs: 1200, from: 1 }], 250), 390); assert.equal(eating({ minutes: 75, hard: true }, 'ride'), null); assert.equal(eating({ minutes: 200, hard: false }, 'strength'), null);
  const e = eating({ minutes: 90, hard: false }, 'ride')!; assert.equal(e.say, 'About 50 g of carbohydrate an hour, so 15 g every 20 minutes: a gel is about 25 g, a bar 40 g. Drink a bottle an hour, and more if it’s warm.'); assert.deepEqual(e.when.map((w) => w.at), ['0:20', '0:40', '1:00']); assert.match(eating({ minutes: 150, hard: true }, 'ride')!.say, /^About 90 g .* 30 g every/); assert.match(eating({ minutes: 125, hard: true }, 'ride')!.say, /^About 70 g/);
  const [a, b, c] = ['2026-12-14', '2026-12-16', '2026-12-18'].map((d, i) => ses(`h${i}`, d, named('Threshold'), { hard: true })) as [Planned, Planned, Planned], wk = spotsOf([c, a, b], new Map(), ZONE), after = (s: Planned, phase: Parameters<typeof strengthAfter>[2] = 'build', aim: 'topend' | 'balanced' = 'balanced') => strengthAfter(s, wk, phase, aim);
  assert.deepEqual([after(a), after(b), after(c), after(b, 'build', 'topend'), after(a, 'easier'), after({ ...a, by: 'you' }), after(ses('e', '2026-12-15'))], [true, true, false, false, false, false, false]);
});
test('where it went is said as people say it', () => { assert.equal(movedSaid('Easy spin', '2026-12-17', TODAY, '18:00'), '“Easy spin” is tomorrow at 18:00'); assert.equal(movedSaid('Easy spin', '2026-12-19', TODAY), '“Easy spin” is on Saturday'); });
test('what’s been done lately has what was put in by hand too, once, and newest first', () => {
  const line = (id: string, day: string, data: object, over: object = {}) => ({ id, item: { id, type: 'activity', title: id, starts: `${day}T08:00:00.000Z`, data: { sport: 'ride', planned: false, done: true, minutes: 60, ...data } }, state: 'done', ...over }) as never, days = (...lines: never[]) => [{ date: '2026-12-15', lines }], had = { ...brief, id: 'a', starts: '2026-12-14T08:00:00.000Z' };
  assert.deepEqual(lateOf([had], days(line('b', '2026-12-15', { distance: 24_140, load: 41.6 }), line('a', '2026-12-14', {}), line('c', '2026-12-16', {}, { state: 'ahead' }), line('d', '2026-12-15', { planned: true })), 'Europe/London').map((a) => [a.id, a.day, a.distance, a.load]), [['b', '2026-12-15', 24_140, 42], ['a', had.day, had.distance, had.load]]);
  assert.equal(lateOf([had], [], 'Europe/London')[0], had);
});
test('a size, a line of what was done, its shape and where it can be sent', () => {
  assert.deepEqual([sizeSaid({ minutes: 65, load: 74 }), sizeSaid({ minutes: 60, load: 0 }), sizeSaid({ minutes: 20, load: 12 }, 'strength'), sizeSaid({ minutes: 0, load: 0 })], ['1 h 5 min, load 74', '1 h', '20 min', '']);
  assert.equal(briefSaid({ ...brief, day: '2026-12-15', minutes: 74, distance: 28400 }, TODAY), 'Yesterday, 1 h 14 min, 28 km'); assert.equal(briefSaid({ ...brief, day: TODAY, minutes: 40, distance: undefined }, TODAY), 'Today, 40 min');
  assert.deepEqual(markOf('100,62 82,50'), { d: 'M100 62L82 50', w: 100, h: 100, from: [100, 62] }); assert.deepEqual([markOf(undefined), markOf(''), markOf('5,5'), markOf('x,y 1,2')], [null, null, null, null]);
  const c = (id: string, state = 'on') => ({ id, name: id, state, reads: ['activity'] }) as never; assert.deepEqual([sendSaid([]), sendSaid([c('garmin')]), sendSaid([c('wahoo'), c('garmin', 'off')]), sendSaid([c('wahoo'), c('garmin')])], ['Send to a bike computer', 'Send to your Garmin', 'Send to your Wahoo', 'Send to a bike computer']);
  const z = zoneMinutes([{ minutes: 10, from: .5, to: .7 }, { minutes: 20, from: 1, to: 1 }, { minutes: 5, from: .6, to: .6, open: true }], (x) => x < .6 ? 1 : x < .8 ? 2 : 4); assert.deepEqual([...z].map(([k, v]) => [k, Math.round(v * 10) / 10]), [[1, 5], [2, 5], [4, 20]]);
});
