// Finding times for several things at once: clear of the day, of each other, of the road there, of the rain and the dark, and of what someone keeps clear.
import test from 'node:test'; import assert from 'node:assert/strict';
import { times, type Likes, type Offer, type Wish } from '../src/times.ts';
import { shape, type Forecast } from '../src/views/weather.ts';
import { HOUR, MIN, addDays, dayAt, timeAt, weekday } from '../src/views/when.ts';
import { at, home, meteo } from './scene.ts';

const zone = 'Europe/London', MON = '2026-12-21', SUN = '2026-12-27', now = Date.parse(at(MON, '06:00')), t = (day: string, time: string, z = zone) => Date.parse(at(day, time, z));
const plain: Likes = { before: null, room: 15, clear: [] }, near = { lat: 50.87, lon: .06 }, far = { lat: 51.157, lon: -.161 };
type On = Parameters<typeof times>[1];
const on = (o: Partial<On> = {}): On => ({ zone, now, busy: [], likes: plain, home, forecast: null, ...o });
const wish = (o: Partial<Wish> = {}): Wish => ({ key: 'a', minutes: 60, from: MON, to: MON, ...o }), only = (w: Partial<Wish>, o: Partial<On> = {}) => times([wish(w)], on(o))[0]!;
const busy = (...all: [string, string][]) => all.map(([a, b]): [number, number] => [t(MON, a), t(MON, b)]);
/** "Mon 09:00", as their clocks have it. */
const when = (s: string, z = zone) => `${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][weekday(dayAt(z, Date.parse(s))) - 1]} ${timeAt(z, Date.parse(s))}`, whens = (o: Offer, z = zone) => o.times.map((x) => when(x.start, z)), first = (o: Offer, z = zone) => whens(o, z)[0];
/** `wet`: the hours it rains in, from Monday's midnight. The sun's up from 08:00 to 16:00. */
const sky = (wet: number[] = [], days = 7, code = 2): Forecast => shape(meteo(zone, MON, days, { wet, code }), now), hours = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);

test('with nothing in the way it’s the earliest, on up to three days, and never before seven or past nine', () => {
  const o = only({ to: SUN }); assert.deepEqual(whens(o), ['Mon 07:00', 'Tue 07:00', 'Wed 07:00']); assert.deepEqual(o, { key: 'a', times: o.times }); assert.deepEqual(Object.keys(o.times[0]!), ['start', 'end']); assert.equal(Date.parse(o.times[0]!.end) - Date.parse(o.times[0]!.start), HOUR);
  assert.deepEqual(whens(only({ minutes: 14 * 60 })), ['Mon 07:00']); assert.deepEqual(only({ minutes: 14 * 60 + 1 }), { key: 'a', times: [], none: 'never' });
  assert.deepEqual(times([], on()), []); assert.equal(first(only({}, { now: t(MON, '10:07') })), 'Mon 10:15', 'nor when it’s gone by'); 
  // (it isn't that their day's full, which is what they'd be told)
  assert.deepEqual(only({ from: '2026-12-18', to: '2026-12-20' }).none, 'never'); assert.equal(only({ from: SUN, to: MON }).none, 'never'); assert.deepEqual(times([wish({ from: SUN, to: MON }), wish({ key: 'b' })], on()).map((x) => x.none), ['never', undefined]); assert.equal(only({}, { likes: { ...plain, before: '20:30' } }).none, 'never'); assert.equal(only({}, { now: t(MON, '20:30') }).none, 'never'); assert.equal(only({}, { busy: busy(['00:00', '23:00']) }).none, 'full');
});
test('it’s the nearest to when they had in mind, and the earlier of two as near', () => {
  const around = at('2026-12-23', '18:00'); assert.equal(first(only({ to: SUN, around })), 'Wed 18:00'); assert.equal(only({ to: SUN, around }).moved, undefined); assert.equal(first(only({ to: SUN, around: at('2026-12-23', '18:05') })), 'Wed 18:00');
  const o = only({ around: at(MON, '12:00') }, { busy: busy(['11:30', '13:30']) }); assert.equal(first(o), 'Mon 10:15'); assert.equal(o.moved, 'busy'); assert.equal(first(only({ around: at(MON, '12:00') }, { busy: busy(['11:15', '13:45']) })), 'Mon 10:00', 'two hours either way');
  assert.deepEqual(whens(only({ to: SUN, around })), ['Wed 18:00', 'Thu 18:00', 'Tue 18:00'], 'and the others are at the same time on the nearest days');
});
test('back to back, with room between', () => {
  const b = busy(['07:00', '09:00'], ['09:00', '10:00'], ['11:00', '21:00']); assert.equal(only({}, { busy: b }).none, 'full', 'an hour isn’t enough for an hour with room round it'); assert.equal(first(only({ minutes: 30 }, { busy: b })), 'Mon 10:15'); assert.equal(first(only({}, { busy: b, likes: { ...plain, room: 0 } })), 'Mon 10:00', 'unless they want none');
  assert.equal(first(only({}, { busy: busy(['07:00', '09:00']), likes: { ...plain, room: 40 } })), 'Mon 09:45'); assert.equal(first(only({}, { busy: busy(['07:00', '09:00']), likes: { ...plain, room: undefined as never } })), 'Mon 09:15');
  assert.deepEqual(times([wish({ key: 'a' }), wish({ key: 'b' }), wish({ key: 'c' })], on()).map((x) => first(x)), ['Mon 07:00', 'Mon 08:15', 'Mon 09:30'], 'and each is in the way of the rest');
});
test('the way there and the way back are kept clear too', () => {
  const o = only({ at: near }), x = o.times[0]!; assert.equal(when(x.leave!), 'Mon 06:40'); assert.equal(when(x.start), 'Mon 07:00'); assert.equal(o.unchecked, undefined);
  // (twenty minutes each way, and a quarter of an hour)
  assert.equal(first(only({ at: near }, { busy: busy(['07:00', '09:00']) })), 'Mon 09:45', 'there'); assert.equal(first(only({ at: near }, { busy: busy(['07:00', '09:00'], ['11:15', '21:00']) })), undefined, 'and back'); assert.equal(first(only({ at: near }, { busy: busy(['07:00', '09:00'], ['11:30', '21:00']) })), 'Mon 09:45');
  const m = only({ at: near, around: at(MON, '09:15') }, { busy: busy(['07:00', '09:00']) }); assert.equal(m.moved, 'far'); assert.equal(only({ at: near, around: at(MON, '09:00') }, { busy: busy(['07:00', '09:00']) }).moved, 'busy');
  assert.equal(only({ at: far }, { busy: busy(['07:00', '12:00'], ['13:30', '21:00']) }).none, 'far', 'there’s time for it, and none to get there'); assert.equal(first(only({ at: near }, { now: t(MON, '07:00') })), 'Mon 07:30', 'nor is it time to have left already');
  const [a, b] = times([wish({ key: 'a', at: near }), wish({ key: 'b', at: near })], on()); assert.deepEqual([first(a!), first(b!)], ['Mon 07:00', 'Mon 09:00'], 'home from one before leaving for the next');
  assert.equal(only({ at: { lat: home.lat, lon: home.lon + .0005 } }).times[0]!.leave, undefined, 'next door is no way at all');
});
test('with no home saved, or too far to say, it says the way there wasn’t checked', () => {
  const o = only({ at: near }, { home: null }); assert.deepEqual([first(o), o.unchecked, o.times[0]!.leave], ['Mon 07:00', ['travel'], undefined]); assert.deepEqual(only({ at: { lat: 41.39, lon: 2.17 } }).unchecked, ['travel']);
  assert.equal(only({}, { home: null }).unchecked, undefined, 'there’s no way to somewhere that wasn’t said'); assert.deepEqual(only({ at: near, out: true }, { home: null }).unchecked, ['weather', 'travel']);
});
test('outdoors it’s dry and light, and says so', () => {
  const o = only({ out: true }, { forecast: sky(hours(8, 11)) }); assert.equal(first(o), 'Mon 11:00'); assert.match(o.times[0]!.sky!, /^Dry/); assert.equal(o.unchecked, undefined); assert.equal(first(only({}, { forecast: sky(hours(8, 11)) })), 'Mon 07:00', 'rain is nothing to what’s indoors');
  assert.equal(only({ out: true, around: at(MON, '09:00') }, { forecast: sky(hours(8, 11)) }).moved, 'wet'); assert.equal(only({ out: true }, { forecast: sky(hours(0, 24)) }).none, 'wet'); assert.deepEqual(whens(only({ out: true, to: SUN }, { forecast: sky(hours(0, 48)) })), ['Wed 08:00', 'Thu 08:00', 'Fri 08:00']);
  assert.equal(only({ out: true, minutes: 50, around: at(MON, '10:00') }, { forecast: sky([11]) }).times[0]!.start, new Date(t(MON, '10:00')).toISOString(), 'it’s over before the rain');
});
test('it’s dark at four in December, by the forecast or by the sun itself', () => {
  for (const forecast of [sky(), null]) { const o = only({ out: true, around: at(MON, '17:00') }, { forecast }), end = Date.parse(o.times[0]!.end); assert.equal(o.moved, 'dark'); assert.ok(end <= t(MON, '16:00') && end >= t(MON, '15:30'), when(o.times[0]!.end)); }
  assert.deepEqual([undefined, '15:30'].map((x) => { const y = only({ out: true, from: '2026-12-29', to: '2026-12-29', ...(x ? { around: at('2026-12-29', x) } : {}) }).times[0]!; return `${timeAt(zone, Date.parse(y.start))} to ${timeAt(zone, Date.parse(y.end))}`; }), ['08:15 to 09:15', '15:00 to 16:00'], 'the sun’s up there just after eight and down just after four');
  assert.equal(only({ out: true, minutes: 9 * 60 }, { forecast: sky() }).none, 'dark', 'eight hours of light, and it isn’t the rain'); assert.equal(first(only({ around: at(MON, '17:00') })), 'Mon 17:00');
  const june = only({ out: true, from: '2027-06-21', to: '2027-06-21', around: at('2027-06-21', '19:30') }); assert.equal(first(june), 'Mon 19:30');
});
test('the other times keep to the time of day, and then to the nearest days', () => {
  const around = at('2026-12-23', '18:00'), on18 = (...days: number[]) => ({ busy: days.map((d): [number, number] => [t(addDays(MON, d), '17:00'), t(addDays(MON, d), '20:00')]) });
  assert.deepEqual(whens(only({ to: SUN, around }, on18(1, 3))), ['Wed 18:00', 'Fri 18:00', 'Mon 18:00'], 'two days off at six, before the next day at another time'); assert.deepEqual(whens(only({ from: '2026-12-22', to: '2026-12-24', around }, on18(1, 3))), ['Wed 18:00', 'Thu 15:45', 'Tue 15:45'], 'and as near to six as there is');
  assert.deepEqual(whens(only({ to: '2026-12-25', around }, on18(2))), ['Wed 15:45', 'Thu 18:00', 'Tue 18:00'], 'by what was asked for, though the first had to move'); assert.deepEqual(whens(only({ to: '2026-12-23' }, { busy: [...busy(['07:00', '08:45']), [t('2026-12-22', '08:30'), t('2026-12-22', '12:00')]] })), ['Mon 09:00', 'Wed 09:00', 'Tue 07:15'], 'or by the first, when nothing was');
  // (the clocks go forward on Sunday 28 March 2027, and back on 31 October)
  for (const [sat, mon] of [['2027-03-27', '2027-03-29'], ['2027-10-30', '2027-11-01']] as const) { assert.deepEqual(whens(only({ from: sat, to: mon, around: at(sat, '18:00') }, { now })), ['Sat 18:00', 'Sun 18:00', 'Mon 18:00']); assert.deepEqual(whens(only({ from: sat, to: mon, around: at(mon, '09:30') }, { now })), ['Mon 09:30', 'Sun 09:30', 'Sat 09:30']); }
  assert.deepEqual(whens(only({ from: '2027-03-27', to: '2027-03-28', around: at('2027-03-27', '01:30') }, { now, likes: { ...plain, before: '00:00' } })), ['Sat 01:30', 'Sun 02:00'], 'and the nearest there is to one that’s skipped');
});
test('when it’s only the dark that’s in the way, it says so, and never that the day is full', () => {
  const day = busy(['07:00', '16:00']), go = (o: Partial<On>, w: Partial<Wish> = {}) => only({ out: true, ...w }, o).none; assert.equal(go({ busy: day, forecast: sky() }), 'dark', 'the evening’s free'); assert.equal(go({ busy: day }), 'dark'); assert.equal(go({ busy: day, forecast: sky(hours(16, 24)) }), 'dark', 'and wet as well');
  assert.equal(go({ busy: busy(['07:00', '21:00']), forecast: sky() }), 'full'); assert.equal(go({ forecast: sky(hours(8, 16)) }), 'wet', 'it would be light enough, but for the rain'); assert.equal(only({}, { busy: day }).none, undefined, 'indoors it doesn’t matter');
});
test('past the end of the forecast it says the weather wasn’t checked', () => {
  const o = only({ out: true, from: addDays(MON, 8), to: addDays(MON, 8) }, { forecast: sky([], 6) }); assert.equal(o.times.length, 1); assert.deepEqual(o.unchecked, ['weather']); assert.equal(o.times[0]!.sky, undefined); assert.ok(Date.parse(o.times[0]!.start) >= t(addDays(MON, 8), '08:00'), 'though it’s light');
  assert.equal(only({ out: true }, { forecast: sky([], 6) }).unchecked, undefined); const some = only({ out: true, from: addDays(MON, 5), to: addDays(MON, 6) }, { forecast: sky([], 6) }); assert.deepEqual([some.times.map((x) => !!x.sky), some.unchecked], [[true, false], ['weather']], 'nor is it, when one of them is');
  assert.deepEqual(only({ out: true }, { forecast: { ...sky(), updated: now - 4 * HOUR } }).unchecked, ['weather'], 'and an old one isn’t a forecast'); assert.equal(only({}, { forecast: null }).unchecked, undefined);
  const cut = sky(); cut.hours = cut.hours.filter((h) => Date.parse(h.at) < t(MON, '09:00')); const part = only({ out: true, minutes: 120 }, { forecast: cut }); assert.deepEqual([part.unchecked, part.times[0]!.sky], [['weather'], undefined], 'or one that stops part of the way through');
});
test('when nobody can say whether it’s dark, that’s said', () => {
  const lost = (w: Partial<Wish> = {}, o: Partial<On> = {}) => only({ out: true, around: at(MON, '20:00'), ...w }, { home: null, ...o }); assert.deepEqual([first(lost()), lost().unchecked], ['Mon 20:00', ['weather', 'dark']]); assert.deepEqual(lost({ around: undefined }).unchecked, ['weather', 'dark']);
  assert.equal(lost({ out: false }).unchecked, undefined, 'indoors it doesn’t matter'); assert.deepEqual(lost({ at: near }).unchecked, ['weather', 'travel'], 'where it is will do'); assert.deepEqual(lost({}, { home }).unchecked, ['weather'], 'or where home is'); assert.equal(lost({}, { forecast: sky() }).unchecked, undefined, 'or a forecast');
  assert.deepEqual(lost({ from: addDays(MON, 5), to: addDays(MON, 6) }, { forecast: sky([], 6) }).unchecked, ['weather', 'dark'], 'as far as it goes');
  const part = sky(); part.days = part.days.map((d) => ({ ...d, sunrise: undefined, sunset: undefined })); assert.deepEqual(lost({}, { forecast: part }).unchecked, ['dark'], 'or one that knows of rain and not of the sun');
});
test('how they like things holds: nothing before a time, and what’s kept clear', () => {
  const likes: Likes = { before: '09:30', room: 15, clear: [{ days: [7], from: '17:00', to: '21:00' }] }; assert.equal(first(only({}, { likes })), 'Mon 09:30'); assert.equal(only({ around: at(MON, '08:00') }, { likes }).moved, 'likes'); assert.equal(first(only({}, { likes: { ...plain, before: '05:30' }, now: t(MON, '05:00') })), 'Mon 05:30');
  const sunday = only({ from: SUN, to: SUN, around: at(SUN, '18:00') }, { likes }); assert.deepEqual([first(sunday), sunday.moved], ['Sun 16:00', 'likes']); assert.equal(first(only({ to: SUN, around: at(SUN, '18:00') }, { likes })), 'Sun 16:00'); assert.equal(first(only({ to: SUN, around: at('2026-12-26', '18:00') }, { likes })), 'Sat 18:00', 'Saturday’s evening is free');
  assert.equal(first(only({ from: SUN, to: SUN, around: at(SUN, '18:00'), at: near }, { likes })), 'Sun 15:30', 'and they’re home by then');
  const late: Likes = { ...plain, before: '00:00', clear: [{ days: [7], from: '22:00', to: '08:00' }] }; assert.equal(first(only({ from: addDays(SUN, 1), to: addDays(SUN, 1) }, { likes: late })), 'Mon 08:00', 'a night is kept clear into the morning'); assert.equal(first(only({ from: SUN, to: SUN }, { likes: late })), 'Sun 00:00');
  // (a long way off, they're home well after midnight, or set off well before it)
  const long = { lat: 53.9, lon: -1 }, day = '2026-12-22', early: Likes = { ...plain, clear: [{ days: [3], from: '00:00', to: '06:00' }] }, back = only({ from: day, to: day, at: long, around: at(day, '20:00') }, { likes: early }), b = back.times[0]!, home2 = 2 * Date.parse(b.start) + HOUR - Date.parse(b.leave!);
  assert.equal(back.moved, 'far'); assert.ok(home2 <= t('2026-12-23', '00:00') && home2 > t(day, '23:30'), 'home before the next day’s begins'); assert.deepEqual(times([wish({ from: day, to: day, at: long, around: at(day, '20:00') }), wish({ key: 'b', from: '2026-12-23', to: '2026-12-23' })], on({ likes: early }))[0]!.times, back.times, 'whatever else is asked for');
  const all: Likes = { ...plain, before: '00:00', clear: [{ days: [1], from: '23:30', to: '23:00' }] }, out = only({ from: '2026-12-23', to: '2026-12-23', at: long, around: at('2026-12-23', '00:00') }, { likes: all }); assert.ok(Date.parse(out.times[0]!.leave!) >= t(day, '23:00'), 'nor do they set off in what began two days before');
  const whole: Likes = { ...plain, clear: [{ days: [1, 2, 3, 4, 5, 6, 7], from: '00:00', to: '23:59' }] }; assert.equal(only({ to: SUN }, { likes: whole }).none, 'full');
});
test('a time it couldn’t have had for no reason of theirs says none', () => {
  assert.deepEqual([first(only({ around: at(MON, '22:30') })), only({ around: at(MON, '22:30') }).moved], ['Mon 20:00', undefined]); const gone = only({ around: at(MON, '08:00') }, { now: t(MON, '10:00'), busy: busy(['08:00', '09:00']) }); assert.deepEqual([first(gone), gone.moved], ['Mon 10:00', undefined]);
  const other = only({ around: at(SUN, '12:00') }, { busy: [[t(SUN, '11:00'), t(SUN, '14:00')]] }); assert.deepEqual([first(other), other.moved], ['Mon 20:00', undefined], 'nor what’s on a day they didn’t ask for'); assert.equal(only({ from: SUN, to: SUN, around: at(MON, '12:00') }, { busy: busy(['11:00', '14:00']) }).moved, undefined); assert.equal(only({ to: SUN, around: at(SUN, '12:00') }, { busy: [[t(SUN, '11:00'), t(SUN, '14:00')]] }).moved, 'busy');
});
test('what has the fewest times goes first, whatever order they’re asked for in, and the answers come in that order', () => {
  const easy = wish({ key: 'easy', to: SUN, around: at(MON, '10:00') }), hard = wish({ key: 'hard', around: at(MON, '10:00') }), o = { busy: busy(['07:00', '09:45'], ['11:15', '21:00']) }, [a, b] = times([easy, hard], on(o)); assert.deepEqual([a!.key, first(a!), a!.moved, b!.key, first(b!)], ['easy', 'Tue 07:00', 'busy', 'hard', 'Mon 10:00']);
  const all = Array.from({ length: 9 }, (_, i) => wish({ key: `w${i}`, minutes: 45 + 15 * (i % 4), to: addDays(MON, i % 3), out: i % 2 === 0, ...(i % 3 ? { at: near } : {}) })), by = (w: Wish[]) => Object.fromEntries(times(w, on({ forecast: sky([9, 10, 33]) })).map((x) => [x.key, x]));
  const two = ['b', 'a'].map((key) => wish({ key })); assert.deepEqual([two, [...two].reverse()].map((w) => times(w, on()).map((x) => `${x.key} ${first(x)}`).sort()), Array(2).fill(['a Mon 07:00', 'b Mon 08:15']), 'nor when they’re as easy as each other');
  assert.deepEqual(by(all), by(all)); assert.deepEqual(by([...all].reverse()), by(all));
});
test('no other time runs into anything’s first', () => {
  const [a, b] = times([wish({ key: 'a', to: '2026-12-22' }), wish({ key: 'b', from: '2026-12-22', to: '2026-12-22', minutes: 90 })], on()); assert.deepEqual([whens(a!), whens(b!)], [['Mon 07:00', 'Tue 08:45'], ['Tue 07:00']]);
});
test('the hour the clocks go forward, and the one they go back', () => {
  // (in 2027 it's 28 March, when 01:00 is 02:00, and 31 October, when 02:00 is 01:00 again)
  const spring = '2027-03-28', autumn = '2027-10-31', likes: Likes = { ...plain, before: '00:00' }, o = (day: string, more: Partial<On> = {}) => only({ from: day, to: day }, { likes, now: t(addDays(day, -1), '12:00'), ...more });
  const a = only({ from: spring, to: spring, minutes: 60, around: at(spring, '00:30') }, { likes, now }).times[0]!; assert.deepEqual([when(a.start), when(a.end), Date.parse(a.end) - Date.parse(a.start)], ['Sun 00:30', 'Sun 02:30', HOUR], 'an hour is an hour');
  const seen = new Set<string>(); for (let x = t(spring, '00:00'); x < t(spring, '05:00'); x += 15 * MIN) seen.add(first(o(spring, { busy: [[t(spring, '00:00') - HOUR, x]], likes: { ...likes, room: 0 } }))!); assert.ok(seen.has('Sun 00:45') && seen.has('Sun 02:00')); assert.ok(![...seen].some((x) => x.startsWith('Sun 01:')), 'there’s no such time to offer');
  assert.equal(first(only({ from: spring, to: spring }, { likes: { ...plain, before: '01:30' }, now })), 'Sun 02:30'); assert.equal(first(o(spring, { likes: plain })), 'Sun 07:00'); assert.equal(first(o(autumn, { likes: plain })), 'Sun 07:00'); assert.equal(only({ from: spring, to: spring, minutes: 14 * 60 }, { now }).times.length, 1);
  const twice = only({ from: autumn, to: autumn, minutes: 30 }, { likes: { ...likes, room: 0 }, now, busy: [[t(autumn, '00:00'), t(autumn, '00:00') + 2 * HOUR]] }).times[0]!; assert.deepEqual([when(twice.start), twice.start], ['Sun 01:00', '2027-10-31T01:00:00.000Z'], 'the second time round');
  assert.equal(first(only({ from: MON, to: MON }, { zone: 'Asia/Kathmandu' }), 'Asia/Kathmandu'), 'Mon 11:45', 'and quarter hours are theirs, wherever they are');
});
test('over 200 made-up weeks nothing’s first time runs into anything, and what’s offered is always what was asked', () => {
  let seed = 7; const n = (k: number) => { seed = (seed * 48271) % 2147483647; return seed % k; }, places = [undefined, near, far, { lat: 50.82, lon: -.14 }, { lat: 53.9, lon: -1 }];
  for (let week = 0; week < 200; week++) {
    const start = addDays('2026-10-01', n(200)), zone = ['Europe/London', 'America/New_York', 'Australia/Lord_Howe'][n(3)]!, from = t(start, '00:00', zone), room = [0, 15, 30][n(3)]!, likes: Likes = { before: [null, '08:00', '09:30'][n(3)]!, room, clear: n(3) ? [{ days: [1 + n(7), 1 + n(7)], ...[{ from: '17:00', to: '21:00' }, { from: '22:00', to: '08:30' }, { from: '00:00', to: '06:00' }][n(3)]! }] : [] }, had = Array.from({ length: n(25) }, (): [number, number] => { const a = from + n(7 * 96) * 15 * MIN; return [a, a + (1 + n(12)) * 15 * MIN]; });
    const wishes = Array.from({ length: 1 + n(12) }, (_, i): Wish => { const a = n(7), at = places[n(5)]; return { key: `w${i}`, minutes: 20 + n(10) * 20, from: addDays(start, a), to: addDays(start, a + n(7 - a)), out: !n(3), ...(n(2) ? { around: new Date(from + n(7 * 96) * 15 * MIN).toISOString() } : {}), ...(at ? { at } : {}) }; });
    const wet = new Set(Array.from({ length: 30 }, () => n(120))), o = times(wishes, { zone, now: from, busy: had, likes, home, forecast: shape(meteo(zone, start, 5, { wet: [...wet] }), from) }), known = from + 4 * 24 * HOUR;
    const kept = Array.from({ length: 12 }, (_, i) => addDays(start, i - 2)).flatMap((day) => likes.clear.filter((c) => c.days.includes(weekday(day))).map((c): [number, number] => [t(day, c.from, zone), t(c.to > c.from ? day : addDays(day, 1), c.to, zone)])); assert.equal(o.length, wishes.length); const taken: [number, number][] = [];
    const span = (x: Offer['times'][number]): [number, number] => { const a = Date.parse(x.start), b = Date.parse(x.end), leg = x.leave ? a - Date.parse(x.leave) : 0; return [a - leg, b + leg]; }, clear = (x: [number, number], all: [number, number][]) => all.every(([a, b]) => x[0] >= b + room * MIN || x[1] <= a - room * MIN);
    for (const [i, x] of o.entries()) {
      assert.equal(x.key, wishes[i]!.key); assert.equal(!x.times.length, !!x.none); assert.equal(new Set(x.times.map((y) => dayAt(zone, Date.parse(y.start)))).size, x.times.length); if (!x.times.length) continue;
      for (const y of x.times) { const day = dayAt(zone, Date.parse(y.start)), w = wishes[i]!; assert.ok(day >= w.from && day <= w.to); assert.ok(timeAt(zone, Date.parse(y.start)) >= (likes.before ?? '07:00') && timeAt(zone, Date.parse(y.end)) <= '21:00'); assert.equal(Date.parse(y.end) - Date.parse(y.start), w.minutes * MIN); assert.ok(clear(span(y), had), `week ${week}: ${x.key} runs into their day`); const [a, b] = span(y); assert.ok(kept.every(([c, d]) => a >= d || b <= c), `week ${week}: ${x.key} runs into what’s kept clear`);
        const from0 = Date.parse(y.start), to0 = Date.parse(y.end); if (w.out && to0 <= known) { const day = t(dayAt(zone, from0), '00:00', zone); assert.ok(from0 >= day + 8 * HOUR && to0 <= day + 16 * HOUR, `week ${week}: ${x.key} is in the dark`); if (!(w.at && x.unchecked?.includes('weather'))) for (let h = Math.floor((from0 - from) / HOUR); from + h * HOUR < to0; h++) assert.ok(!wet.has(h), `week ${week}: ${x.key} is in the rain`); } }
      const s = span(x.times[0]!); assert.ok(clear(s, taken), `week ${week}: two run into each other`); taken.push(s);
    }
    for (const [i, x] of o.entries()) for (const y of x.times.slice(1)) assert.ok(clear(span(y), o.flatMap((z, k) => k === i || !z.times[0] ? [] : [span(z.times[0])])), `week ${week}: another time runs into a first`);
  }
});
test('twenty things over a fortnight take no time at all', () => {
  const wishes = Array.from({ length: 20 }, (_, i): Wish => ({ key: `w${i}`, minutes: 30 + 15 * (i % 8), from: MON, to: addDays(MON, 13), out: i % 2 === 0, around: at(addDays(MON, i % 14), '18:00'), at: { lat: 50.6 + i * .02, lon: .01 } })), had = Array.from({ length: 60 }, (_, i): [number, number] => [t(MON, '09:00') + i * 5 * HOUR, t(MON, '10:00') + i * 5 * HOUR]), forecast = sky(hours(30, 40), 14);
  const took = Array.from({ length: 5 }, () => { const a = performance.now(); times(wishes, on({ busy: had, forecast })); return performance.now() - a; }); assert.ok(Math.min(...took) < 50, `${took.map(Math.round)} ms`);
});
