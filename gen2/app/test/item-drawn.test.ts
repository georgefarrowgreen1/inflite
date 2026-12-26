// What the page of one thing draws, and so what its words needn't say again.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Item } from '@inflite/contract'; import * as f from '../src/parts/facts.ts';

const L = 'Europe/London', today = '2026-12-21', a = { zone: L, now: Date.parse('2026-12-21T13:05:00Z') };
const item = (x: object) => ({ id: 'itm_1', title: 'Something', space: 'me', owner: 'acc_m', source: 'inflite', sealed: false, links: [], version: 3, created: '2026-12-01T00:00:00Z', updated: '2026-12-01T00:00:00Z', data: {}, ...x }) as unknown as Item;
const moving = (data: object, x: object = {}) => item({ type: 'activity', title: 'Long endurance ride', allDay: '2026-12-22', data: { sport: 'ride', planned: true, minutes: 180, effort: 'Endurance', load: 124, notes: 'Easy today', ...data }, ...x });
const names = (i: Item, on?: string) => f.factsOf(i, a, { drawn: true, on }).map((x) => [x.name, x.text ?? x.words]), said = (i: Item, o: object = {}) => f.leadOf(i, a, { drawn: true, ...o }), figures = (i: Item, way?: object) => f.figuresOf(i, way).map((x) => [x.value, x.unit, x.name]);

test('a day is drawn as a leaf of the calendar, with its hours beside it', () => {
  assert.deepEqual(f.leafOf(moving({}), a), { weekday: 'Tue', date: '22', month: 'Dec', label: 'Tuesday 22 December', near: 'Tomorrow', hours: 'Any time' });
  assert.deepEqual(f.leafOf(moving({ minutes: 190 }, { allDay: undefined, starts: '2026-12-26T09:00:00Z' }), a), { weekday: 'Sat', date: '26', month: 'Dec', label: 'Saturday 26 December', near: undefined, hours: '09:00 to 12:10' }, 'how long it is says when it ends');
  assert.equal(f.leafOf(moving({ planned: false }), a)!.hours, undefined, 'what’s done isn’t still to have a time'); assert.equal(f.leafOf(moving({ planned: false }, { allDay: undefined, starts: '2026-12-20T09:00:00Z' }), a)!.near, 'Yesterday');
  const event = (x: object, data: object = {}) => item({ type: 'event', data, ...x });
  assert.equal(f.leafOf(event({ allDay: today }), a)!.hours, 'All day'); assert.equal(f.leafOf(event({ allDay: '2026-12-24', allDayUntil: '2026-12-26' }), a)!.hours, '24 to 26 December'); assert.equal(f.leafOf(event({ starts: '2026-12-21T19:00:00Z' }), a)!.hours, '19:00');
  assert.equal(f.leafOf(event({ starts: '2026-12-24T22:00:00Z', ends: '2026-12-25T01:00:00Z' }), a)!.hours, '22:00 to 01:00 the next day'); assert.match(f.leafOf(event({ starts: '2028-02-01T22:00:00Z' }), a)!.label, /^Tuesday 1 February 2028$/);
});
test('it’s the time that was opened of one that comes round again', () => {
  const yoga = item({ type: 'event', title: 'Yoga', starts: '2026-12-14T18:00:00Z', ends: '2026-12-14T19:00:00Z', data: { repeat: { every: 'week', interval: 1 } } }), leaf = f.leafOf(yoga, a, '2027-01-04')!; assert.deepEqual([leaf.date, leaf.month, leaf.hours], ['4', 'Jan', '18:00 to 19:00']);
});
test('nothing is drawn of what’s sealed, has no day, or isn’t on a calendar', () => {
  for (const i of [moving({}, { sealed: true }), moving({}, { allDay: undefined }), item({ type: 'task', data: { due: today } }), item({ type: 'place', data: { lat: 1, lon: 1 } })]) { assert.equal(f.leafOf(i, a), null); }
  const vote = item({ type: 'event', starts: '2026-12-26T09:00:00Z', data: { poll: { options: [{ id: 'x', starts: '2026-12-26T09:00:00Z', ends: '2026-12-26T10:00:00Z', yes: [] }] } } }); assert.equal(f.leafOf(vote, a), null, 'nobody knows which day yet');
  assert.deepEqual(figures(moving({}, { sealed: true })), []); assert.deepEqual(f.picturesOf(moving({ route: 'itm_r' }, { sealed: true }), true), {});
});
test('how long, how far and how hard are figures', () => {
  assert.deepEqual(figures(moving({})), [['3 h', undefined, 'Time'], ['124', undefined, 'Load']]);
  assert.deepEqual(figures(moving({ route: 'itm_r' }), { distance: 62000, climb: 890 }), [['62', 'km', 'Distance'], ['890', 'm', 'Climbing'], ['3 h', undefined, 'Time'], ['124', undefined, 'Load']], 'what it doesn’t say itself, its route does');
  assert.deepEqual(figures(moving({ planned: false, distance: 24800, climb: 1210, minutes: 65, power: 168.4, heart: 138 })), [['25', 'km', 'Distance'], ['1,210', 'm', 'Climbing'], ['1 h 5 min', undefined, 'Time'], ['124', undefined, 'Load'], ['168', 'W', 'Average power'], ['138', 'bpm', 'Heart rate']]);
  assert.deepEqual(figures(moving({ planned: false, minutes: 40, load: 0, climb: 0 })), [['40 min', undefined, 'Time']]); assert.deepEqual(figures(item({ type: 'event', allDay: today })), []);
  assert.deepEqual(figures(moving({ planned: false, distance: 24800, minutes: 65, load: 0 }), { distance: 62000, climb: 890 }).map((x) => x[0]), ['25', '1 h 5 min'], 'and what was done is only what was done');
});
test('and what’s drawn isn’t said again, while everything else still is', () => {
  assert.deepEqual(names(moving({})), [['Notes', 'Easy today']], 'its name has “endurance ride” in it already');
  assert.deepEqual(names(moving({}, { title: 'Long ride' })), [['The plan', 'Endurance ride'], ['Notes', 'Easy today']]); assert.deepEqual(names(moving({ planned: false }, { title: 'Morning loop' })), [['What you did', 'Endurance ride'], ['Notes', 'Easy today']]);
  assert.deepEqual(names(moving({}, { allDay: undefined, title: 'Long ride' })), [['The plan', 'Endurance ride'], ['Notes', 'Easy today']]); assert.deepEqual(f.factsOf(moving({}), a).map((x) => x.name), ['When', 'The plan', 'How hard', 'Notes'], 'where nothing’s drawn it’s all in words');
  const all = item({ type: 'event', starts: '2026-12-26T09:00:00Z', data: { location: 'The hall', people: ['per_1'], leave: '2026-12-26T08:30:00Z', repeat: { every: 'week', interval: 1 }, alerts: [10], notes: 'Bring a mat' } }); assert.deepEqual(names(all), f.factsOf(all, a).map((x) => [x.name, x.text ?? x.words]));
});
test('nor is it under its name', () => {
  const linked = [{ id: 'itm_r', type: 'document', title: 'Box Hill loop' }], ride = moving({ route: 'itm_r', distance: 62000 }, { allDay: undefined, starts: '2026-12-26T09:00:00Z' });
  assert.equal(said(ride, { linked, told: 'Dry until 14:00' }), 'Box Hill loop. Dry until 14:00.'); assert.equal(said(moving({}), { told: 'Dry until 21:00' }), 'Dry until 21:00'); assert.equal(said(moving({})), '');
  assert.equal(said(item({ type: 'event', starts: '2026-12-26T09:00:00Z' })), ''); assert.equal(said(item({ type: 'task', data: { due: today } })), f.leadOf(item({ type: 'task', data: { due: today } }), a));
});
test('which pictures there could be', () => {
  assert.deepEqual(f.picturesOf(moving({}), true), { session: true }); assert.deepEqual(f.picturesOf(moving({}), false), {}, 'somebody else’s training is never asked for');
  assert.deepEqual(f.picturesOf(moving({ route: 'itm_r' }), true), { session: true, route: 'itm_r' }); assert.deepEqual(f.picturesOf(moving({ route: 'itm_r', planned: false }), true), { route: 'itm_r' }); assert.deepEqual(f.picturesOf(moving({ sport: 'strength' }), true), {}, 'there’s no shape to that');
  assert.deepEqual(f.picturesOf(moving({ planned: false }), true), { went: true }); assert.deepEqual(f.picturesOf(moving({ planned: false, indoor: true }), true), {});
  assert.deepEqual(f.picturesOf(item({ type: 'event', data: { location: ' The Hall ' } }), true), { place: 'The Hall' }); assert.deepEqual(f.picturesOf(item({ type: 'event', data: { location: 'https://meet.example/a' } }), true), {}, 'a meeting’s address is nowhere on a map');
});
test('where it is comes only from places kept already', () => {
  const place = (id: string, title: string, address?: string, x: object = {}) => item({ id, type: 'place', title, data: { lat: 51, lon: -1, address, saved: true }, ...x }), all = [place('plc_1', 'The Oak', '1 Mill Lane'), place('plc_2', 'Hall'), place('plc_3', 'The oak', undefined, { sealed: true }), item({ id: 'itm_9', type: 'event', title: 'The Oak' })];
  assert.equal(f.placeIn(all, 'the oak', [])?.id, 'plc_1'); assert.equal(f.placeIn(all, '1 mill  lane', [])?.id, 'plc_1'); assert.equal(f.placeIn(all, 'The Oak, 1 Mill Lane', [])?.id, 'plc_1'); assert.equal(f.placeIn(all, 'The Oaks', []), undefined, 'a name that’s only like it isn’t it');
  assert.equal(f.placeIn(all, 'Upstairs', ['plc_2'])?.id, 'plc_2', 'or it’s linked to one'); assert.equal(f.placeIn([...all, place('plc_4', 'Hall')], 'Hall', []), undefined, 'two of the same name could be either'); assert.equal(f.placeIn(all, 'The Oak', ['plc_2'])?.id, 'plc_1', 'its own words first');
});
