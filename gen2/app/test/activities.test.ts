// What Activities says of what's been done: a row, a week, the last four of them; and one activity's figures, laps, bests and efforts.
import { test, beforeEach } from 'node:test'; import assert from 'node:assert/strict';
import type { FitActivity, FitBrief, Review, Session } from '@inflite/contract';
import * as d from '../src/screens/fitness/done.ts';
import { METRIC, units, type Units } from '../src/parts/words.ts';
import { TODAY, activity, answers, at, brief, on, session, settings } from './fit-answers.ts';

beforeEach(() => { units.value = METRIC; });
const L = 'Europe/London', one = (n: number, x: Partial<FitBrief> = {}): FitBrief => ({ ...brief, id: `itm_${n}`, day: on(n), starts: at(on(n), '10:02'), records: [], ...x });
const MILES: Units = { ...METRIC, distance: 'mi' }, UNITS: Units[] = [{ ...METRIC, temp: 'f' }, { ...METRIC, speed: 'mph' }, { ...METRIC, rain: 'in' }, MILES, { ...METRIC, pressure: 'inhg' }] as Units[];

test('a row: its day and time, how far or else how long, and its load at the end', () => {
  assert.deepEqual(d.rowSaid(brief, TODAY, L), { detail: 'Yesterday, 10:02, 28 km', end: 'Load 61' }); assert.deepEqual(d.rowSaid(one(-20, { distance: undefined, load: 0 }), TODAY, L), { detail: '2 December, 10:02, 74 min', end: '' });
  assert.deepEqual(d.rowSaid(one(0), TODAY, L).detail, 'Today, 10:02, 28 km'); units.value = MILES; assert.equal(d.rowSaid(brief, TODAY, L).detail, 'Yesterday, 10:02, 18 miles');
});
test('only what they choose to read distances in changes a row: the other four don’t', () => { const was = d.rowSaid(brief, TODAY, L).detail; for (const u of UNITS) { units.value = u; assert.equal(d.rowSaid(brief, TODAY, L).detail, u === MILES ? 'Yesterday, 10:02, 18 miles' : was); } });
test('by week, newest first, each with its total; the last week isn’t totalled while there’s more of it to come', () => {
  const all = [one(0), one(-1), one(-2, { distance: undefined, minutes: 60 }), one(-9)], w = d.weeksOf(all, TODAY, false); assert.deepEqual(w.map((x) => [x.name, x.total, x.all.length]), [['This week', '2 h 28 min, 57 km', 2], ['Last week', '1 hour', 1], ['7 to 13 December', '74 min, 28 km', 1]]);
  assert.equal(d.weeksOf(all, TODAY, true).at(-1)!.total, ''); assert.equal(d.weeksOf(all, TODAY, true)[0]!.total, '2 h 28 min, 57 km'); assert.deepEqual(d.weeksOf([], TODAY, false), []);
});
test('the last four weeks against the four before: more, less, the same, and nothing to go by', () => {
  const four = (now: number, was: number) => d.latelyOf([...Array.from({ length: now }, (_, i) => one(-i)), ...Array.from({ length: was }, (_, i) => one(-28 - i))], TODAY, false)!;
  assert.deepEqual(four(4, 2).figures, [['4 h 56 min', 'time'], ['114 km', 'distance'], ['244', 'load']]); assert.equal(four(4, 2).said, '2 h 28 min more than the four weeks before.'); assert.equal(four(2, 3).said, '74 min less than the four weeks before.'); assert.equal(four(3, 3).said, 'About the same as the four weeks before.'); assert.equal(four(3, 0).said, 'Nothing in the four weeks before.');
  assert.equal(d.latelyOf([], TODAY, false), null); assert.equal(four(0, 3).said, 'Nothing yet. The four weeks before had 3 h 42 min.'); assert.deepEqual(four(0, 3).figures, []);
  assert.equal(d.latelyOf([one(0), one(-30)], TODAY, true), null, 'not said when some of it hasn’t come'); assert.ok(d.latelyOf([one(0), one(-60)], TODAY, true));
});
test('how many, for none, one and many, and in the sport they asked for', () => { assert.equal(d.foundSaid(0, 'all'), 'No activities'); assert.equal(d.foundSaid(1, 'ride'), '1 ride'); assert.equal(d.foundSaid(1204, 'all'), '1,204 activities'); assert.equal(d.foundSaid(2, 'strength'), '2 strength sessions'); assert.deepEqual(d.sportOptions.map((o) => o.label), ['All sports', 'Rides', 'Runs', 'Swims', 'Walks', 'Rowing', 'Strength', 'Other']); });
test('where it came from, in a sentence', () => {
  const from = (x: Partial<FitActivity>) => d.cameSaid({ ...activity, ...x }, TODAY, L); assert.equal(from({}), 'Yesterday, 10:02. From Garmin and Strava, recorded with a Garmin Edge 840'); assert.equal(from({ device: undefined, from: ['Recorded here'] }), 'Yesterday, 10:02. Recorded here'); assert.equal(from({ device: undefined, from: ['Written in by hand'] }), 'Yesterday, 10:02. Written in by hand'); assert.equal(from({ device: undefined, from: ['A file'] }), 'Yesterday, 10:02. From a file'); assert.equal(from({ device: 'Edge 840', from: ['The older InFlite'] }), 'Yesterday, 10:02. From the older InFlite, recorded with an Edge 840'); assert.equal(from({ device: undefined, from: [] }), 'Yesterday, 10:02');
});

test('six figures first, by what matters in that sport, and the rest each with what it means', () => {
  const f = d.figuresOf(activity); assert.deepEqual(f.first, [['28.4 km', 'distance'], ['74 min', 'moving'], ['412 m', 'climbed'], ['23.0 km/h', 'average speed'], ['171 W', 'average power'], ['61', 'load']]); assert.ok(f.rest.length > 6); for (const [name, value, means] of f.rest) assert.ok(name && value && /\.$/.test(means), name);
  assert.ok(f.rest.some(([n, v]) => n === 'Average heart rate' && v === '141 bpm')); assert.ok(!f.rest.some(([n]) => /power$/i.test(n) && n === 'Average power'), 'none is said twice');
  const run = d.figuresOf({ ...activity, sport: 'run', climb: undefined, power: undefined, distance: 7600, sums: { moving: 2460, dist: 7600, avgHr: 152, tss: 44 }, load: 44 }); assert.deepEqual(run.first, [['7.6 km', 'distance'], ['41 min', 'moving'], ['5:24 a km', 'average pace'], ['152 bpm', 'average heart rate'], ['44', 'load']]);
  // (from the older InFlite, which could have a ride as hardly moving, and so as faster than anyone goes)
  const odd = d.figuresOf({ ...activity, minutes: 74, sums: { ...activity.sums, moving: 0, avgSpd: 400, maxSpd: 900 } }); assert.deepEqual(odd.first.slice(0, 3), [['28.4 km', 'distance'], ['74 min', 'time'], ['412 m', 'climbed']]); assert.ok(!odd.first.concat(odd.rest.map(([n, v]) => [v, n])).some(([, n]) => /speed/i.test(n)));
  const gym = d.figuresOf({ ...activity, sport: 'strength', distance: undefined, climb: undefined, sums: {}, minutes: 50, load: 30, power: undefined, heart: undefined }); assert.deepEqual(gym.first, [['50 min', 'time'], ['30', 'load']]); assert.deepEqual(gym.rest, []);
  // (and what goes on a picture of each: no more than five, the main one first, and never its load)
  assert.deepEqual(d.picturedOf({ ...activity, sums: { ...activity.sums, kcal: 1486 } }), [['Distance', '28.4 km'], ['Climbed', '412 m'], ['Time', '1h 14m'], ['Speed', '23.0 km/h'], ['Energy', '1,486 kcal']]); assert.deepEqual(d.picturedOf({ ...activity, sport: 'run', climb: undefined, power: undefined, distance: 7600, sums: { moving: 2460, dist: 7600, avgHr: 152 } }), [['Distance', '7.6 km'], ['Time', '41 min'], ['Pace', '5:24 a km'], ['Heart rate', '152 bpm']]); assert.deepEqual(d.picturedOf({ ...activity, sport: 'strength', distance: undefined, climb: undefined, sums: {}, minutes: 50, power: undefined, heart: undefined }), [['Time', '50 min']]);
  assert.match(f.rest.find(([n]) => n === 'Load')?.[2] ?? f.why, /power/); assert.equal(d.figuresOf({ ...activity, how: 'time' }).why, 'Load is a guess from how long it was: there’s no power or heart rate to go by.');
});
test('figures in miles and feet', () => { units.value = MILES; const f = d.figuresOf(activity).first.map(([v]) => v); assert.deepEqual(f.slice(0, 4), ['17.6 miles', '74 min', '1,352 ft', '14.3 mph']); });
test('time in each zone, only when it’s known, with the figures each is between', () => {
  const z = d.zonesOf(activity, 'power')!; assert.equal(z.length, 6); assert.deepEqual([z[0]!.name, z[0]!.said, z[0]!.level], ['Recovery, under 138 W', '15 min', 1]); assert.ok(Math.abs(z.reduce((n, r) => n + r.share, 0) - 1) < 1e-9); assert.deepEqual(d.zonesOf(activity, 'heart')!.map((r) => r.level), [1, 2, 3, 5]); assert.equal(d.zonesOf({ ...activity, sums: {} }, 'power'), null); assert.equal(d.zonesOf({ ...activity, sums: { zones: [0, 0, 0] } }, 'power'), null);
});

test('laps: its number, when, how long, how far, how hard, and how it stands beside the best of them', () => {
  const l = d.lapsOf(activity); assert.equal(l.length, 2); assert.deepEqual([l[0]!.n, l[0]!.time, l[0]!.far, l[0]!.main, l[0]!.heart], [1, '35:00', '13.2 km', '182 W', '146']); assert.equal(l[0]!.share, 1); assert.ok(l[1]!.share < 1); assert.deepEqual(l[1]!.at, { from: 2100, to: 4500 }); assert.match(l[1]!.said, /^Lap 2: 40 min, 15\.2 km, 161 W, 137 bpm$/);
  assert.deepEqual(d.lapsOf({ ...activity, laps: activity.laps.slice(0, 1) }), [], 'one lap is the whole of it'); const run = d.lapsOf({ ...activity, sport: 'run', laps: [{ at: 0, secs: 300, metres: 1000 }, { at: 300, secs: 330, metres: 1000 }] }); assert.deepEqual(run.map((x) => x.main), ['5:00', '5:30']); assert.ok(run[0]!.share > run[1]!.share);
  assert.deepEqual(d.lapsOf({ ...activity, laps: [{ at: 0, secs: 300 }, { at: 300, secs: 330 }] }).map((x) => [x.far, x.main, x.heart]), [['', '', ''], ['', '', '']]);
});
test('a lap with no time in it has no speed, and doesn’t make the others look like nothing', () => { const l = d.lapsOf({ ...activity, laps: [{ at: 0, secs: 0, metres: 5 }, { at: 0, secs: 300, metres: 2400 }] }); assert.deepEqual(l.map((x) => [x.main, x.share]), [['', 0], ['28.8 km/h', 1]]); });
test('what’s likely the same one: as long, that day, and begun about then where that’s known', () => {
  const same = [{ id: 'itm_b', title: 'Home again', day: activity.day, minutes: activity.minutes + 2, route: true }], a = { ...activity, same }, later = (mins: number) => () => new Date(Date.parse(a.starts) + mins * 6e4).toISOString();
  assert.equal(d.twinOf(a)?.id, 'itm_b'); assert.equal(d.twinOf(a, later(3))?.id, 'itm_b'); assert.equal(d.twinOf(a, later(8 * 60)), null, 'there in the morning and back in the evening'); assert.equal(d.twinOf({ ...a, same: [{ ...same[0]!, day: on(-9) }] }), null); assert.equal(d.twinOf({ ...a, minutes: 20 }), null);
});
test('it’s offered to Strava only where InFlite can send it, and as the files it can be', () => {
  const here = { ...activity, recorded: true, sent: null, sources: [{ source: 'inflite', ref: 'r', said: 'InFlite', used: true }] } as FitActivity, went = (state: string) => d.sendable({ ...here, sent: { to: 'strava', state } } as never);
  assert.equal(d.sendable(here), true); assert.equal(d.sendable({ ...here, sources: activity.sources }), false, 'it came from Garmin'); assert.equal(d.sendable({ ...here, recorded: false }), false); assert.deepEqual(['waiting', 'sent', 'failed'].map(went), [false, false, true]);
  const as = (x: Partial<FitActivity>) => d.filesOf({ ...here, line: 'abc', ...x }).map((f) => f.as); assert.ok(as({}).includes('gpx') && as({}).includes('original')); assert.ok(!as({ line: undefined }).includes('gpx')); assert.ok(!as({ sources: [{ source: 'strava', ref: '1', said: 'Strava', used: true }] }).includes('original'));
});
test('its best efforts beside the ninety days before, and where they stand', () => {
  const b = d.curveOf(activity, answers['fitness.progress'].curve.map((c) => ({ ...c, id: 'itm_x' })))!; assert.deepEqual(b.map((p) => [p.at, p.value, p.second ?? null]), [['5 seconds', 598, 598], ['1 minute', 341, null], ['5 minutes', 268, 268], ['20 minutes', 214, 238], ['An hour', 182, null]]); assert.equal(b[3]!.said, '214 W, and 238 W in the 90 days before'); assert.equal(b[1]!.said, '341 W'); assert.equal(d.curveOf({ ...activity, sums: {} }, []), null);
  assert.deepEqual(d.bestsOf(activity), [{ key: 'power 300', title: 'Best 5 minutes', detail: 'Your best yet', end: '268 W', of: { secs: 300 } }]);
  assert.deepEqual(d.bestsOf({ ...activity, sport: 'run', places: [{ kind: 'distance', at: 5000, value: 1490, rank: 2 }, { kind: 'distance', at: 1000, value: 270, rank: 14 }] }), [{ key: 'distance 5000', title: 'Fastest 5 km', detail: 'Your second best yet', end: '24:50', of: { metres: 5000 } }]);
});
test('an FTP it suggests: only from a ride that’s recent, and only when it’s clearly more than theirs', () => {
  const a = { ...activity, sums: { ...activity.sums, curve: { 1200: 276 } } }, now = { value: 250, since: '2026-10-04' }; assert.equal(d.ftpFrom(a, now, TODAY), 262); assert.equal(d.ftpFrom(activity, now, TODAY), null); assert.equal(d.ftpFrom(a, { value: 259, since: '2026-10-04' }, TODAY), null, 'three watts is nothing'); assert.equal(d.ftpFrom(a, { value: 250, since: TODAY }, TODAY), null, 'they’ve put in a newer one'); assert.equal(d.ftpFrom({ ...a, day: on(-90) }, now, TODAY), null); assert.equal(d.ftpFrom({ ...a, sport: 'run' }, now, TODAY), null); assert.equal(d.ftpFrom(a, undefined, TODAY), null);
});

const step = (index: number, x: Partial<Review['intervals'][number]> = {}): Review['intervals'][number] => ({ index, name: null, kind: 'work', rep: [index, 3], plannedSeconds: 240, plannedMetres: null, start: index * 400, end: index * 400 + 240, recordedSeconds: 240, actual: 252, measuredSeconds: 240, target: { from: 250, to: 250, average: 250 }, status: 'on-target', ...x }), review = (...intervals: Review['intervals']): Review => ({ metric: 'power', alignment: 'elapsed', plannedSeconds: 3600, recordedSeconds: 3700, reason: null, intervals });
test('efforts against what was planned: how many were on target, and each in words', () => {
  const r = review(step(0, { kind: 'warmup', rep: null, target: { from: 125, to: 190, average: 157 } }), step(1), step(2, { status: 'below-target', actual: 220 }), step(3, { status: 'no-data', actual: null, measuredSeconds: 0 })), e = d.effortsOf(r, 'ride')!;
  assert.equal(e.said, '1 of 2 within 6%'); assert.equal(e.unread, 'One of them has too little recorded to say.'); assert.deepEqual(e.rows.map((x) => [x.title, x.was, x.asked, x.state, x.off]), [['Warm up', '252 W', '125 to 190 W', 'On average, on target', false], ['Work, 1 of 3', '252 W', '250 W', 'On target', false], ['Work, 2 of 3', '220 W', '250 W', 'Below target', true], ['Work, 3 of 3', '', '250 W', 'Nothing recorded', false]]); assert.equal(e.first, 2, 'the first that was off is opened'); assert.deepEqual(e.rows[2]!.at, { from: 800, to: 1040 });
  assert.equal(d.effortsOf(review(step(1), step(2)), 'ride')!.said, '2 of 2 within 6%'); assert.equal(d.effortsOf(review(step(1), step(2)), 'ride')!.first, 0);
  assert.equal(d.effortsOf(activity.session!.review, 'ride')!.said, '0 of 1 within 6%', 'steady riding with a target counts when there’s no harder work'); assert.equal(d.effortsOf(null, 'ride'), null);
});
test('a run’s efforts are paces, where more is slower; and one that couldn’t be looked at says why', () => {
  const e = d.effortsOf({ ...review(step(1, { status: 'below-target', actual: 3, target: { from: 4, to: 4, average: 4 } })), metric: 'pace' }, 'run')!; assert.deepEqual([e.rows[0]!.was, e.rows[0]!.asked, e.rows[0]!.state], ['5:33 a km', '4:10 a km', 'Slower than planned']);
  assert.equal(d.effortsOf({ ...review(), reason: 'sport-mismatch', metric: null }, 'ride')!.none, 'What was planned was another sport, so there’s nothing to compare.'); assert.ok(d.effortsOf({ ...review(), reason: 'something-new' }, 'ride')!.none);
  assert.equal(d.effortsOf(review(step(1, { target: null, status: 'untargeted' })), 'ride')!.said, 'Nothing in it had a target');
});

const plan = (...all: Session[]) => ({ sessions: all, weeks: [], changed: [] }), hard = (n: number, x: Partial<Session> = {}): Session => ({ ...session, id: `ses_${n}`, day: on(n), ...x });
test('a hard ride today and hard work tomorrow: the next rest day with room for it is offered', () => {
  // (today is a Tuesday: Wednesday has 45 minutes, Friday is a rest day of 150)
  const days = [0, 75, 80, 60, 150, 150, 90], ride = { id: 'itm_loop', sport: 'ride' as const, day: TODAY }, tomorrow = hard(1), m = d.moveOf(ride, 9, plan(tomorrow), days, TODAY)!; assert.equal(m.session.id, 'ses_1'); assert.equal(m.to, on(3)); assert.equal(m.said, 'Friday looks better for Three by twelve');
  assert.equal(d.moveOf(ride, 7, plan(tomorrow), days, TODAY), null, 'it wasn’t that hard'); assert.equal(d.moveOf({ ...ride, day: on(-3) }, 9, plan(tomorrow), days, TODAY), null); assert.equal(d.moveOf(ride, 9, plan(), days, TODAY), null); assert.equal(d.moveOf(ride, 9, plan(hard(1, { is: { minutes: 45, load: 20, intensity: .6, hard: false }, workout: { ...session.workout, steps: [{ kind: 'steady', secs: 2700, from: .6 }] } })), days, TODAY), null, 'tomorrow is easy already');
  assert.equal(d.moveOf(ride, 9, { ...plan(tomorrow), weeks: [{ from: on(-1), phase: 'taper' }] }, days, TODAY), null, 'the week before a race stays as it is'); assert.equal(d.moveOf(ride, 9, plan({ ...tomorrow, held: true }), days, TODAY), null, 'they put it there themselves'); assert.equal(d.moveOf(ride, 9, plan(tomorrow), [...settings.days].fill(30), TODAY), null, 'no day has room');
});
test('what they put in by hand is checked before it’s kept', () => {
  const now = Date.parse(at(TODAY, '13:00')), w = { title: '', sport: 'walk' as const, day: TODAY, time: '10:00', hours: '1', minutes: '15', far: '6.2', effort: 3 };
  const made = d.byHand(w, L, now); assert.ok('item' in made); assert.deepEqual(made.item, { type: 'activity', title: 'Walk', starts: at(TODAY, '10:00'), ends: at(TODAY, '11:15'), data: { sport: 'walk', planned: false, minutes: 75, distance: 6200 } }); units.value = MILES; const far = d.byHand(w, L, now); assert.ok('item' in far && far.item.data.distance === 9978); units.value = METRIC;
  const wrong = (x: Partial<typeof w>) => { const r = d.byHand({ ...w, ...x }, L, now); return 'wrong' in r ? r.wrong : null; }; const swum = d.byHand({ ...w, sport: 'swim', far: '1500' }, L, now); assert.ok('item' in swum && swum.item.data.distance === 1500, 'a pool is in metres'); assert.deepEqual(wrong({ hours: '', minutes: '' }), { minutes: 'Say how long it was.' }); assert.deepEqual(wrong({ day: '' }), { day: 'Choose the day.' }); assert.deepEqual(wrong({ time: '' }), { time: 'Choose when it began.' }); assert.deepEqual(wrong({ time: '12:30' }), { day: 'That hasn’t finished yet.' }); assert.deepEqual(wrong({ far: 'lots' }), { far: 'Write it as a number, like 24.5.' }); assert.deepEqual(wrong({ hours: '30' }), { minutes: 'A day is the most one can be.' }); assert.equal(wrong({ far: '' }), null); assert.equal(wrong({ far: '6,2' }), null, 'a comma does as well'); assert.equal(wrong({ minutes: '75', hours: '' }), null);
});
