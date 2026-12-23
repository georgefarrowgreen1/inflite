// A week by the hour and a month by the day, apart from how they look: what stands beside what, what's said when there isn't room, and what the
// clocks do to it.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import * as w from '../src/parts/week.ts'; import type { View } from '../src/parts/days.ts'; import type { Moment } from '../src/parts/kinds.ts'; import { addDays, instantOn } from '../src/parts/words.ts';

const L = 'Europe/London', MONDAY = '2026-12-21', today = '2026-12-22', now = Date.parse('2026-12-22T13:05:00Z'), a = { now, today, zone: L };
const thing = (day: string, title: string, from?: string, to?: string, x: object = {}) => ({ id: `itm_${title}@${day}`, item: `itm_${title}`, type: 'event', slot: from ? 'timed' : 'all-day', ...(from ? { at: instantOn(L, day, from) } : {}), ...(to ? { until: instantOn(L, to < from! ? addDays(day, 1) : day, to) } : {}), title, source: 'inflite', space: 'me', actions: [], past: false, ...x }) as unknown as Moment;
const view = (date: string, ...moments: Moment[]) => ({ date, zone: L, weather: null, moments }) as View;
/** A week from `from`, with some days filled in by their place in it. */
const seven = (on: Record<number, Moment[]>, from = MONDAY) => Array.from({ length: 7 }, (_, i) => view(addDays(from, i), ...on[i] ?? []));
const placed = (x: w.Week) => x.slots.map((s) => [s.title, s.day, s.from, s.to, s.at, s.of]);

test('a phone’s day, one block and “1 more”, side by side up to three: all from one set', () => {
  const d = addDays(MONDAY, 4), week = w.weekOf(MONDAY, seven({ 4: [thing(d, 'Long ride', '09:30', '11:30', { type: 'activity' }), thing(d, 'Delivery', '10:00', '11:00'), thing(d, 'Call', '11:30', '12:00')] }), a);
  assert.deepEqual(week.hours, [6, 22]); assert.deepEqual(placed(week), [['Long ride', 4, 14, 22, 0, 2], ['Delivery', 4, 16, 20, 1, 2], ['Call', 4, 22, 24, 0, 1]], 'what only touches isn’t at the same time');
  assert.deepEqual(week.slots.map((s) => [s.time, s.more, s.till]), [['09:30', [1, 0], 22], ['10:00', undefined, undefined], ['11:30', undefined, undefined]]); assert.equal(week.slots[0]!.hue, 'training'); assert.equal(week.slots[0]!.glyph, 'fitness'); assert.equal(week.slots[1]!.glyph, undefined);
  assert.equal(week.slots[0]!.said, 'Friday 25 December, 09:30 to 11:30, Long ride');
});
test('the third of more than three says how many more there are beside it, and they’re still there for a phone', () => {
  const d = MONDAY, week = w.weekOf(MONDAY, seven({ 0: [thing(d, 'A', '09:00', '12:00'), thing(d, 'B', '09:15', '12:00'), thing(d, 'C', '09:30', '10:00'), thing(d, 'D', '09:45', '10:30'), thing(d, 'E', '10:00', '11:00'), thing(d, 'F', '10:15', '12:00')] }), a);
  assert.deepEqual(week.slots.map((s) => [s.title, s.at, s.of]), [['A', 0, 3], ['B', 1, 3], ['C', 2, 3], ['D', 3, 3], ['E', 2, 3], ['F', 4, 3]]);
  const drawn = week.slots.filter((s) => s.at < 3), hidden = week.slots.length - drawn.length; assert.equal(drawn.reduce((n, s) => n + (s.more?.[1] ?? 0), 0), hidden, 'every one that isn’t drawn is counted once'); assert.deepEqual(week.slots[0]!.more, [5, 0]); assert.deepEqual(week.slots.find((s) => s.title === 'E')!.more, [0, 1]);
  for (const x of drawn) for (const y of drawn) if (x !== y && x.at === y.at) assert.ok(x.to <= y.from || y.to <= x.from, `${x.title} is over ${y.title}`);
});
test('the shortest is two quarters tall, and what it covers counts as at the same time', () => {
  const week = w.weekOf(MONDAY, seven({ 1: [thing(today, 'Pill', '09:00'), thing(today, 'Bus', '09:20', '09:40'), thing(today, 'Tea', '10:00')] }), a);
  assert.deepEqual(placed(week), [['Pill', 1, 12, 14, 0, 2], ['Bus', 1, 13, 15, 1, 2], ['Tea', 1, 16, 18, 0, 1]]); assert.deepEqual(week.now, { day: 1, row: (13 * 60 + 5) / 15 - 24 });
  assert.deepEqual(week.slots.map((s) => !!s.past), [true, true, true]); assert.equal(w.weekOf(addDays(MONDAY, 7), [], a).now, undefined);
});
test('an event over midnight is on both days', () => {
  const d = addDays(MONDAY, 2), party = { id: `itm_p@${d}`, title: 'Party', at: instantOn(L, d, '22:30'), until: instantOn(L, addDays(d, 1), '01:15') }, week = w.weekOf(MONDAY, seven({ 2: [thing(d, 'Party', '22:30', '01:15', party)], 3: [thing(addDays(d, 1), 'Party', undefined, undefined, { ...party, id: `itm_p@${addDays(d, 1)}`, detail: 'Until 01:15. The hall' })] }), a);
  assert.deepEqual(week.hours, [0, 24], 'the day is longer when something needs it'); assert.deepEqual(placed(week), [['Party', 2, 90, 96, 0, 1], ['Party', 3, 0, 5, 0, 1]]); assert.equal(week.allDay.length, 0);
  assert.equal(week.slots[0]!.said, 'Wednesday 23 December, 22:30 to 01:15 the next day, Party'); assert.equal(week.slots[1]!.said, 'Thursday 24 December, until 01:15, Party, The hall'); assert.notEqual(week.slots[0]!.id, week.slots[1]!.id);
  const till = w.weekOf(MONDAY, seven({ 2: [thing(d, 'Late', '23:00', '00:00', { until: instantOn(L, addDays(d, 1), '00:00') })] }), a); assert.deepEqual(placed(till), [['Late', 2, 68, 72, 0, 1]], 'one that ends at midnight isn’t on the next');
});
test('something all day over several days is one, and one that goes on past the week says so', () => {
  const away = (i: number, n: number, of: number) => thing(addDays(MONDAY, i), 'Away', undefined, undefined, { detail: `Day ${n} of ${of}`, type: 'trip' }), week = w.weekOf(MONDAY, seven({ 0: [away(0, 3, 5)], 1: [away(1, 4, 5), thing(today, 'Bin day')], 2: [away(2, 5, 5)], 6: [thing(addDays(MONDAY, 6), 'Visit', undefined, undefined, { detail: 'Day 1 of 3' })] }), a);
  assert.deepEqual(week.allDay.map((b) => [b.title, b.from, b.to, b.row, !!b.before, !!b.after]), [['Away', 0, 3, 0, true, false], ['Bin day', 1, 2, 1, false, false], ['Visit', 6, 7, 0, false, true]]); assert.equal(week.allDay[0]!.said, '19 to 23 December, Away'); assert.equal(week.allDay[1]!.said, 'Tuesday 22 December, today, Bin day'); assert.equal(week.slots.length, 0);
  const stay = { at: instantOn(L, MONDAY, '15:00'), until: instantOn(L, addDays(MONDAY, 3), '11:00'), title: 'The inn', type: 'trip', detail: 'Until Thursday' }, inn = w.weekOf(MONDAY, seven(Object.fromEntries([0, 1, 2, 3].map((i) => [i, [thing(addDays(MONDAY, i), 'inn', undefined, undefined, { ...stay, slot: i ? 'all-day' : 'timed' })]]))), a); assert.deepEqual(inn.allDay.map((b) => [b.title, b.from, b.to]), [['The inn', 0, 4]]); assert.equal(inn.slots.length, 0);
});
test('days away are one bar whatever else is said of them, and before InFlite has heard of them', () => {
  const on = (detail: (n: number) => string | undefined, id: (n: number) => string, n = 3, from = 0) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + from, [thing(addDays(MONDAY, i + from), 'Bath', undefined, undefined, { type: 'trip', item: 'itm_b', id: id(i + 1), detail: detail(i + 1) })]])), bars = (x: ReturnType<typeof on>) => w.weekOf(MONDAY, seven(x), a).allDay.map((b) => [b.from, b.to, !!b.before, !!b.after, b.said]);
  const day = (n: number) => `itm_b@${addDays(MONDAY, n - 1)}`, plain = () => 'itm_b', first = (n: number) => n === 1 ? 'itm_b' : day(n);
  assert.deepEqual(bars(on((n) => `Your tickets came. Day ${n} of 3.`, day)), [[0, 3, false, false, '21 to 23 December, Bath, Your tickets came']], 'why it’s here comes first');
  assert.deepEqual(bars(on(() => 'The Crescent', plain)), [[0, 3, false, false, '21 to 23 December, Bath, The Crescent']], 'made here: it has the same name on each day and no count'); assert.deepEqual(bars(on(() => 'The Crescent', first)).map((b) => b.slice(0, 2)), [[0, 3]], 'and given a place here');
  assert.deepEqual(bars(on((n) => `Day ${n} of 5`, first)).map((b) => b.slice(0, 4)), [[0, 3, false, false]], 'made shorter here, which its words don’t know yet');
  assert.deepEqual(bars(on((n) => `Day ${n} of 5`, day, 3, 4)).map((b) => b.slice(0, 4)), [[4, 7, false, true]]); assert.deepEqual(bars(on(() => 'The Crescent', day)).map((b) => b.slice(0, 2)), [[0, 1], [1, 2], [2, 3]], 'one that comes round every day is one each time');
  assert.deepEqual(bars(on(() => 'Day 2 of 3', plain, 1, 2)).map((b) => b.slice(0, 4)), [[2, 3, false, false]], 'somebody’s own words about a day by itself');
});
test('a to-do that’s given a time here is at that time already', () => {
  const week = w.weekOf(MONDAY, seven({ 1: [thing(today, 'Call Nan', '15:30', undefined, { type: 'task', slot: 'to-do' })] }), a); assert.deepEqual(week.slots.map((s) => [s.title, s.time, s.from]), [['Call Nan', '15:30', 38]]); assert.equal(week.days[1]!.bare, undefined);
});
test('over is over: a stay that ended this morning, and not a week away that hasn’t', () => {
  const trip = (till: string) => { const x = { at: instantOn(L, MONDAY, '09:00'), until: instantOn(L, today, till), type: 'event' }; return w.weekOf(MONDAY, seven({ 0: [thing(MONDAY, 'Course', undefined, undefined, { ...x, slot: 'timed' })], 1: [thing(today, 'Course', undefined, undefined, { ...x, detail: `Until ${till}` })] }), a).allDay.map((b) => [b.from, b.to, !!b.past]); };
  assert.deepEqual(trip('12:00'), [[0, 2, true]]); assert.deepEqual(trip('17:00'), [[0, 2, false]]); assert.equal(w.weekOf(MONDAY, seven({ 0: [thing(MONDAY, 'Away', undefined, undefined, { detail: 'Day 1 of 2', past: true })], 1: [thing(today, 'Away', undefined, undefined, { detail: 'Day 2 of 2' })] }), a).allDay[0]!.past, undefined);
});
test('with more on all day than there are rows, a day says how many it leaves out', () => {
  const all = (i: number, ...names: string[]) => names.map((n) => thing(addDays(MONDAY, i), n)), three = w.weekOf(MONDAY, seven({ 1: all(1, 'a', 'b', 'c') }), a), four = w.weekOf(MONDAY, seven({ 0: all(0, 'x'), 1: all(1, 'a', 'b', 'c', 'd') }), a);
  assert.deepEqual(three.allDay.map((b) => b.row), [0, 1, 2]); assert.ok(three.days.every((d) => !d.more)); assert.deepEqual(four.allDay.map((b) => b.row), [0, 0, 1, undefined, undefined]); assert.deepEqual(four.days.map((d) => d.more ?? 0), [0, 2, 0, 0, 0, 0, 0]);
});
test('the week with 23 hours is as tall as any other, and so is the one with 25', () => {
  const spring = '2027-03-28', from = '2027-03-22', b = { now: Date.parse('2027-03-28T12:00:00Z'), today: spring, zone: L }, week = w.weekOf(from, seven({ 6: [thing(spring, 'Early', '00:30', '02:30'), thing(spring, 'Lunch', '12:00', '13:00')] }, from), b);
  assert.deepEqual(placed(week), [['Early', 6, 2, 10, 0, 1], ['Lunch', 6, 48, 52, 0, 1]]); assert.deepEqual(week.now, { day: 6, row: 52 }); assert.equal(week.days.length, 7);
  const autumn = '2027-10-31', back = w.weekOf('2027-10-25', seven({ 6: [thing(autumn, 'Short', undefined, undefined, { slot: 'timed', at: '2027-10-31T00:45:00Z', until: '2027-10-31T01:15:00Z' })] }, '2027-10-25'), b); assert.deepEqual([back.hours, ...placed(back).map((x) => [x[2], x[3]])], [[1, 22], [3, 5]], 'one that ends, by the clock, before it began');
});
test('what counts: not a to-do with no time, nor one that’s been done; and a sealed thing says so', () => {
  const week = w.weekOf(MONDAY, seven({ 1: [thing(today, 'Milk', undefined, undefined, { type: 'task', slot: 'to-do' }), thing(today, 'Rent', '08:00', undefined, { type: 'task', past: true, detail: 'Done' }), thing(today, 'Call Nan', '15:30', undefined, { type: 'task' }), thing(today, 'Sealed event', '17:00', '18:00', { sealed: true, from: 'Home' })] }), a);
  assert.deepEqual(week.slots.map((s) => [s.title, s.glyph]), [['Call Nan', 'check'], ['Sealed event', 'lock']]); assert.equal(week.slots[1]!.said, 'Tuesday 22 December, today, 17:00 to 18:00, Sealed event, sealed, Home'); assert.ok(!w.isEmpty(week)); assert.deepEqual([week.days[1]!.bare, week.days[2]!.bare], ['1 to-do', undefined], 'though the day isn’t free'); assert.ok(w.isEmpty(w.weekOf(MONDAY, seven({}), a)));
  assert.ok(!w.isEmpty(w.weekOf(MONDAY, seven({ 1: [thing(today, 'Milk', undefined, undefined, { type: 'task', slot: 'to-do' })] }), a)), 'nor is the week'); assert.equal(w.weekOf(MONDAY, seven({ 1: [thing(today, 'Ada’s pigeon lands', '11:00', undefined, { type: 'message' })] }), a).slots[0]!.glyph, 'bird'); assert.equal(w.weekOf(MONDAY, seven({ 1: [thing(today, 'Tea', '16:00', undefined, { detail: 'Until the pot’s empty' })] }), a).slots[0]!.detail, 'Until the pot’s empty', 'what somebody wrote is left as it is');
});
test('before anything has come the days are all there, with now where it is', () => {
  const week = w.weekOf(MONDAY, [], a); assert.deepEqual(week.days.map((d) => `${d.name} ${d.number}`), ['Mon 21', 'Tue 22', 'Wed 23', 'Thu 24', 'Fri 25', 'Sat 26', 'Sun 27']); assert.deepEqual(week.days.map((d) => d.href)[0], '/day/2026-12-21'); assert.equal(week.days[1]!.said, 'Tuesday 22 December, today'); assert.equal(week.days[1]!.today, true); assert.equal(week.now!.day, 1);
  const late = w.weekOf(MONDAY, [], { ...a, now: Date.parse('2026-12-22T23:40:00Z') }); assert.deepEqual(late.hours, [6, 24], 'now is always somewhere on it');
});
test('a quarter that’s pressed is a time', () => { assert.equal(w.timeOf([6, 22], 0), '06:00'); assert.equal(w.timeOf([6, 22], 33), '14:15'); assert.equal(w.timeOf([0, 24], 95), '23:45'); });

test('a month: what there’s room for in each day, and how many more', () => {
  const days = Array.from({ length: 35 }, (_, i) => addDays('2026-11-30', i)), all = days.map((d) => view(d, ...(d === '2026-12-26' ? [thing(d, 'Boxing Day'), thing(d, 'Ride', '09:00', '11:00', { type: 'activity' }), thing(d, 'Lunch', '13:00', '15:00'), thing(d, 'Film', '20:00', '22:00')] : d === '2026-12-05' ? [thing(d, 'One', '09:00'), thing(d, 'Two', '10:00'), thing(d, 'Three', '11:00')] : d === '2026-12-06' || d === '2026-12-07' ? [thing(d, 'Milk', undefined, undefined, { type: 'task', slot: 'to-do' }), ...(d === '2026-12-07' ? [thing(d, 'One', '09:00')] : [])] : []))), month = w.monthOf('2026-12-01', all, a, '2026-12-26', (d) => `/month/${d}`), of = (d: string) => month.flat().find((x) => x.date === d)!;
  assert.deepEqual([month.length, month[0]!.length, month[0]![0]!.date, month[0]![0]!.out, of('2026-12-05').out], [5, 7, '2026-11-30', true, undefined]); assert.deepEqual(of('2026-12-26').things.map((t) => [t.time, t.title]), [[undefined, 'Boxing Day'], ['09:00', 'Ride']]); assert.deepEqual([of('2026-12-26').more, of('2026-12-26').on, of('2026-12-26').pick], [2, true, '/month/2026-12-26']);
  assert.deepEqual(of('2026-12-26').things.map((t) => t.glyph), [undefined, 'fitness'], 'what isn’t an event says so, as it does in a week'); const offer = w.monthOf('2026-12-01', [view(today, thing(today, 'Easy run', '18:00', '19:00', { id: 'pln_1', type: 'activity' }))], a).flat().find((x) => x.date === today)!.things; assert.equal(offer[0]!.maybe, true, 'nor is what’s only been suggested the same as what’s planned');
  assert.deepEqual([of('2026-12-05').things.length, of('2026-12-05').more], [3, undefined]); assert.equal(of('2026-12-26').said, 'Saturday 26 December, 4 things'); assert.equal(of('2026-12-06').said, 'Sunday 6 December, 1 to-do'); assert.equal(of('2026-12-07').said, 'Monday 7 December, 1 thing and 1 to-do'); assert.equal(of('2026-12-22').said, 'Tuesday 22 December, today, nothing planned'); assert.equal(w.monthOf('2026-12-01', [], a).flat().find((x) => x.date === today)!.said, 'Tuesday 22 December, today', 'nothing’s said of what isn’t known');
});
test('the forecast isn’t part of a week, so it isn’t missed from one', () => { const m = (source: string) => ({ source, label: source, message: 'It isn’t answering.' }); assert.deepEqual(w.lacking([m('weather'), m('tasks')]).map((x) => x.source), ['tasks']); });
test('what an address of a month asks for', () => {
  assert.deepEqual(w.monthAsked('', today), { month: '2026-12-01', day: today, chosen: false }); assert.deepEqual(w.monthAsked('2026-12', today), { month: '2026-12-01', day: today, chosen: false }); assert.deepEqual(w.monthAsked('2027-02', today), { month: '2027-02-01', day: '2027-02-01', chosen: false }); assert.deepEqual(w.monthAsked('2027-02-14', today), { month: '2027-02-01', day: '2027-02-14', chosen: true });
  for (const bad of ['2027-13', 'soon', '2027-02-30']) assert.deepEqual(w.monthAsked(bad, today), { month: '2026-12-01', day: today, chosen: false }, bad);
});
