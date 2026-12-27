// How training's going, as Progress says it: the sums behind each screen; the words for one, none and many; and every unit someone may read in.
import { afterEach, test } from 'node:test'; import assert from 'node:assert/strict';
import type { AnswerOf, FitBrief, NumberEntry, Session, YearReview } from '@inflite/contract';
import { ZONES } from '@inflite/fit';
import { TODAY, answers, brief, goal, on, race, session, year } from './fit-answers.ts';
import { METRIC, addDays, units, weekday, type Units } from '../src/parts/words.ts';
import { goalSaid, wholeOf } from '../src/parts/fit/goals.ts'; import { LENGTHS, afterTwoHours, againstSaid, atLength, beatPoints, beatSaid, bestSaid, chartOf, curveOf, doorsOf, firstSport, forOne, ftpPoints, ftpSaid, goalOf, heatOf, heatSaid, highlights, holdSaid, limitsOf, isYear, mixOf, mixSaid, monthPart, monthPoints, monthsAgainst, moreNeeded, nightPoints, nightSaid, nightsKnown, paceName, perKilo, pictureOf, planDone, planSaid, raceSaid, riderRows, rowSaid, sinceStart, spanOf, sportsOf, storyOf, tilesOf, trainedSaid, weekPoints, wherePace, yearFigures, type Load } from '../src/screens/fitness/says.ts';

type Got = AnswerOf<'fitness.progress'>; type Week = Got['weeks'][number]; const HOME = 'Europe/London';
afterEach(() => { units.value = METRIC; });
/** `n` days up to today, their fitness going from one figure to another. */
const climb = (from: number, to: number, n: number, end = TODAY): Load[] => Array.from({ length: n }, (_, i) => { const f = from + (to - from) * i / Math.max(1, n - 1); return { day: addDays(end, i - n + 1), load: i % 7 === 0 ? 0 : 40, fitness: Math.round(f * 10) / 10, fatigue: f + 4, form: -4 }; });
const week = (n: number, o: Partial<Week> = {}): Week => ({ from: addDays('2026-12-21', n * 7), minutes: 300, distance: 100_000, climb: 900, load: 250, count: 4, ...o });
const entry = (what: NumberEntry['what'], day: string, value: number): NumberEntry => ({ what, day, value, how: 'you' });

/* ---- the front of it ---- */
test('each length is so many days up to today, and a year is whole weeks', () => {
  assert.deepEqual(LENGTHS.map((l) => l.label), ['6 weeks', '3 months', '6 months', 'A year']); for (const { value } of LENGTHS) { const s = spanOf(value, TODAY); assert.equal(s.to, '2026-12-23'); assert.ok(s.from < TODAY); }
  assert.equal(spanOf('6w', TODAY).from, '2026-11-11'); assert.equal(spanOf('3m', TODAY).from, '2026-09-23'); assert.equal(spanOf('6m', TODAY).from, '2026-06-24'); const y = spanOf('12m', TODAY); assert.equal(weekday(y.from), 1); assert.equal(y.from, '2025-12-29');
});
test('one sentence first: up, level, down, and where that leads', () => {
  const up = storyOf({ days: climb(32, 41, 91), ahead: [], today: TODAY, length: '3m' }); assert.equal(up, 'Up 9 since September, never more than 1 a week. At this rate, 44 by mid-January.');
  assert.equal(storyOf({ days: climb(40, 41, 42), ahead: [], today: TODAY, length: '6w' }), 'Much the same as six weeks ago: 41.');
  assert.equal(storyOf({ days: climb(50, 41, 182), ahead: [], today: TODAY, length: '6m' }), 'Down 9 since June.');
  assert.equal(storyOf({ days: climb(30, 41, 360), ahead: [], today: TODAY, length: '12m' }).split('.')[0], 'Up 11 in a year, never more than 1 a week');
  // (a plan says more than a rate does)
  assert.equal(storyOf({ days: climb(32, 41, 91), ahead: climb(41, 46, 28, addDays(TODAY, 28)), today: TODAY, length: '3m' }), 'Up 9 since September, never more than 1 a week. Keep to your plan and it’s 46 by mid-January.');
  assert.match(storyOf({ days: climb(41, 41, 42), ahead: climb(41, 36, 28, addDays(TODAY, 28)), today: TODAY, length: '6w' }), /^Much the same as six weeks ago: 41\. Your plan brings it down to 36 by mid-January\.$/);
});
test('a week with too much in it is said, and so is having only just begun', () => {
  const days = climb(20, 20, 42); days.forEach((d, i) => { d.fitness = i < 30 ? 20 : i < 37 ? 20 + (i - 29) * 11 / 7 : 31; }); assert.match(storyOf({ days, ahead: [], today: TODAY, length: '6w' }), /^Up 11 in six weeks, 11 of it in one week, which is a lot at once\./);
  assert.equal(storyOf({ days: climb(2, 6, 9), ahead: [], today: TODAY, length: '3m' }), 'It’s at 6 after nine days. In a few weeks this will say how it’s changing.'); assert.equal(storyOf({ days: climb(2, 2, 1), ahead: [], today: TODAY, length: '3m' }), 'It’s at 2 after one day. In a few weeks this will say how it’s changing.');
  assert.equal(storyOf({ days: [], ahead: [], today: TODAY, length: '3m' }), '');
  // (someone who began part way through is told since when)
  assert.match(storyOf({ days: climb(5, 21, 50), ahead: [], today: TODAY, length: '12m' }), /^Up 16 since you began in November, never more than 3 a week\./); assert.equal(sinceStart('3m', '2026-09-23', TODAY), 'since September');
});
test('the chart goes on into the plan, with the race on its day', () => {
  const days = climb(32, 41, 42), ahead = climb(41, 46, 28, addDays(TODAY, 28)), day = addDays(TODAY, 12), c = chartOf({ days, ahead, today: TODAY, race: { name: 'Hills of the south', day } });
  assert.equal(c.points.length, 70); assert.equal(c.first, 41); assert.equal(c.ahead, 42); assert.equal(c.points[41]!.at, 'Today'); assert.equal(c.points[41]!.said, '41, load 40'); assert.equal(c.points[42]!.at, 'Tomorrow'); assert.equal(c.points[42]!.said, 'About 41, if you do what’s planned'); assert.deepEqual(c.marks, [{ at: 53, label: 'Hills of the south' }]);
  assert.ok(c.points.filter((p) => p.tick).length >= 3 && c.points.filter((p) => p.tick).length <= 7); const none = chartOf({ days, ahead: [], today: TODAY, race: { name: 'Hills of the south', day } }); assert.equal(none.ahead, undefined); assert.deepEqual(none.marks, []);
  assert.equal(chartOf({ days: climb(1, 41, 364), ahead: [], today: TODAY, race: null }).points.filter((p) => p.tick).length <= 7, true);
  assert.equal(raceSaid({ ahead, race: { name: 'Hills of the south', day }, today: TODAY }), 'On the day of Hills of the south, 3 January, you’d be at about 43, and steady.'); assert.equal(raceSaid({ ahead, race: { name: race.name, day: race.day }, today: TODAY }), ''); assert.equal(raceSaid({ ahead: [], race: null, today: TODAY }), '');
});
test('four figures, and what stands in for the ones that aren’t known', () => {
  const got = answers['fitness.progress'], weeks = [week(-1, { minutes: 330, distance: 121_000 }), week(0, { minutes: 74, distance: 28_400 })], of = (numbers: NumberEntry[], days = climb(36, 41, 91)) => tilesOf({ ...got, numbers, days, weeks }, TODAY);
  assert.deepEqual(of([entry('ftp', '2026-10-04', 250), entry('ftp', '2026-06-01', 242), entry('weight', '2026-12-01', 64)]).map((t) => [t.value, t.label]), [['250 W', 'FTP, up 8 since September'], ['3.9 W/kg', 'power for your weight'], ['30 min', 'an average week'], ['−4', 'form: steady']]);
  assert.deepEqual(tilesOf({ ...got, numbers: [entry('ftp', '2026-06-01', 242)], days: climb(36, 41, 14), weeks }, TODAY).map((t) => t.value), ['242 W', '3 h 20 min', '−4']); assert.deepEqual(tilesOf({ ...got, numbers: [], days: climb(2, 14, 9), weeks }, TODAY).map((t) => t.label), ['an average week']); assert.equal(of([entry('ftp', '2026-06-01', 242)])[0]!.label, 'FTP');
  // (someone who only runs has a pace for an hour, and a number that starts tomorrow isn't today's)
  assert.deepEqual(of([entry('run', '2026-11-01', 292), entry('ftp', '2027-01-01', 260)])[0], { value: '4:52', label: 'a km, for an hour' }); assert.deepEqual(of([]).map((t) => t.label), ['an average week', 'form: steady']); assert.deepEqual(tilesOf({ ...got, numbers: [], days: [], weeks: [] }, TODAY), []);
  assert.equal(perKilo([entry('ftp', '2026-06-01', 242)], TODAY), null); assert.equal(perKilo([entry('ftp', '2026-06-01', 256), entry('weight', '2026-06-01', 64)], TODAY), 4);
});
test('every day as squares: a week to a column, as hard as their own hardest', () => {
  const days = climb(30, 41, 364).map((d, i) => ({ ...d, load: i % 3 ? i % 10 * 10 : 0 })), h = heatOf(days, TODAY, 26); assert.equal(h.weeks.length, 26); assert.ok(h.weeks.slice(0, -1).every((w) => w.length === 7)); assert.equal(h.weeks.at(-1)!.length, weekday(TODAY)); assert.match(h.weeks.at(-1)!.at(-1)!.said, /^Today: /);
  const all = h.weeks.flat(); assert.ok(all.every((d) => d.level >= 0 && d.level <= 7)); assert.equal(Math.max(...all.map((d) => d.level)), 7); assert.ok(all.some((d) => !d.level && /nothing recorded$/.test(d.said))); assert.equal(h.ticks.length, 26); assert.ok(h.ticks.filter(Boolean).length >= 5);
  // (before there was anything at all, it isn't a rest)
  const few = heatOf(climb(1, 3, 10), TODAY, 26); assert.equal(few.weeks.length, 26); assert.match(few.weeks[0]![0]!.said, /before you began$/); assert.match(heatSaid(climb(1, 3, 10), TODAY, 26), /^You’ve trained on 8 of 10 days\./);
  assert.equal(heatSaid([], TODAY, 26), ''); assert.equal(heatSaid(climb(1, 3, 1).map((d) => ({ ...d, load: 5 })), TODAY, 26), 'You’ve trained on one day so far.');
  // (an answer from three days ago says nothing of the days since)
  const old = heatOf(climb(30, 41, 60, on(-3)), TODAY, 26).weeks.flat(); assert.deepEqual(old.slice(-4).map((d) => d.said.split(': ')[1]), ['load 40', 'not known yet', 'not known yet', 'not known yet']); assert.equal(old.at(-1)!.level, 0);
  // (one enormous day doesn't make every other look like nothing)
  const odd = climb(30, 30, 100).map((d, i) => ({ ...d, load: i === 50 ? 900 : 60 })); assert.ok(heatOf(odd, TODAY, 13).weeks.flat().filter((d) => d.level >= 5).length > 80);
});
test('nights: only what a watch gave, against what’s usual', () => {
  const nights = [{ day: on(-3), source: 'garmin', rest: 52, minutes: 380 }, { day: on(-1), source: 'garmin', rest: 50, minutes: 405, hrv: 55 }, { day: on(0), source: 'garmin', rest: 49, minutes: 432, hrv: 58 }], usual = { rest: [47, 52] as [number, number], hrv: [49, 66] as [number, number] };
  assert.deepEqual(nightsKnown(nights).map((x) => x.value), ['minutes', 'rest', 'hrv']); assert.deepEqual(nightsKnown(nights.map(({ hrv: _, ...x }) => x)).map((x) => x.value), ['minutes', 'rest']); assert.deepEqual(nightsKnown([]), []);
  const p = nightPoints(nights, 'rest', on(-4), TODAY); assert.deepEqual(p.map((x) => x.value), [null, 52, null, 50, 49]); assert.equal(p[4]!.said, '49 beats a minute'); assert.equal(p[2]!.said, 'Nothing that night'); assert.equal(nightPoints(nights, 'minutes', on(-4), TODAY)[4]!.said, '7 h 12 min');
  assert.equal(nightPoints(nights, 'rest', on(-4), TODAY, on(-1)).at(-1)!.at, 'Yesterday');
  // (they come newest first)
  assert.equal(nightSaid([...nights].reverse(), 'rest', usual), nightSaid(nights, 'rest', usual));
  assert.equal(nightSaid(nights, 'minutes', {}), '6 h 46 min a night, over three nights.'); assert.equal(nightSaid(nights.slice(-1), 'minutes', {}), '7 h 12 min, on the one night there is so far.'); assert.equal(nightSaid(nights, 'rest', usual), '49 beats a minute last time, within your usual 47 to 52.'); assert.equal(nightSaid([{ ...nights[2]!, rest: 58 }], 'rest', usual), '58 beats a minute last time, above your usual 47 to 52.'); assert.equal(nightSaid(nights, 'rest', {}), '49 beats a minute last time.'); assert.equal(nightSaid([{ ...nights[2]!, hrv: 40 }], 'hrv', usual), '40 ms last time, below your usual 49 to 66.');
});
test('this year against last, by the same day, and a year with nothing before it', () => {
  const last = { ...year, year: 2025, secs: 700_000, dist: 5_400_000, count: 130 }; assert.equal(againstSaid(year, last, true), '206 hours so far, 12 more than by this day last year.'); assert.equal(againstSaid(last, year, false), '194 hours, 12 fewer than the year before.'); assert.equal(againstSaid(year, { ...year }, true), '206 hours so far, as many as by this day last year.');
  assert.equal(againstSaid(year, null, true), '206 hours so far. There’s nothing from last year to set it against.'); assert.equal(againstSaid({ ...year, secs: 3600 }, null, true), '1 hour so far. There’s nothing from last year to set it against.'); assert.equal(againstSaid({ ...year, secs: 1500 }, null, true), '25 min so far. There’s nothing from last year to set it against.');
  // (minutes are never set against hours)
  assert.equal(againstSaid({ ...year, secs: 1500 }, { ...last, secs: 45_000 }, true), '25 min so far, 12 h 5 min less than by this day last year.'); assert.equal(againstSaid({ ...year, secs: 1500 }, { ...last, secs: 600 }, true), '25 min so far, 15 min more than by this day last year.'); assert.equal(againstSaid({ ...year, secs: 1500 }, { ...last, secs: 1500 }, false), '25 min, the same as the year before.');
  const m = monthsAgainst(year, last, TODAY); assert.equal(m.length, 12); assert.equal(m[0]!.at, 'January'); assert.equal(m[0]!.said, '11 h 23 min, and 11 h 23 min the year before'); assert.equal(m[11]!.tick, 'D'); assert.equal(monthsAgainst(year, null, TODAY)[0]!.second, undefined); assert.equal(monthsAgainst({ ...year, months: year.months.map((x, i) => i > 2 ? 0 : x) }, null, '2026-03-04').length, 12); assert.equal(monthsAgainst(year, last, '2026-03-04')[5]!.said, 'Still to come');
});
test('each door says something of what’s behind it', () => {
  const d = doorsOf({ got: answers['fitness.progress'], records: answers['fitness.records'], today: TODAY, sports: ['ride'] }); assert.deepEqual(d.map((x) => [x.title, x.href]), [['Power', '/fitness/progress/power'], ['Records', '/fitness/progress/power?show=records'], ['Heart', '/fitness/progress/heart'], ['Training', '/fitness/progress/training'], ['Engine', '/fitness/progress/engine'], ['Explore', '/fitness/progress/explore'], ['Year in review', '/fitness/progress/year/2026']]);
  assert.equal(d[0]!.detail, 'About 245 W for an hour'); assert.equal(d[1]!.detail, '268 W for 5 minutes, yesterday'); assert.equal(d[3]!.detail, 'Nine weeks in a row with two or more in each'); assert.ok(d.every((x) => x.detail)); const none = doorsOf({ got: undefined, records: undefined, today: TODAY, sports: [] }); assert.equal(none.length, 7); assert.ok(none.every((x) => x.detail));
  assert.equal(doorsOf({ got: undefined, records: undefined, today: TODAY, sports: ['run'] })[0]!.title, 'Pace'); assert.equal(doorsOf({ got: undefined, records: undefined, today: TODAY, sports: ['ride', 'run'] })[0]!.title, 'Power and pace');
});

/* ---- power and pace ---- */
const curve = answers['fitness.progress'].curve, before = answers['fitness.progress'].before;
test('the curve against the time before, a length at a time', () => {
  const c = curveOf(curve, before, 'ride', TODAY); assert.deepEqual(c.points.map((p) => p.value), [598, 268, 238]); assert.deepEqual(c.points.map((p) => p.second), [null, 259, null]); assert.deepEqual(c.points.map((p) => p.at), ['5 seconds', '5 minutes', '20 minutes']); assert.equal(c.points[1]!.said, '268 W, and 259 W before'); assert.equal(c.points[0]!.said, '598 W'); assert.deepEqual(c.points.map((p) => p.tick), ['5 s', '5 min', '20 min']);
  assert.equal(c.rows[1]!.id, 'itm_loop'); assert.equal(c.said, 'Better than before over 5 minutes.'); assert.equal(curveOf(curve, [], 'ride', TODAY).said, ''); assert.deepEqual(curveOf([], before, 'ride', TODAY).points, []);
  assert.equal(curveOf([{ at: 5, value: 500, id: 'a', day: TODAY }, { at: 60, value: 300, id: 'a', day: TODAY }], [{ at: 5, value: 520, id: 'b', day: on(-99) }, { at: 60, value: 290, id: 'b', day: on(-99) }], 'ride', TODAY).said, 'Better than before at one of two lengths.');
});
test('what they could hold, for how long, and how each length is said', () => {
  const model = { critical: 241, reserve: 17_400, peak: 910 }; assert.equal(holdSaid({ model, curve: [] }), 'You could hold 245 W for about an hour'); assert.equal(forOne(3600), 'an hour'); assert.equal(forOne(1200), '20 minutes'); assert.equal(forOne(60), '1 minute'); assert.equal(forOne(5), '5 seconds'); assert.equal(atLength(3600, 'ride'), 'An hour'); assert.equal(atLength(1800, 'ride'), '30 minutes');
  assert.equal(atLength(5000, 'run'), '5 km'); assert.equal(atLength(1609, 'run'), 'A mile'); assert.equal(atLength(21097, 'run'), 'Half marathon'); assert.equal(atLength(42195, 'run'), 'Marathon'); assert.equal(atLength(400, 'swim'), '400 m');
});
test('critical power, W′ and how long an hour’s power was held, each against the time before', () => {
  const none: Got = { days: [], ahead: [], weeks: [], curve: [], before: [], model: null, efficiency: [], numbers: [], says: [] }, model = { critical: 236, reserve: 18_600, peak: 940, held: { watts: 238, seconds: 2460 } }, of = (o: Partial<Got>, l: '3m' | '12m' = '3m') => limitsOf({ ...none, ...o }, l).map((t) => [t.value, t.label]);
  assert.deepEqual(of({ model, was: { critical: 248, reserve: 17_100 } }), [['236 W', 'critical power, 12 W down on the 3 months before'], ['18.6 kJ', 'W′, 1.5 kJ up on the 3 months before'], ['41 min', 'the longest you’ve held 238 W']]);
  assert.deepEqual(of({ model, was: { critical: 236, reserve: 18_620 } }, '12m').slice(0, 2), [['236 W', 'critical power, the same as the year before'], ['18.6 kJ', 'W′, the same as the year before']]);
  assert.deepEqual(of({ model }).slice(0, 2), [['236 W', 'critical power'], ['18.6 kJ', 'W′']], 'nothing before it, nothing said of it'); assert.deepEqual(of({ model: { critical: 236, reserve: 18_600, peak: 940 } }).length, 2, 'kept from before InFlite said how long'); assert.deepEqual(of({}), []);
});
test('what can’t be known of their limits isn’t said', () => {
  const best = (at: number) => ({ at, value: 201, id: 'itm_l', day: TODAY }), none = { curve: [], was: undefined }, model = { critical: 205, reserve: 18_600, peak: 940 }, of = (o: Partial<Pick<Got, 'model' | 'was' | 'curve'>>) => limitsOf({ ...none, model, ...o }, '3m').map((t) => [t.value, t.label]);
  assert.deepEqual(of({ model: { ...model, held: { watts: 201, seconds: 3600 } }, curve: [best(1200), best(3600)] })[2], ['1 hour or more', 'held at 201 W'], 'an hour’s the longest that’s kept, and they may have gone on'); assert.deepEqual(of({ model: { ...model, held: { watts: 201, seconds: 1200 } }, curve: [best(300), best(1200)] })[2], ['20 min or more', 'held at 201 W'], 'nor is it known past the longest they have a best for'); assert.deepEqual(of({ model: { ...model, held: { watts: 201, seconds: 2460 } }, curve: [best(1200), best(3600)] })[2], ['41 min', 'the longest you’ve held 201 W']);
  for (const reserve of [2000, 45_000]) { assert.deepEqual(of({ model: { ...model, reserve } }), [['205 W', 'critical power']], 'as little or as much as the sums allow is no figure of theirs'); assert.deepEqual(of({ was: { critical: 200, reserve } }), [['205 W', 'critical power, 5 W up on the 3 months before'], ['18.6 kJ', 'W′']], 'and nothing’s up or down on it'); }
});
test('what they could hold for an hour takes in the hour they’ve done, and isn’t guessed at', () => {
  const best = (at: number, value: number) => ({ at, value, id: 'itm_l', day: TODAY }), of = (model: object, ...curve: ReturnType<typeof best>[]) => holdSaid({ model: { critical: 270, reserve: 20_000, peak: 900, ...model }, curve });
  assert.equal(of({}, best(1200, 290), best(3600, 262)), 'You could hold 260 W for about an hour', 'as hard as could be told from the shorter ones, or nearly: that’s the hour'); assert.equal(of({}, best(1200, 290), best(3600, 150)), 'You could hold 275 W for about an hour', 'an easy one says nothing'); assert.equal(of({}, best(1200, 290)), 'You could hold 275 W for about an hour');
  for (const reserve of [2000, 45_000]) { assert.equal(of({ critical: 237, reserve }, best(300, 237), best(1200, 237), best(3600, 150)), 'You’ve held 237 W for 20 minutes', 'when it can’t be told, what they’ve done'); assert.equal(of({ critical: 200, reserve }, best(1200, 201), best(3600, 200)), 'You could hold 200 W for about an hour'); }
  const door = (reserve: number) => doorsOf({ got: { days: [], ahead: [], weeks: [], curve: [best(1200, 237)], before: [], model: { critical: 237, reserve, peak: 900 }, efficiency: [], numbers: [], says: [] }, records: undefined, today: TODAY, sports: ['ride'] })[0]!.detail; assert.equal(door(45_000), '237 W for 20 minutes'); assert.match(door(20_000), /^About \d+ W for an hour$/);
});
test('runs and swims go by time and pace, where less is better', () => {
  const now = [{ at: 1000, value: 270, id: 'r', day: TODAY }, { at: 5000, value: 1490, id: 'r', day: TODAY }], was = [{ at: 5000, value: 1520, id: 'q', day: on(-100) }], c = curveOf(now, was, 'run', TODAY); assert.equal(c.points[1]!.said, '24:50, 4:58 a km, and 25:20 before'); assert.ok(c.points[1]!.value! > c.points[1]!.second!); assert.equal(c.said, 'Better than before over 5 km.'); assert.equal(c.format(c.points[1]!.value!), '4:58');
  assert.equal(paceName(292, 'run'), '4:52 a km'); assert.equal(paceName(95, 'swim'), '1:35 for 100 m'); assert.equal(wherePace(1490, 5000, 'run'), '4:58 a km'); assert.equal(bestSaid({ kind: 'fast', at: 5000, value: 1490 }), '24:50'); assert.equal(bestSaid({ kind: 'distance', at: 42195, value: 12_034 }), '3:20:34'); assert.equal(bestSaid({ kind: 'power', at: 300, value: 268.4 }), '268 W');
});
test('which sports there’s anything to say of', () => {
  const some = answers['fitness.records'], none = { ...some, bests: [], longest: null, highest: null, hardest: null }; assert.deepEqual(sportsOf({ ride: some, run: none, swim: undefined }), ['ride']); assert.deepEqual(sportsOf({ ride: none, run: some, swim: some }), ['run', 'swim']); assert.deepEqual(sportsOf({ ride: { ...none, longest: brief }, run: none, swim: none }), ['ride']); assert.deepEqual(sportsOf({ ride: undefined, run: undefined, swim: undefined }), []);
  // (the one it opens on waits for those before it, so that it never changes under them)
  assert.equal(firstSport({ ride: undefined, run: some, swim: some }), null); assert.equal(firstSport({ ride: none, run: undefined, swim: some }), null); assert.equal(firstSport({ ride: some, run: undefined, swim: undefined }), 'ride'); assert.equal(firstSport({ ride: none, run: none, swim: some }), 'swim'); assert.equal(firstSport({ ride: none, run: none, swim: none }), 'ride');
});
test('what kind of rider: against what’s usual, in words and not by a bar alone', () => {
  const r = riderRows({ sprint: 1.12, minute: .97, five: 1, ftp: .88 }); assert.deepEqual(r.map((x) => [x.name, x.said]), [['5 seconds', '12% above'], ['1 minute', '3% below'], ['5 minutes', 'As usual'], ['An hour', '12% below']]); assert.ok(r.every((x) => x.share > 0 && x.share <= 1)); assert.equal(r[0]!.share, 1); assert.deepEqual(riderRows({ climb: 61 }), []);
});

/* ---- training ---- */
test('hours by how hard, week by week, by power or by heart rate', () => {
  const p = weekPoints([week(-1, { minutes: 300, power: [3600, 7200, 3600, 1800, 900, 900, 0] }), week(0, { minutes: 60, heart: [1800, 900, 600, 300, 0], count: 1 })], 'all', TODAY); assert.equal(p[0]!.at, 'Last week'); assert.equal(p[0]!.tick, '14 Dec'); assert.equal(p[0]!.value, 5); assert.equal(p[0]!.said, '5 hours: 3 hours easy, 1 hour in the middle and 1 hour hard'); assert.equal(p[1]!.said, '1 hour: 45 min easy, 10 min in the middle and 5 min hard'); assert.equal(weekPoints([week(0, { minutes: 0, count: 0 })], 'all', TODAY)[0]!.said, 'Nothing recorded'); assert.equal(weekPoints([week(0, { minutes: 90 })], 'all', TODAY)[0]!.said, '90 min, without power or heart rate');
  const hard = weekPoints([week(-1, { minutes: 300, power: [3600, 7200, 3600, 1800, 900, 900, 0] })], 'hard', TODAY); assert.equal(hard[0]!.value, 1); assert.equal(hard[0]!.level, 5); assert.equal(hard[0]!.said, '1 hour hard, of 5 hours');
  // (rides with power and runs with a strap: what's left over isn't said to have had neither)
  assert.equal(weekPoints([week(0, { minutes: 240, power: [3600, 7200, 0, 0, 0, 0, 0], heart: [1800, 1800, 0, 0, 0] })], 'all', TODAY)[0]!.said, '4 hours: 3 hours easy and 1 hour measured another way, or not at all'); assert.equal(weekPoints([week(0, { minutes: 240, power: [3600, 7200, 0, 0, 0, 0, 0] })], 'all', TODAY)[0]!.said, '4 hours: 3 hours easy and 1 hour without power or heart rate');
});
test('the mix, and what to make of it', () => {
  const m = mixOf([week(-1, { minutes: 300, power: [3600, 9900, 1800, 1800, 900, 0, 0] })])!; assert.deepEqual([m.easy, m.middle, m.hard].map((x) => Math.round(x * 100)), [75, 10, 15]); assert.equal(mixSaid(m), 'Mostly easy, with some that’s properly hard. That’s a mix that works.'); assert.equal(mixSaid({ easy: .5, middle: .35, hard: .15, minutes: 300 }), 'A lot of it’s in the middle, which tires you without making you much fitter. More of it easy, and a little of it harder, would do more.'); assert.equal(mixSaid({ easy: .55, middle: .1, hard: .35, minutes: 300 }), 'A lot of it’s hard. More easy hours around the hard ones would let you do them better.'); assert.equal(mixSaid({ easy: .97, middle: .02, hard: .01, minutes: 300 }), 'Nearly all of it’s easy. One harder session a week would bring your fitness on.'); assert.match(mixSaid({ easy: .7, middle: .17, hard: .13, minutes: 300 }), /^A fair mix/);
  assert.equal(mixOf([week(0)]), null); assert.equal(mixOf([]), null);
});
test('weeks in a row, and how much of the plan was done', () => {
  assert.equal(rowSaid(0, []), 'Two or more in a week starts a run of weeks.'); assert.equal(rowSaid(1, [week(0)]), 'One week so far with two or more in it.'); assert.equal(rowSaid(9, []), 'Nine weeks in a row with two or more in each.'); assert.equal(rowSaid(2, [week(-9), week(-8), week(-7), week(-6), week(-5, { count: 1 }), week(-1), week(0)]), 'Two weeks in a row with two or more in each. Your longest in the last year is four.');
  assert.equal(trainedSaid([week(-1, { minutes: 330 }), week(0, { minutes: 90 })], TODAY), '5 h 30 min in a usual week'); assert.equal(trainedSaid([], TODAY), ''); assert.equal(trainedSaid([week(-5), week(-4, { minutes: 0, count: 0 }), week(-3, { minutes: 0, count: 0 }), week(-2, { minutes: 0, count: 0 }), week(-1), week(0)], TODAY), 'You’ve trained in two of the last five weeks');
  const s = (n: number, state: Session['state']): Session => ({ ...session, id: `s${n}${state}`, day: on(n), state }), all = [s(-9, 'done'), s(-8, 'done'), s(-7, 'reduced'), s(-5, 'missed'), s(-2, 'skipped'), s(0, 'planned'), s(2, 'planned')], d = planDone(all, TODAY)!; assert.deepEqual(d, { of: 5, done: 2, less: 1, not: 2 }); assert.equal(planSaid(d), 'You did three of the five sessions planned, one of them shorter or easier.'); assert.equal(planDone([s(0, 'planned')], TODAY), null); assert.equal(planSaid({ of: 1, done: 1, less: 0, not: 0 }), 'You did the one session planned.'); assert.equal(planSaid({ of: 1, done: 0, less: 0, not: 1 }), 'You didn’t do the one session planned.'); assert.equal(planSaid({ of: 6, done: 6, less: 0, not: 0 }), 'You did all six sessions planned.'); assert.equal(planSaid({ of: 6, done: 0, less: 0, not: 6 }), 'You did none of the six sessions planned.');
});

/* ---- the engine, and a goal ---- */
test('FTP as it’s changed: a step at a time, up to today', () => {
  const all = [entry('ftp', '2026-10-04', 250), entry('ftp', '2026-06-01', 242), entry('weight', '2026-10-05', 64)], p = ftpPoints(all, 'ftp', TODAY); assert.equal(p[0]!.at, '1 June'); assert.equal(p[0]!.said, '242 W, set by you'); assert.equal(p.at(-1)!.value, 250); assert.match(p.at(-1)!.at, /^Today$/); assert.equal(p.find((x) => x.at.startsWith('28 September') || x.value === 242)!.value, 242); assert.ok(p.length > 5 && p.length < 80); assert.deepEqual(ftpPoints([], 'ftp', TODAY), []); assert.equal(p[0]!.tick, 'Jun'); assert.equal(ftpPoints([entry('ftp', '2026-11-29', 246)], 'ftp', TODAY)[0]!.tick, '29 Nov');
  assert.equal(ftpSaid(all, 'ftp', TODAY), 'Up 8 W since 1 June.'); assert.equal(ftpSaid([entry('ftp', '2026-06-01', 250), entry('ftp', '2026-08-01', 262), entry('ftp', '2026-11-10', 250), entry('ftp', '2026-12-01', 250)], 'ftp', TODAY), 'It’s been this since 10 November.'); assert.equal(ftpSaid([entry('ftp', '2025-06-01', 250), entry('ftp', '2025-09-01', 250)], 'ftp', TODAY), 'It’s been this for over a year.');
  // (someone who swims has a pace of their own)
  const swims = [entry('swim', '2026-10-04', 95), entry('swim', '2026-06-01', 98)]; assert.equal(ftpSaid(swims, 'swim', TODAY), '3 seconds quicker for 100 m since 1 June.'); assert.equal(ftpPoints(swims, 'swim', TODAY).at(-1)!.said, '1:35 for 100 m'); assert.ok(ftpPoints(swims, 'swim', TODAY).at(-1)!.value! > ftpPoints(swims, 'swim', TODAY)[0]!.value!); assert.equal(ftpSaid(all.slice(0, 1), 'ftp', TODAY), 'It’s been this since 4 October.'); assert.equal(ftpSaid([entry('run', '2026-10-04', 292), entry('run', '2026-06-01', 300)], 'run', TODAY), '8 seconds a km quicker since 1 June.');
});
test('watts at the same heartbeat, and how many more rides that needs', () => {
  const pts = [{ day: on(-22), value: 1.28 }, { day: on(-10), value: 1.3 }, { day: on(-6), value: 1.31 }, { day: on(-1), value: 1.35 }], p = beatPoints(pts, 140, TODAY); assert.deepEqual(p.map((x) => x.value), [179.2, 182, 183.4, 189]); assert.equal(p[3]!.said, '189 W at 140 beats a minute'); assert.equal(p[3]!.at, 'Yesterday'); assert.equal(beatSaid(pts, 140), 'Now 186 W at 140 beats a minute, 5 more than at the start.'); assert.equal(beatSaid(pts.map((x) => ({ ...x, value: 1.3 })), 140), '182 W at 140 beats a minute, all the way through.');
  assert.equal(moreNeeded(0), 'Four steady rides of 20 minutes or longer, with power and a heart-rate strap, and this shows how it’s changing.'); assert.equal(moreNeeded(2), 'Two more steady rides with power and a heart-rate strap, 20 minutes or longer.'); assert.equal(moreNeeded(3), 'One more steady ride with power and a heart-rate strap, 20 minutes or longer.'); assert.equal(moreNeeded(4), '');
});
test('how well they hold on after two hours', () => {
  const a = answers['fitness.activity'], long = { ...a, minutes: 240, day: on(-9), sums: { ...a.sums!, late20: 214, drift: 3.1 } } as typeof a; const s = afterTwoHours(long, 238, TODAY)!; assert.equal(s.share, 214 / 238); assert.equal(s.say, '214 W for 20 minutes after two hours of riding, 90% of your best when fresh.'); assert.equal(s.more, 'Your heart rate rose 3% against your power by the second half. Under 5% means you’re well trained for long days.'); assert.match(afterTwoHours({ ...long, sums: { ...long.sums!, drift: 8.4 } } as typeof a, 238, TODAY)!.more, /^Your heart rate rose 8% .* Longer easy rides bring that down\.$/); assert.equal(afterTwoHours(a, 238, TODAY), null); assert.equal(afterTwoHours(null, 238, TODAY), null); assert.equal(afterTwoHours(long, 0, TODAY)!.say, '214 W for 20 minutes after two hours of riding.');
});
test('a goal, by when, and whether they’ll be in time', () => {
  assert.equal(goalSaid(goal, TODAY), '265 W by 1 May'); assert.equal(goalSaid({ ...goal, by: undefined }, TODAY), '265 W'); assert.equal(goalSaid({ ...goal, kind: 'kilo', value: 4.2, by: '2027-09-20' }, TODAY), '4.2 W/kg by 20 September 2027');
  assert.equal(goalOf(goal, TODAY), 'At this rate, early April: in good time.'); assert.equal(goalOf({ ...goal, by: '2027-02-01' }, TODAY), 'At this rate, early April: later than you’d like.'); assert.equal(goalOf({ ...goal, by: undefined, expect: '2027-07-14' }, TODAY), 'At this rate, mid-July.'); assert.equal(goalOf({ ...goal, say: '15 watts to go.', expect: null }, TODAY), '15 watts to go. There’s no saying when just yet.'); assert.equal(goalOf({ ...goal, reached: on(-4) }, TODAY), 'You got there on 18 December.'); assert.equal(goalOf({ ...goal, by: on(-1), expect: null }, TODAY), 'That day has gone. Choose another, or let it go.');
  // (their rides say they could now, and nobody's told that there's no saying when)
  const close = { ...goal, say: '15 watts to go.', expect: null }, there = '15 watts to go. Your rides say 270 W already: use that, and you’re there.'; assert.equal(goalOf(close, TODAY, { ftp: 270 }), there); assert.equal(goalOf(close, TODAY, { ftp: goal.value }), there.replace('270', String(goal.value))); assert.match(goalOf(close, TODAY, { ftp: goal.value - 1 }), /There’s no saying when just yet\.$/); assert.equal(goalOf({ ...goal, reached: on(-4) }, TODAY, { ftp: 270 }), 'You got there on 18 December.');
  assert.equal(goalOf({ ...close, kind: 'kilo', value: 4.2 }, TODAY, { ftp: 270, weight: 64 }), there); assert.match(goalOf({ ...close, kind: 'kilo', value: 4.3 }, TODAY, { ftp: 270, weight: 64 }), /no saying when/); assert.match(goalOf({ ...close, kind: 'kilo', value: 4.2 }, TODAY, { ftp: 270 }), /no saying when/);
  // (one that's let go and wanted back has the day it had, gone or not: InFlite knows it for an hour)
  assert.deepEqual(wholeOf({ ...goal, sport: undefined, by: on(-1) }), { kind: 'ftp', value: goal.value, by: on(-1) });
  assert.equal(monthPart('2027-07-04', TODAY), 'early July'); assert.equal(monthPart('2027-07-14', TODAY), 'mid-July'); assert.equal(monthPart('2027-07-29', TODAY), 'late July'); assert.equal(monthPart('2028-07-14', TODAY), 'mid-July 2028');
});

/* ---- a year ---- */
test('a year in figures, its months, and what stood out', () => {
  assert.deepEqual(yearFigures(year), [{ value: '206', label: 'hours' }, { value: '5,120 km', label: 'distance' }, { value: '61,200 m', label: 'climbing' }, { value: '148', label: 'activities' }]); assert.deepEqual(yearFigures({ ...year, count: 1, secs: 3600, ascent: 0, dist: 0 }), [{ value: '1', label: 'hour' }, { value: '1', label: 'activity' }]); assert.equal(yearFigures({ ...year, secs: 1500 })[0]!.value, '25'); assert.equal(yearFigures({ ...year, secs: 1500 })[0]!.label, 'minutes');
  const h = highlights(year, TODAY, HOME); assert.deepEqual(h.map((x) => [x.title, x.end, x.href]), [['Longest', '6 h 5 min', '/fitness/activities/itm_long'], ['Biggest week', '12 hours', undefined], ['Best 20 minutes', '252 W', '/fitness/activities/itm_loop0'], ['Fittest', '58', undefined]]); assert.equal(h[0]!.detail, 'To the sea and back, 142 km, 18 July'); assert.equal(h[1]!.detail, '13 to 19 July'); assert.deepEqual(highlights({ ...year, longest: null, bigWeek: null, best20: null, peak: null }, TODAY, HOME), []);
  // (a morning in Sydney is still the day before in London)
  const early = { ...year, longest: { ...year.longest!, start: '2026-07-17T21:30:00.000Z' } }; assert.match(highlights(early, TODAY, 'Australia/Sydney')[0]!.detail, /18 July$/); assert.match(highlights(early, TODAY, HOME)[0]!.detail, /17 July$/);
  assert.deepEqual(['1969', '1970', '2026', '2027', '20', 'x', undefined].map((y) => isYear(y, 2026)), [false, true, true, false, false, false, false]);
  assert.equal(monthPoints(year, TODAY).length, 12); assert.equal(monthPoints(year, TODAY)[6]!.said, '20 hours');
});
test('the picture of a year says the same as the page', () => {
  const p = pictureOf(year, true, TODAY, HOME); assert.equal(p.title, 'My 2026 so far'); assert.deepEqual(p.big, ['206', 'hours']); assert.equal(p.line, '148 activities on 139 days: 5,120\u00a0km, and 61,200\u00a0m of climbing.'); assert.equal(p.months.length, 12); assert.equal(p.rows.length, 4); assert.equal(pictureOf(year, false, TODAY, HOME).title, 'My 2026'); assert.equal(pictureOf({ ...year, count: 1, days: 1, dist: 0, ascent: 0 }, false, TODAY, HOME).line, '1 activity on 1 day.');
  // (a name a watch made has a place in it, or a time of day, and this goes to anybody)
  const named = (name: string) => pictureOf({ ...year, longest: { ...year.longest!, name } }, true, TODAY, HOME).rows[0]![2]; assert.equal(named('Little Marsh Road Cycling'), 'Road Cycling, 142 km, 18 July'); assert.equal(named('Morning Ride'), 'Ride, 142 km, 18 July'); assert.equal(named('To the sea and back'), 'To the sea and back, 142 km, 18 July');
});

/* ---- units, and odd answers ---- */
/** Everything here that has a figure in it. */
const everything = (): string => { const got = { ...answers['fitness.progress'], numbers: [entry('run', '2026-11-01', 292)] }, y: YearReview = year, b: FitBrief = brief; return JSON.stringify([tilesOf(got, TODAY), yearFigures(y), highlights(y, TODAY, HOME), pictureOf(y, true, TODAY, HOME), curveOf([{ at: 5000, value: 1490, id: b.id, day: TODAY }], [], 'run', TODAY).points.map((x) => x.said), ftpSaid([entry('run', '2026-10-04', 292), entry('run', '2026-06-01', 300)], 'run', TODAY), paceName(95, 'swim'), monthsAgainst(y, y, TODAY)]); };
test('in every unit there is to choose, and only the distance changes any of it', () => {
  const usual = everything(), each: Partial<Units>[] = [{ temp: 'f' }, { speed: 'mph' }, { speed: 'ms' }, { speed: 'kn' }, { rain: 'in' }, { pressure: 'inhg' }, { pressure: 'mmhg' }]; for (const o of each) { units.value = { ...METRIC, ...o }; assert.equal(everything(), usual, JSON.stringify(o)); }
  units.value = { ...METRIC, distance: 'mi' }; const miles = everything(); assert.notEqual(miles, usual); assert.doesNotMatch(miles, /\d km\b|a km\b|\d m of climbing/); assert.match(miles, /3,181 miles/); assert.match(miles, /200,787 ft/); assert.equal(paceName(292, 'run'), '7:50 a mile'); assert.equal(ftpSaid([entry('run', '2026-10-04', 292), entry('run', '2026-06-01', 300)], 'run', TODAY), '13 seconds a mile quicker since 1 June.'); assert.equal(paceName(95, 'swim'), '1:35 for 100 m');
});
test('nothing here ever says NaN, undefined or null', () => {
  const empty: Got = { days: [], ahead: [], weeks: [], curve: [], before: [], model: null, efficiency: [], numbers: [], says: [] };
  const said = JSON.stringify([tilesOf(empty, TODAY), storyOf({ ...empty, today: TODAY, length: '3m' }), heatOf([], TODAY, 26), heatSaid([], TODAY, 26), curveOf([], [], 'swim', TODAY).said, weekPoints([], 'all', TODAY), rowSaid(0, []), highlights({ ...year, longest: { name: '', start: `${TODAY}T10:00:00Z`, secs: 100, dist: 0 } }, TODAY, HOME), nightSaid([], 'rest', {}), beatSaid([], 140)]); assert.doesNotMatch(said, /NaN|undefined|Infinity/);
  assert.equal(ZONES.length, 7);
});
