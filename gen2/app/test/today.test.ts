// Today, apart from how it looks: which picture it has, the one thing that matters now and what can be done about it, and where everything else goes.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as t from '../src/parts/today.ts'; import type { View } from '../src/parts/days.ts'; import type { Moment } from '../src/parts/kinds.ts';

const zone = 'Europe/London', today = '2026-04-16', at = (h: string, day = today) => new Date(`${day}T${h}:00+01:00`).toISOString(), ms = (h: string) => Date.parse(at(h));
const line = (title: string, from?: string, to?: string, x: object = {}) => ({ id: `itm_${title}`, item: `itm_${title}`, type: 'event', slot: from ? 'timed' : 'to-do', ...(from ? { at: at(from) } : {}), ...(to ? { until: at(to) } : {}), title, source: 'inflite', space: 'me', actions: [], past: false, ...x }) as unknown as Moment;
const ride = (from: string, to: string, x: object = {}) => line('Endurance ride, 75 min', from, to, { type: 'activity', session: { sport: 'ride', indoor: false }, yours: 3, ...x }), done = { kind: 'done', label: 'Done', route: 'items.change' }, move = { kind: 'move', label: 'Move to 14:45', route: 'plans.approve', params: { id: 'pln_1' } };
const view = (date: string, ...moments: Moment[]) => ({ date, zone, weather: null, moments }) as View, says = (all: Moment[], h: string, x: Partial<t.Around> = {}) => t.nowOf(t.partsOf(all, ms(h), today), { now: ms(h), today, zone, ...x });
const said = (n: t.Now) => [n.is, n.title, n.says, n.go?.label, n.or?.label];
const hours = (wet: number[], sky = 'sun') => Array.from({ length: 24 }, (_, i) => ({ time: `${String(i).padStart(2, '0')}:00`, at: new Date(ms('00:00') + i * 36e5).toISOString(), temp: 12, rain: wet.includes(i), mm: wet.includes(i) ? 1 : 0, wind: 5, sky: wet.includes(i) ? 'rain' : sky, label: 'x' })), weather = (wet: number[] = [], sky = 'sun') => ({ place: 'Home', hours: hours(wet, sky), say: 'Dry all day. High 17°.', day: { sky, high: 17, low: 6, sunrise: at('06:05'), sunset: at('20:00') } }) as never;

test('the picture is of the light and the weather there is', () => {
  const is = (h: string, w: never = weather(), seen = true) => t.lightOf(w, ms(h), zone, today, seen);
  assert.deepEqual(['03:00', '05:20', '05:40', '06:50', '07:30', '13:00', '19:10', '20:30', '20:45', '23:00'].map((h) => is(h)), ['night', 'night', 'dawn', 'dawn', 'day', 'day', 'sunset', 'sunset', 'night', 'night']);
  assert.deepEqual([is('13:00', weather([], 'cloud')), is('13:00', weather([], 'part')), is('13:00', weather([], 'snow')), is('13:00', weather([], 'fog')), is('13:00', weather([], 'storm')), is('13:00', weather([13])), is('23:00', weather([23])), is('23:00', weather([], 'fog'))], ['cloud', 'day', 'snow', 'fog', 'rain', 'rain', 'rain', 'night']);
  assert.equal(is('13:00', weather([13]), false), 'day', 'with the weather hidden it only says what time it is'); const none = (day: string, h: string) => t.lightOf(null, Date.parse(`${day}T${h}:00Z`), zone, day);
  assert.deepEqual([none('2026-12-21', '07:00'), none('2026-12-21', '08:20'), none('2026-12-21', '12:00'), none('2026-12-21', '17:00'), none('2026-06-21', '04:20'), none('2026-06-21', '12:00'), none('2026-06-21', '20:00'), none('2026-06-21', '23:00')], ['night', 'dawn', 'day', 'night', 'dawn', 'day', 'sunset', 'night'], 'and with no forecast at all it’s near enough');
  for (const l of Object.keys(t.LIGHT)) assert.match(t.LIGHT[l as t.Light], /^A mountain lake /);
});
test('everything’s on it once: what’s over, what’s next, what’s to be done, and what’s at no time', () => {
  const all = [line('Holiday', undefined, undefined, { slot: 'all-day' }), line('Dentist', '09:00', '09:30'), line('Report', '13:30', '14:40'), line('Dinner', '19:30', '22:00'), line('Pills', '12:00', undefined, { type: 'task', actions: [done] }), line('Call', '13:40', undefined, { type: 'task', actions: [done] }), line('Shelf', undefined, undefined, { type: 'task' }), line('Gas', undefined, undefined, { type: 'money', due: '2026-04-15' }), line('Form', undefined, undefined, { type: 'task', due: today }), line('Wages', undefined, undefined, { type: 'money', comes: today }), line('Move it?', undefined, undefined, { id: 'pln_1' })];
  const p = t.partsOf(all, ms('14:10'), today), names = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, (v as Moment[]).map((m) => m.title)])); assert.deepEqual(names, { was: ['Dentist'], next: ['Report', 'Call', 'Dinner'], todo: ['Gas', 'Pills', 'Form', 'Move it?', 'Shelf'], none: ['Holiday', 'Wages'] }); assert.equal(Object.values(p).flat().length, all.length);
  assert.deepEqual(p.todo.map((m) => t.isLate(m, ms('14:10'), today)), [true, true, false, false, false], 'late is said of what’s late alone');
});
test('something that’s on says how long is left and what’s after it, and can be finished or go on', () => {
  const report = line('Write the report', '13:30', '14:40', { yours: 2 }), evening = line('Parents’ evening', '16:30', '17:30'), is = says([report, evening], '14:30'); assert.deepEqual(said(is), ['on', 'Write the report', '10 minutes left, then Parents’ evening at 16:30.', 'Done', '10 more minutes']); assert.ok(Math.abs(is.gone! - 6 / 7) < .001);
  assert.equal(says([report], '14:39').says, '1 minute left, and nothing after.'); assert.equal(says([line('Long', '09:00', '14:00')], '12:40').says, '1 hour 20 min left, and nothing after.');
  assert.deepEqual(said(says([report, line('Bank', '14:45', '15:00')], '14:30')).slice(3), ['Done', undefined], 'there’s no room for ten more'); assert.equal(says([report, line('Bank', '14:35', '15:00')], '14:30').says, 'Until 14:40. Bank is at 14:35.');
  assert.deepEqual(said(says([{ ...report, yours: undefined } as Moment], '14:00')).slice(3), [undefined, undefined], 'one that’s somebody else’s, or comes round again, isn’t cut short from here');
  const met = line('Coffee', '14:00', '15:00', { yours: 1, where: 'https://meet.example/x', with: [{ id: 'itm_t', name: 'Tom' }] }); assert.deepEqual(said(says([met], '14:10', { reach: () => '/people/itm_t' })).slice(3), ['Join', 'Message Tom']); assert.equal(says([line('Conference', '00:00', '23:00'), report], '14:00').m!.title, 'Write the report', 'what’s on nearly all day isn’t what matters now');
});
test('a ride that’s nearly here can be started, or be a quarter of an hour later when there’s room', () => {
  assert.deepEqual(said(says([ride('14:45', '16:00')], '14:35')), ['ride', 'Endurance ride', 'In 10 minutes. 75 min, back by 16:00.', 'Ride', '15 minutes later']); assert.deepEqual(said(says([ride('14:45', '16:00'), line('School', '16:10', '17:00')], '14:35')).slice(3), ['Ride', undefined]);
  assert.equal(says([ride('14:45', '16:00', { session: { sport: 'ride', indoor: true } })], '14:35', { astra: true }).go!.does, 'ride'); assert.equal(says([ride('14:45', '16:00', { session: { sport: 'ride', indoor: true } })], '14:35').go!.does, 'record'); assert.equal(says([ride('14:45', '16:00', { session: { sport: 'swim', indoor: false } })], '14:35').go!.label, 'Open it');
  assert.deepEqual(said(says([ride('14:45', '16:00')], '14:50')).slice(0, 4), ['ride', 'Endurance ride', 'Planned for 14:45 to 16:00.', 'Ride']);
});
test('when it’s time to go it says so, and what to take', () => {
  const dinner = line('Dinner at Tom’s', '19:30', '22:00', { leave: at('19:05'), where: '12 Mill Lane', with: [{ id: 'itm_t', name: 'Tom' }] }), reach = () => '/people/itm_t'; assert.deepEqual(said(says([dinner], '18:50', { weather: weather([18, 19]), reach })), ['go', 'Dinner at Tom’s', 'Leave by 19:05. It’s raining, so take a coat.', 'Directions', 'Message Tom']);
  assert.equal(says([dinner], '18:50').says, 'Leave by 19:05.'); assert.equal(says([dinner], '19:20').says, 'Starts at 19:30.'); assert.equal(says([dinner], '18:00').is, 'free'); assert.equal(says([line('Report', '18:00', '19:20', { yours: 1 }), dinner], '18:50').is, 'go', 'before what’s on');
});
test('a time that’s free is said, with the next thing, and with what could be moved out of the rain', () => {
  assert.deepEqual(said(says([line('Lunch', '12:30', '13:30')], '11:50')), ['free', 'Free until 12:30', 'Then Lunch, in 40 minutes.', undefined, undefined]); assert.equal(says([line('Lunch', '12:30', '13:30')], '08:00').says, 'Then Lunch.');
  const wet = ride('17:30', '18:45', { detail: 'Rain from 17:00', actions: [move] }); assert.deepEqual(said(says([line('Dentist', '09:00', '09:30'), wet], '08:00')), ['free', 'Free until 09:00', 'Rain’s due from 17:00, so your ride could move to 14:45 and stay dry.', 'Move the ride', 'Leave it']);
  assert.match(says([{ ...wet, detail: 'Expect rain' } as Moment], '08:00').says, /^Rain’s due then, so your ride could/); assert.match(says([{ ...wet, detail: undefined } as Moment], '08:00').says, /^Your ride could move to 14:45, clear/);
});
test('what was to be done by now is, for an hour, and after that it’s only late', () => {
  const pills = line('Take the pills', '14:00', undefined, { type: 'task', actions: [done], yours: 4 }); assert.deepEqual(said(says([pills], '14:10')), ['task', 'Take the pills', 'It was for 14:00.', 'Done', '15 minutes later']); assert.equal(says([pills], '13:50').says, 'To do at 14:00, in 10 minutes.'); assert.notEqual(says([pills], '15:00').is, 'task');
  assert.equal(t.laterThan(pills.at!, ms('14:10')), at('14:25')); assert.equal(t.laterThan(pills.at!, ms('13:50')), at('14:15'));
});
test('a day that’s over, one with nothing on it, and somebody’s first', () => {
  const was = line('Dentist', '09:00', '09:30'), tomorrow = view('2026-04-17', line('x', undefined, undefined, { type: 'task' }), { ...line('Dentist', '09:15'), at: at('09:15', '2026-04-17') } as Moment), gas = line('Gas', undefined, undefined, { type: 'money', due: today });
  assert.deepEqual(said(says([was], '21:00', { tomorrow })), ['over', 'That’s everything today', 'Tomorrow starts at 09:15 with Dentist.', undefined, 'See tomorrow']); assert.deepEqual(said(says([was, gas], '21:00', { tomorrow: view('2026-04-17') })).slice(0, 3), ['over', 'Nothing more planned', '1 thing still to do. Nothing’s planned tomorrow.']); assert.deepEqual(said(says([was], '14:00')), ['over', 'Nothing more planned', 'The rest of the day’s free.', 'Add something', 'See tomorrow']);
  assert.deepEqual(said(says([], '10:00', { weather: weather() })), ['none', 'Nothing planned', 'Dry all day, up to 17°.', 'Add something', undefined]); assert.equal(says([], '10:00').says, 'The day’s free.'); assert.deepEqual(said(says([], '10:00', { new_: true, connects: true })).slice(0, 1).concat(said(says([], '10:00', { new_: true, connects: true })).slice(3)), ['new', 'Add something', 'Connect a calendar']);
  assert.equal(says([was, line('Pigeon', '22:00', undefined, { type: 'message' })], '21:00').is, 'over', 'a pigeon that’s to land isn’t somewhere to be');
});
test('something that’s on today at no set time is what the day’s for, and never “Nothing planned”', () => {
  const long = line('Long endurance ride, 3 hours', undefined, undefined, { slot: 'all-day', type: 'activity', session: { sport: 'ride', indoor: false }, yours: 1, detail: 'Dry, 8°' }), was = line('Dentist', '09:00', '09:30');
  assert.deepEqual(said(says([long], '00:12', { weather: weather() })), ['ride', 'Long endurance ride', '3 hours, at any time today. Dry, 8°.', 'Ride', undefined]); assert.equal(says([was, long], '10:00').title, 'Long endurance ride', 'and it’s still to come once the rest is over');
  assert.equal(says([{ ...long, detail: 'Moved from Friday' } as Moment], '10:00', { weather: weather() }).says, '3 hours, at any time today. Dry all day, up to 17°.'); assert.equal(says([{ ...long, detail: undefined, session: { sport: 'ride', indoor: true } } as Moment], '10:00', { weather: weather(), astra: true }).says, '3 hours, at any time today.');
  assert.deepEqual(said(says([long], '19:00')).slice(0, 3), ['ride', 'Long endurance ride', '3 hours, if there’s still time today. Dry, 8°.']); assert.equal(says([long], '22:00').is, 'over', 'there isn’t time for it any more'); assert.equal(says([long], '22:00').title, 'Nothing more planned', 'but it isn’t everything');
  assert.deepEqual(said(says([line('Lunch', '12:30', '13:30'), long], '08:00')).slice(0, 2), ['free', 'Free until 12:30'], 'what has a time comes first'); const swim = { ...long, title: 'Swim, 45 min', detail: undefined, session: { sport: 'swim', indoor: true } } as unknown as Moment; assert.equal(says([swim], '10:00').go!.label, 'Open it');
  const day = line('Conference', undefined, undefined, { slot: 'all-day' }), nan = line('Nan’s birthday', undefined, undefined, { slot: 'all-day', type: 'person' }); assert.deepEqual(said(says([nan, day], '10:00', { weather: weather() })), ['none', 'Conference', 'All day today. Dry all day, up to 17°.', undefined, undefined]); assert.equal(says([day, long], '10:00').title, 'Long endurance ride');
  assert.equal(says([nan], '10:00').title, 'Nothing planned', 'a birthday isn’t somewhere to be'); assert.equal(says([line('Wages', undefined, undefined, { type: 'money', comes: today })], '10:00').title, 'Nothing planned');
});
test('what its buttons change', () => {
  const m = line('Report', '13:30', '14:40'); assert.equal(t.finishedAt(m, ms('14:10') + 25e3), at('14:10')); assert.equal(t.finishedAt(m, ms('13:30') + 5e3), at('13:31'), 'never before it began'); assert.equal(t.by(m.until!, 10), at('14:50'));
});
test('the rain to come, an hour to a bar, and none when it’s dry', () => {
  assert.equal(t.rainSaid('Dry until 17:00, then rain. High 12°.'), 'Rain from 17:00'); assert.equal(t.rainSaid('Rain until 09:00. High 12°.'), 'Rain until 09:00'); assert.equal(t.rainSaid('Dry all day. High 17°.'), 'Dry all day');
  const bars = t.barsOf(hours([5, 6]) as never); assert.equal(bars.length, 12); assert.deepEqual(bars.map((b) => b.tall > 0), Array.from({ length: 12 }, (_, i) => i === 5 || i === 6)); assert.deepEqual(t.barsOf(hours([]) as never), []);
});
test('the next three days, each in a line', () => {
  const on = (n: number, ...m: Moment[]) => view(`2026-04-${n}`, ...m); assert.deepEqual(t.comingUp([15, 16, 17, 18, 19, 20].map((n) => on(n)), today).map((d) => d.date.slice(8)), ['17', '18', '19']);
  const vote = (h: string) => line('Lunch?', h, undefined, { id: `itm_v#${h}`, item: 'itm_v' }), nan = line('Nan’s birthday', undefined, undefined, { type: 'person', slot: 'all-day' }); assert.equal(t.comingSaid(on(17, nan, line('Dentist', '09:15'), line('Yoga', '18:00'))), 'Dentist 09:15, Yoga 18:00, Nan’s birthday'); assert.equal(t.comingSaid(on(17, vote('12:00'), vote('13:00'))), 'Lunch 12:00 or 13:00');
  assert.equal(t.comingSaid(on(17, ...['A', 'B', 'C', 'D'].map((x) => line(x, '10:00')))), 'A 10:00, B 10:00 and 2 more'); assert.equal(t.comingSaid(on(17)), '');
});
test('what a line says, and what stands beside it', () => {
  assert.deepEqual(t.saysOf(ride('14:45', '16:00', { detail: 'Expect rain' })), { title: 'Endurance ride', detail: '75 min, expect rain' }); assert.deepEqual(t.saysOf(ride('14:45', '16:00')), { title: 'Endurance ride', detail: '75 min' }); assert.equal(t.saysOf(line('Dinner, 7 of us', '19:00')).title, 'Dinner, 7 of us');
  assert.deepEqual([ride('14:45', '16:00'), line('x', '10:00', undefined, { where: 'Hall' }), line('x', '10:00', undefined, { where: 'https://a.example' }), line('x', undefined, undefined, { type: 'money' })].map(t.glyphOf), ['bike', 'pin', 'clock', 'money']);
});
