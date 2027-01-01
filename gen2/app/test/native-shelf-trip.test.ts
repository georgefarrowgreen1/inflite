// A trip as one line down the page (../src/native/shelf-trip.ts): its bookings are the ones its own page has, a stay's two of them, and the line goes over and back where they do.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import type { Part, Trip } from '../src/parts/trip.ts'; import { stopsOn, tripDays } from '../src/parts/trip.ts'; import { instantOn } from '../src/parts/words.ts';
import { tripLine, tripStops } from '../src/native/shelf-trip.ts';

const ZONE = 'Europe/London', TODAY = '2026-12-22', at = (day: string, time: string, zone = ZONE) => instantOn(zone, day, time), jan = (n: number) => `2027-01-${String(n).padStart(2, '0')}`;
const trip = (parts: Part[], o: Partial<Trip> = {}): Trip => ({ id: 'itm_t', type: 'trip', title: 'Whitby', space: 'me', owner: 'acc_a', source: 'inflite', sealed: false, links: [], version: 1, created: '2026-12-01T09:00:00Z', updated: '2026-12-01T09:00:00Z', allDay: jan(8), allDayUntil: jan(10), data: { parts }, ...o }) as Trip;
const part = (id: string, kind: Part['kind'], title: string, starts: string, ends?: string, o: Partial<Part> = {}): Part => ({ id, kind, title, starts, ...(ends ? { ends } : {}), ...o });
const ONE = part('one', 'train', 'Leeds to York', at(jan(8), '10:12'), at(jan(8), '10:36')), TWO = part('two', 'train', 'York to Whitby', at(jan(8), '10:49'), at(jan(8), '12:55')), STAY = part('stay', 'stay', 'Harbour cottage', at(jan(8), '15:00'), at(jan(10), '10:00')), DINNER = part('dinner', 'activity', 'Dinner with Ada', at(jan(9), '19:00')), HOME = part('home', 'train', 'Whitby to Leeds', at(jan(10), '14:20'), at(jan(10), '17:02'));
const ALL = [ONE, TWO, STAY, DINNER, HOME], stops = (parts: Part[], today = TODAY) => tripStops(trip(parts), ZONE, today), line = (parts: Part[], now?: number) => tripLine(stops(parts), now), sides = (parts: Part[]) => line(parts).stops.map((s) => s.side);

test('it’s the trip that was drawn: over with a change, two nights, and home', () => {
  const p = line(ALL); assert.deepEqual(p.stops, [
    { id: 'one', title: 'Leeds to York', text: '10:12, arrives 10:36', day: 'Friday 8 January', side: 0, gap: 48 }, { id: 'two', title: 'York to Whitby', text: '10:49, arrives 12:55', side: .5, gap: 48 }, { id: 'stay', title: 'Harbour cottage', text: '15:00, until Sunday 10 January', side: 1, gap: 96 },
    { id: 'dinner', title: 'Dinner with Ada', text: '19:00', day: 'Saturday 9 January', side: 1, gap: 80 }, { id: 'stay-out', title: 'Leave Harbour cottage', text: '10:00', day: 'Sunday 10 January', side: 1, gap: 49 }, { id: 'home', title: 'Whitby to Leeds', text: '14:20, arrives 17:02', side: 1, gap: 44 }]); assert.deepEqual([p.end, p.now, p.more], [0, undefined, undefined]);
});
test('they’re the stops its own page has, in the same order, wherever they are and whichever way they were written down', () => {
  const night = part('night', 'flight', 'Leeds to Oslo', at(jan(8), '22:40'), at(jan(9), '01:50')), odd: Part[][] = [ALL, [...ALL].reverse(), [night], [STAY], [part('hour', 'stay', 'A room for the day', at(jan(9), '09:00'), at(jan(9), '18:00'))], [part('x', 'other', 'Key', at(jan(9), '08:00')), DINNER], [part('late', 'stay', 'Inn', at(jan(8), '23:30'), at(jan(9), '00:10'))], [part('open', 'stay', 'Friends', at(jan(8), '18:00'))], [{ ...DINNER, id: 'a' }, { ...DINNER, id: 'b' }]];
  for (const zone of [ZONE, 'Pacific/Auckland', 'America/New_York']) for (const parts of odd) { const t = trip(parts), own = tripDays(t, zone).flatMap((d) => stopsOn(t, d, undefined, new Set(), zone)), its = tripStops(t, zone, TODAY); assert.deepEqual(its.map((s) => [s.id, s.title]), own.map((s) => [s.id, s.title]), zone); assert.ok(its.every((s, i) => s.text!.startsWith(own[i]!.time))); }
  assert.equal(stops([night])[0]!.text, '22:40, arrives 01:50 the next day'); // (over two nights it's that day's name: the next day would be a day too early)
  const ferry = part('ferry', 'ferry', 'Leeds to Bergen', at('2027-03-27', '20:00'), at('2027-03-29', '08:00')); assert.equal(stops([ferry])[0]!.text, '20:00, arrives 08:00 on Monday 29 March'); assert.equal(stops([ferry], '2027-03-28')[0]!.text, '20:00, arrives 08:00 tomorrow'); assert.equal(stops([{ ...ferry, kind: 'activity' }])[0]!.text, '20:00, until 08:00 on Monday 29 March'); assert.equal(stops([part('d', 'activity', 'Boat', at(jan(9), '10:00'), at(jan(9), '12:30'))])[0]!.text, '10:00, until 12:30');
});
test('a stay is two, where it’s over a night; and what it says of a day is so of today', () => {
  assert.deepEqual(stops([STAY]).map((s) => s.title), ['Harbour cottage', 'Leave Harbour cottage']); assert.equal(stops([part('day', 'stay', 'Hut', at(jan(9), '09:00'), at(jan(9), '18:00'))]).length, 1);
  assert.deepEqual(stops([STAY], jan(9)).map((s) => [s.day, s.text]), [['Yesterday', '15:00, until tomorrow'], ['Tomorrow', '10:00']]); assert.equal(stops(ALL, jan(9)).find((s) => s.id === 'dinner')!.day, 'Today');
});
test('a day’s said once, over the first thing on it', () => { assert.deepEqual(stops(ALL).map((s) => s.day), ['Friday 8 January', undefined, undefined, 'Saturday 9 January', 'Sunday 10 January', undefined]); });
test('out at the first way over and home at the last, with their changes on the way', () => {
  assert.deepEqual(sides([ONE, STAY, HOME]), [0, 1, 1, 1]); const back = part('back', 'train', 'York to Leeds', at(jan(10), '17:20'), at(jan(10), '17:50')), p = line([...ALL, back]); assert.deepEqual(p.stops.slice(-2).map((s) => s.side), [1, .5]); assert.deepEqual([p.end, p.stops.at(-1)!.gap], [0, 44]);
  assert.deepEqual(sides([part('a', 'car', 'A', at(jan(8), '08:00'), at(jan(8), '09:00')), part('b', 'flight', 'B', at(jan(8), '11:00'), at(jan(8), '13:00')), part('c', 'coach', 'C', at(jan(8), '14:00'), at(jan(8), '15:00')), STAY]), [0, .333, .667, 1, 1]);
  // (five hours between them, or somewhere to be between them, and the second's another way over)
  const later = { ...TWO, starts: at(jan(8), '15:36'), ends: at(jan(8), '17:00') }; assert.deepEqual(line([ONE, later]).stops.map((s) => s.side), [0, 1]); assert.equal(line([ONE, later]).end, 0); assert.deepEqual(sides([ONE, part('lunch', 'activity', 'Lunch', at(jan(8), '10:40')), TWO, DINNER]), [0, 1, 1, 1]);
});
test('it only goes home where they do', () => {
  const some = (id: string, from: string, to: string, d: number, a: string, b: string) => part(id, 'train', `${from} to ${to}`, at(jan(d), a), at(jan(d), b), { from, to });
  // somewhere else and back for the day, with no way home booked
  const out = some('o', 'Leeds', 'Whitby', 8, '08:00', '11:00'), there = some('t', 'Whitby', 'Scarborough', 9, '09:00', '10:00'), again = some('g', 'Scarborough', 'Whitby', 9, '17:00', '18:00'); const p = line([out, STAY, there, again]); assert.deepEqual(p.stops.map((s) => s.side), [0, 1, 1, 1, 1]); assert.equal(line([out, there, again]).end, 1);
  // there and back the same morning: two ways over, however little there is between them
  assert.deepEqual(line([out, some('b', 'Whitby', 'Leeds', 8, '12:00', '15:00')]).stops.map((s) => s.side), [0, 1]); assert.equal(line([out, some('b', 'Whitby', 'Leeds', 8, '12:00', '15:00')]).end, 0);
  // home, and off again
  assert.deepEqual(line([out, some('b', 'Whitby', 'leeds ', 9, '12:00', '15:00'), some('c', 'Leeds', 'York', 10, '12:00', '12:30')]).stops.map((s) => s.side), [0, 1, 0]);
  assert.deepEqual([line([ONE, TWO]).end, line([ONE, TWO]).stops.map((s) => s.side)], [1, [0, .5]], 'only a way there: it goes there'); assert.deepEqual([sides([STAY, HOME]), line([STAY, HOME]).end], [[1, 1, 1], 0], 'only a way home'); assert.deepEqual([sides([STAY, DINNER]), line([STAY, DINNER]).end], [[1, 1, 1], undefined]);
  // the train's before they said they'd be out
  const p2 = line([ONE, STAY, { ...HOME, starts: at(jan(10), '09:30'), ends: at(jan(10), '12:00') }]); assert.deepEqual(p2.stops.map((s) => [s.id, s.side]), [['one', 0], ['stay', 1], ['home', 1], ['stay-out', 0]]); assert.deepEqual([p2.end, p2.stops.at(-1)!.gap], [undefined, 0]);
});
test('a car they have for the week is one way over, and not the one before the train home', () => { assert.deepEqual(sides([part('c', 'car', 'A car', at(jan(8), '11:00'), at(jan(10), '13:00')), HOME]), [0, 1]); });
test('how far below it the next one stands: by the time between them, and with room for a day’s name', () => {
  const two = (hours: number, over = false) => { const a = Date.parse(at(jan(9), over ? '23:00' : '00:30')); return line([part('a', 'activity', 'A', new Date(a).toISOString()), part('b', 'activity', 'B', new Date(a + hours * 36e5).toISOString())]).stops[0]!.gap; };
  assert.deepEqual([0, 1, 4, 5, 9.2, 23].map((h) => two(h)), [48, 48, 48, 50, 58, 86]); assert.deepEqual([2, 20, 21, 32, 500].map((h) => two(h, true)), [80, 80, 82, 104, 104]);
});
test('over seven, the first four and the last are there, and how many aren’t', () => {
  const day = (n: number, i: number) => part(`d${n}${i}`, 'activity', `Thing ${n}.${i}`, at(jan(n), `${String(10 + i).padStart(2, '0')}:00`)), many = [ONE, TWO, STAY, day(9, 0), day(9, 1), day(9, 2), day(10, -2), HOME], p = line(many); assert.equal(stops(many).length, 9);
  assert.deepEqual(p.stops.map((s) => s.id), ['one', 'two', 'stay', 'd90', 'home']); assert.deepEqual([p.more, p.end, p.stops[3]!.gap, p.stops[4]!.gap, p.stops[4]!.day], ['and 4 more', 0, 104, 44, 'Sunday 10 January'], 'its day’s said, though what it was over isn’t there');
  assert.equal(line([ONE, TWO, STAY, day(9, 0), day(9, 1), HOME]).more, undefined, 'seven are all there'); assert.equal(line([ONE, TWO, STAY, day(9, 0), day(9, 1), HOME]).stops.length, 7);
  // the way home is what's last, even where they've said they leave after it
  const early = line([...many.slice(0, -1), { ...HOME, starts: at(jan(10), '09:30') }]); assert.deepEqual([early.stops.at(-1)!.id, early.end, early.more], ['home', 0, 'and 4 more']); const all = line([ONE, ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => day(9, i))]); assert.deepEqual([all.stops.at(-1)!.id, all.stops.at(-1)!.day, all.end, all.more], ['d97', undefined, undefined, 'and 4 more']);
});
test('under way: the last that’s begun, and how far on to the next by the clock', () => {
  const now = (day: string, time: string) => line(ALL, Date.parse(at(day, time))).now; assert.equal(now(jan(8), '10:11'), undefined, 'not before it’s begun'); assert.deepEqual(now(jan(8), '10:12'), { after: 0, part: 0 }); assert.deepEqual(now(jan(9), '09:41'), { after: 2, part: .667 }); assert.deepEqual(now(jan(10), '15:41'), { after: 5, part: .5 }); assert.deepEqual(now(jan(10), '23:00'), { after: 5, part: 1 });
  const day = (i: number) => part(`d${i}`, 'activity', `Thing ${i}`, at(jan(9), `${10 + i}:00`)), many = line([ONE, ...[0, 1, 2, 3, 4, 5, 6].map(day), HOME], Date.parse(at(jan(9), '14:00'))).now!; assert.equal(many.after, 3); assert.ok(many.part > 0 && many.part < .2, 'on to the last from the fourth, where what’s between isn’t drawn');
});
test('nothing booked: its first day and its last, and only one for a day', () => {
  const none = (o: Partial<Trip>, today = TODAY, now?: number) => tripLine(tripStops(trip([], o), ZONE, today), now); assert.deepEqual(none({}), { stops: [{ id: `day:${jan(8)}`, title: 'Friday 8 January', side: 0, gap: 160 }, { id: `day:${jan(10)}`, title: 'Sunday 10 January', side: 0, gap: 0 }] });
  assert.deepEqual(none({ allDayUntil: undefined }).stops.map((s) => [s.title, s.gap]), [['Friday 8 January', 0]]); assert.deepEqual(none({ allDay: undefined, allDayUntil: undefined }), { stops: [] }); assert.deepEqual(none({}, jan(9), Date.parse(at(jan(9), '12:00'))).now, { after: 0, part: .75 });
});
test('the clocks go on while they’re away, and every hour of it is still somewhere on the line', () => {
  const t = trip([part('o', 'train', 'Out', at('2027-03-27', '18:00'), at('2027-03-27', '20:00')), part('b', 'train', 'Back', at('2027-03-28', '18:00'), at('2027-03-28', '20:00'))], { allDay: '2027-03-27', allDayUntil: '2027-03-28' }), its = tripStops(t, ZONE, '2027-03-28'); let was = -1;
  assert.equal((its[1]!.at - its[0]!.at) / 36e5, 23); for (let h = 0; h <= 26; h++) { const n = tripLine(its, its[0]!.at + h * 36e5).now!, x = n.after + n.part; assert.ok(x >= was && n.part >= 0 && n.part <= 1, `${h}`); was = x; }
});
