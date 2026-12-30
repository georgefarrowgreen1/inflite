import { test } from 'node:test'; import assert from 'node:assert/strict';
import { DAY, HOUR, MIN, addDays, birthdayOf, dayAt, daysFrom, eachDay, happens, instantAt, instantOn, isDay, isZone, monthOf, nextBirthday, nextDay, offsetAt, repeatDays, startOf, timeAt, wallAt, wallOf, weekday, windowOf, zoneOr, type Repeat } from '../src/views/when.ts';
const at = (s: string) => Date.parse(s), iso = (n: number | undefined) => n === undefined ? undefined : new Date(n).toISOString().slice(0, 16) + 'Z';
const take = (r: Repeat, first: string, n: number, from?: string, short?: 'last' | 'skip') => { const out: string[] = []; for (const d of repeatDays(r, first, from, short)) { out.push(d); if (out.length === n) break; } return out; };
const LON = 'Europe/London', NYC = 'America/New_York', LHI = 'Australia/Lord_Howe';
// when each zone's clocks change in 2026: the instant, and how far the clocks jump in minutes
const changes = [[LON, '2026-03-29T01:00:00Z', 60], [LON, '2026-10-25T01:00:00Z', -60], [NYC, '2026-03-08T07:00:00Z', 60], [NYC, '2026-11-01T06:00:00Z', -60], [LHI, '2026-04-04T15:00:00Z', -30], [LHI, '2026-10-03T15:30:00Z', 30]] as const;

test('clocks: an instant goes to the wall and back, every five minutes for two days round each change', () => {
  for (const [zone, when, jump] of changes) for (let t = at(when) - DAY; t < at(when) + DAY; t += 5 * MIN) {
    const back = instantAt(zone, wallAt(zone, t));
    // (the second time a clock reads something, the first is what's meant)
    const again = jump < 0 && t >= at(when) && t < at(when) - jump * MIN; assert.equal(back, again ? t + jump * MIN : t, `${zone} ${iso(t)}`);
  }
});
test('clocks: the change itself, minute by minute', () => {
  for (const [zone, when, jump] of changes) { const t = at(when); assert.equal(offsetAt(zone, t) - offsetAt(zone, t - 1), jump * MIN, `${zone} ${when}`); assert.equal(offsetAt(zone, t - 1), offsetAt(zone, t - HOUR)); }
  assert.equal(timeAt(LON, at('2026-03-29T00:59:00Z')), '00:59'); assert.equal(timeAt(LON, at('2026-03-29T01:00:00Z')), '02:00');
  assert.equal(timeAt(LHI, at('2026-10-03T15:29:00Z')), '01:59'); assert.equal(timeAt(LHI, at('2026-10-03T15:30:00Z')), '02:30');
  assert.equal(timeAt(NYC, at('2026-11-01T05:59:00Z')), '01:59'); assert.equal(timeAt(NYC, at('2026-11-01T06:00:00Z')), '01:00');
});
test('a time the clocks skip is as long after as was skipped; one they repeat is the first', () => {
  assert.equal(iso(instantOn(LON, '2026-03-29', '01:30')), '2026-03-29T01:30Z'); assert.equal(timeAt(LON, instantOn(LON, '2026-03-29', '01:30')), '02:30');
  assert.equal(iso(instantOn(NYC, '2026-03-08', '02:15')), '2026-03-08T07:15Z'); assert.equal(timeAt(LHI, instantOn(LHI, '2026-10-04', '02:10')), '02:40');
  assert.equal(iso(instantOn(LON, '2026-10-25', '01:30')), '2026-10-25T00:30Z'); assert.equal(iso(instantOn(NYC, '2026-11-01', '01:30')), '2026-11-01T05:30Z'); assert.equal(iso(instantOn(LHI, '2026-04-05', '01:45')), '2026-04-04T14:45Z');
});
test('days are 23, 24 or 25 hours long, and half hours on Lord Howe', () => {
  const long = (z: string, d: string) => (startOf(z, addDays(d, 1)) - startOf(z, d)) / HOUR;
  assert.deepEqual([long(LON, '2026-03-29'), long(LON, '2026-10-25'), long(LON, '2026-10-26')], [23, 25, 24]);
  assert.deepEqual([long(NYC, '2026-03-08'), long(NYC, '2026-11-01')], [23, 25]); assert.deepEqual([long(LHI, '2026-04-05'), long(LHI, '2026-10-04')], [24.5, 23.5]);
  // a year of days, end to end, with no gap and nothing counted twice
  for (const z of [LON, NYC, LHI, 'America/Sao_Paulo', 'Asia/Kathmandu', 'Pacific/Chatham']) { let sum = 0; for (const d of eachDay('2026-01-01', '2027-01-01')) { assert.equal(dayAt(z, startOf(z, d)), d); assert.equal(dayAt(z, startOf(z, d) - 1), addDays(d, -1)); sum += long(z, d); } assert.equal(sum, 365 * 24, z); }
});
test('a day with no midnight starts when it starts', () => { const t = startOf('America/Sao_Paulo', '2018-11-04'); assert.equal(timeAt('America/Sao_Paulo', t), '01:00'); assert.equal(dayAt('America/Sao_Paulo', t - 1), '2018-11-03'); });
test('calendar arithmetic', () => {
  assert.equal(addDays('2028-02-28', 1), '2028-02-29'); assert.equal(addDays('2026-03-01', -1), '2026-02-28'); assert.equal(daysFrom('2026-03-28', '2026-03-30'), 2); assert.equal(weekday('2026-12-21'), 1); assert.equal(weekday('2026-12-27'), 7);
  assert.ok(isDay('2028-02-29') && !isDay('2026-02-29') && !isDay('2026-13-01') && !isDay('26-01-01')); assert.deepEqual(monthOf('2026-12-21'), { from: '2026-12-01', to: '2027-01-01' });
  assert.ok(isZone(LHI) && !isZone('Mars/Olympus')); assert.equal(zoneOr('Mars/Olympus', undefined, NYC), NYC); assert.equal(zoneOr(undefined), LON);
});

test('repeats: days, weeks, fortnights, chosen weekdays', () => {
  assert.deepEqual(take({ every: 'day', interval: 3 }, '2026-12-30', 3), ['2026-12-30', '2027-01-02', '2027-01-05']);
  assert.deepEqual(take({ every: 'week', interval: 1 }, '2026-12-21', 3), ['2026-12-21', '2026-12-28', '2027-01-04']);
  assert.deepEqual(take({ every: 'week', interval: 2, on: [5, 1] }, '2026-12-23', 4), ['2026-12-23', '2026-12-25', '2027-01-04', '2027-01-08'], 'the first is where it was put, then every other week from Monday');
  assert.deepEqual(take({ every: 'week', interval: 1, on: [7] }, '2026-12-27', 2), ['2026-12-27', '2027-01-03']);
});
test('repeats on 29, 30 and 31: the last day of a short month, or nothing where the source would show nothing', () => {
  const m: Repeat = { every: 'month', interval: 1 };
  assert.deepEqual(take(m, '2027-01-31', 5), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31']);
  assert.deepEqual(take(m, '2027-01-31', 4, undefined, 'skip'), ['2027-01-31', '2027-03-31', '2027-05-31', '2027-07-31']);
  assert.deepEqual(take(m, '2028-01-29', 2), ['2028-01-29', '2028-02-29']); assert.deepEqual(take(m, '2027-01-29', 3, undefined, 'skip'), ['2027-01-29', '2027-03-29', '2027-04-29']); assert.deepEqual(take(m, '2027-01-30', 3), ['2027-01-30', '2027-02-28', '2027-03-30']);
  assert.deepEqual(take({ every: 'month', interval: 1, day: 31 }, '2027-02-28', 3), ['2027-02-28', '2027-03-31', '2027-04-30'], 'moved on to February, it still means the 31st');
  assert.deepEqual(take({ every: 'month', interval: 1, day: 31 }, '2026-11-30', 4, undefined, 'skip'), ['2026-11-30', '2026-12-31', '2027-01-31', '2027-02-28'], 'a calendar that says “the last day” means it');
  assert.deepEqual(take({ every: 'month', interval: 3 }, '2026-11-30', 3), ['2026-11-30', '2027-02-28', '2027-05-30']);
  assert.deepEqual(take({ every: 'year', interval: 1 }, '2028-02-29', 5), ['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']); assert.deepEqual(take({ every: 'year', interval: 1 }, '2028-02-29', 2, undefined, 'skip'), ['2028-02-29', '2032-02-29']);
});
test('repeats end: until is included, count counts from the start wherever you look from', () => {
  assert.deepEqual(take({ every: 'day', interval: 1, until: '2026-12-23' }, '2026-12-21', 9), ['2026-12-21', '2026-12-22', '2026-12-23']);
  assert.deepEqual(take({ every: 'week', interval: 1, on: [1, 3], count: 3 }, '2026-12-21', 9), ['2026-12-21', '2026-12-23', '2026-12-28']); assert.deepEqual(take({ every: 'week', interval: 1, on: [1, 3], count: 3 }, '2026-12-21', 9, '2026-12-24'), ['2026-12-28']);
  assert.deepEqual(take({ every: 'month', interval: 1, count: 3 }, '2027-01-31', 9, undefined, 'skip'), ['2027-01-31', '2027-03-31', '2027-05-31'], 'a month skipped isn’t counted');
  assert.equal(nextDay({ every: 'month', interval: 1 }, '2027-01-31', '2027-02-28'), '2027-03-31'); assert.equal(nextDay({ every: 'week', interval: 1, count: 2 }, '2026-12-21', '2026-12-28'), null);
  assert.deepEqual(take({ every: 'month', interval: 12, day: 30 }, '2027-02-28', 9, undefined, 'last').slice(0, 2), ['2027-02-28', '2028-02-29']);
});
test('looking from far ahead gives the same days as counting there', () => {
  const rules: Repeat[] = [{ every: 'day', interval: 7 }, { every: 'week', interval: 3, on: [2, 6] }, { every: 'month', interval: 5 }, { every: 'year', interval: 1 }, { every: 'month', interval: 1 }];
  for (const r of rules) for (const short of ['last', 'skip'] as const) for (const first of ['2020-02-29', '2019-12-31', '2020-08-30']) { const all = take(r, first, 900, undefined, short); for (const from of ['2020-03-01', '2024-02-28', '2026-10-25']) assert.deepEqual(take(r, first, 5, from, short), all.filter((d) => d >= from).slice(0, 5), `${JSON.stringify(r)} ${short} ${first} ${from}`); }
});

const seen = (z: string, days: [string, string], s: Parameters<typeof happens>[0], own = z, o: Parameters<typeof happens>[3] = {}) => happens(s, own, windowOf(z, ...days), o).map((x) => `${iso(x.starts)}/${iso(x.ends)}`);
test('a weekly 09:00 stays at 09:00 when the clocks change', () => {
  const s = { starts: at('2026-03-23T09:00:00Z'), ends: at('2026-03-23T10:00:00Z') };
  assert.deepEqual(seen(LON, ['2026-03-23', '2026-04-07'], s, LON, { repeat: { every: 'week', interval: 1 } }), ['2026-03-23T09:00Z/2026-03-23T10:00Z', '2026-03-30T08:00Z/2026-03-30T09:00Z', '2026-04-06T08:00Z/2026-04-06T09:00Z']);
  const y = { starts: at('2026-10-26T13:00:00Z'), ends: at('2026-10-26T14:00:00Z') };
  assert.deepEqual(seen(NYC, ['2026-10-26', '2026-11-03'], y, NYC, { repeat: { every: 'week', interval: 1 } }), ['2026-10-26T13:00Z/2026-10-26T14:00Z', '2026-11-02T14:00Z/2026-11-02T15:00Z']);
  const h = { starts: at('2026-09-26T22:30:00Z'), ends: at('2026-09-26T23:30:00Z') }; // 09:00 on Sunday on Lord Howe
  assert.deepEqual(seen(LHI, ['2026-09-27', '2026-10-12'], h, LHI, { repeat: { every: 'week', interval: 1 } }).map((x) => x.slice(0, 17)), ['2026-09-26T22:30Z', '2026-10-03T22:00Z', '2026-10-10T22:00Z']);
});
test('a New York meeting seen from London moves in the weeks their clocks disagree', () => {
  const s = { starts: at('2026-03-02T14:00:00Z'), ends: at('2026-03-02T14:30:00Z') };
  assert.deepEqual(happens(s, NYC, windowOf(LON, '2026-03-02', '2026-04-01'), { repeat: { every: 'week', interval: 1 } }).map((x) => timeAt(LON, x.starts!)), ['14:00', '13:00', '13:00', '13:00', '14:00']);
});
test('a repeat in the hour that’s skipped or repeated', () => {
  const daily = { repeat: { every: 'day', interval: 1 } as Repeat };
  assert.deepEqual(seen(LON, ['2026-03-28', '2026-03-31'], { starts: at('2026-03-01T01:30:00Z'), ends: at('2026-03-01T02:00:00Z') }, LON, daily), ['2026-03-28T01:30Z/2026-03-28T02:00Z', '2026-03-29T01:30Z/2026-03-29T02:00Z', '2026-03-30T00:30Z/2026-03-30T01:00Z']);
  assert.deepEqual(seen(LON, ['2026-10-24', '2026-10-27'], { starts: at('2026-10-01T00:30:00Z'), ends: at('2026-10-01T01:15:00Z') }, LON, daily), ['2026-10-24T00:30Z/2026-10-24T01:15Z', '2026-10-25T00:30Z/2026-10-25T02:15Z', '2026-10-26T01:30Z/2026-10-26T02:15Z'], 'once on the long night, and until 02:15 on the clock');
});
test('a night shift ends when the clock says, on short nights and long ones', () => {
  const s = { starts: at('2026-01-01T22:00:00Z'), ends: at('2026-01-02T06:00:00Z') }, o = { repeat: { every: 'day', interval: 1 } as Repeat };
  assert.deepEqual(seen(LON, ['2026-03-29', '2026-03-30'], s, LON, o), ['2026-03-28T22:00Z/2026-03-29T05:00Z', '2026-03-29T21:00Z/2026-03-30T05:00Z']);
  assert.deepEqual(seen(LON, ['2026-10-25', '2026-10-26'], s, LON, o), ['2026-10-24T21:00Z/2026-10-25T06:00Z', '2026-10-25T22:00Z/2026-10-26T06:00Z']);
});
test('removed and moved repeats stay gone, even once the series is at another time', () => {
  const s = { starts: at('2026-03-23T10:00:00Z') }, o = { repeat: { every: 'week', interval: 1 } as Repeat, except: ['2026-03-30T08:00:00Z', 'nonsense'] };
  assert.deepEqual(seen(LON, ['2026-03-23', '2026-04-07'], s, LON, o), ['2026-03-23T10:00Z/undefined', '2026-04-06T09:00Z/undefined']);
  assert.deepEqual(happens({ allDay: '2026-05-01' }, NYC, windowOf(NYC, '2026-05-01', '2026-05-05'), { repeat: { every: 'day', interval: 1 }, except: ['2026-05-02T00:00:00Z', '2026-05-03T04:00:00Z'] }).map((x) => x.day), ['2026-05-01', '2026-05-04']);
});
test('all-day is a date, not an instant: the same day whoever looks', () => {
  for (const z of [LON, NYC, LHI, 'Pacific/Kiritimati']) { assert.equal(happens({ allDay: '2026-12-25' }, LON, windowOf(z, '2026-12-25', '2026-12-26')).length, 1, z); assert.equal(happens({ allDay: '2026-12-25' }, LON, windowOf(z, '2026-12-26', '2026-12-27')).length, 0, z); assert.equal(happens({ allDay: '2026-12-25' }, LON, windowOf(z, '2026-12-24', '2026-12-25')).length, 0, z); }
  const w = { allDay: '2026-12-24', allDayUntil: '2026-12-26' }; for (const [d, n] of [['2026-12-23', 0], ['2026-12-24', 1], ['2026-12-26', 1], ['2026-12-27', 0]] as const) assert.equal(happens(w, LON, windowOf(LON, d, addDays(d, 1))).length, n, d);
  assert.deepEqual(happens(w, LON, windowOf(LON, '2027-12-26', '2027-12-27'), { repeat: { every: 'year', interval: 1 } }), [{ day: '2027-12-24', allDay: '2027-12-24', allDayUntil: '2027-12-26' }]);
});
test('what touches a day', () => {
  const w = windowOf(LON, '2026-12-21', '2026-12-22'), on = (starts: string, ends?: string) => happens({ starts: at(starts), ends: ends ? at(ends) : undefined }, LON, w).length;
  assert.equal(on('2026-12-20T22:00:00Z', '2026-12-21T00:00:00Z'), 0, 'ended at midnight'); assert.equal(on('2026-12-20T22:00:00Z', '2026-12-21T00:01:00Z'), 1); assert.equal(on('2026-12-21T00:00:00Z'), 1); assert.equal(on('2026-12-22T00:00:00Z'), 0); assert.equal(on('2026-12-21T12:00:00Z', '2026-12-21T12:00:00Z'), 1); assert.equal(on('2026-12-01T12:00:00Z', '2027-01-21T12:00:00Z'), 1);
});
test('every day of a year holds each daily repeat once, in every zone', () => {
  for (const z of [LON, NYC, LHI]) for (const time of ['00:00', '01:30', '02:15', '23:45']) { const starts = instantOn(z, '2026-01-01', time); for (const d of eachDay('2026-01-01', '2027-01-01')) assert.equal(happens({ starts }, z, windowOf(z, d, addDays(d, 1)), { repeat: { every: 'day', interval: 1 } }).length, 1, `${z} ${time} ${d}`); }
});
test('a clock that’s past the last day there’s a way to write is still on it, and a repeat from there is over', () => {
  const s = at('9999-12-31T23:30:00Z'); assert.equal(dayAt('Asia/Tokyo', s), '9999-12-31'); assert.equal(timeAt('Asia/Tokyo', s), '08:30'); assert.equal(addDays('9999-12-31', 1), '9999-12-31');
  for (const every of ['day', 'week', 'month', 'year'] as const) assert.deepEqual(happens({ starts: s }, 'Asia/Tokyo', windowOf(LON, '2026-12-30', '2027-01-01'), { repeat: { every, interval: 1 } }), [], every);
});
test('birthdays: with and without a year, and on 29 February', () => {
  assert.deepEqual(nextBirthday('1990-12-21', '2026-12-21'), { date: '2026-12-21', turns: 36 }); assert.deepEqual(nextBirthday('1990-12-20', '2026-12-21'), { date: '2027-12-20', turns: 37 }); assert.deepEqual(nextBirthday('--01-05', '2026-12-21'), { date: '2027-01-05' }); assert.deepEqual(nextBirthday('---01-05', '2026-12-21'), { date: '2027-01-05' });
  assert.deepEqual(nextBirthday('2000-02-29', '2027-01-01'), { date: '2027-02-28', turns: 27 }); assert.deepEqual(nextBirthday('2000-02-29', '2028-01-01'), { date: '2028-02-29', turns: 28 }); assert.equal(birthdayOf('1990-02-30'), null); assert.equal(birthdayOf(undefined), null); assert.equal(wallOf('2026-01-01'), Date.UTC(2026, 0, 1));
});
