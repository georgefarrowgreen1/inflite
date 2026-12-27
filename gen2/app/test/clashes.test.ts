// What a time runs into and when else is free, against days as the real core gives them, so that neither can change what a line means alone.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Item, NewItem } from '@inflite/contract';
import { addAll, at, envWith, maya, shared, tom } from '../../services/core/test/scene.ts'; import { makeDays } from '../../services/core/src/views/day.ts'; import { repeatDays, shortOf } from '../../services/core/src/views/when.ts';
import { allRead, clashSaid, clashesOf, fallsOn, freeNear, keptAs, sameAs, timesOf, weeksFor, type Near } from '../src/parts/clashes.ts'; import type { View } from '../src/parts/days.ts'; import { begins, blank, type Draft, type Repeat } from '../src/parts/draft.ts'; import { addDays } from '../src/parts/words.ts';

const L = 'Europe/London', WED = '2026-12-23', THU = '2026-12-24', near: Near = { zone: L, now: Date.parse('2026-12-23T09:05:00Z') };
const event = (title: string, day: string, from: string, to: string, data: object = {}, more: object = {}) => ({ type: 'event', title, starts: at(day, from), ...(to ? { ends: at(to < from ? addDays(day, 1) : day, to) } : {}), data, ...more }) as unknown as NewItem;
/** Maya's days with these in them, from the real core. */
async function days(all: NewItem[], from = '2026-12-21', n = 14, now = near.now): Promise<View[]> { const env = envWith(); await addAll(env, maya, all); return (await makeDays(env, maya, from, addDays(from, n), now)).days; }
const draft = (day: string, from: string, to: string, more: Partial<Draft> = {}): Draft => ({ ...blank('event', { zone: L, now: near.now }, { day }), from, to, ...more });
const said = (d: Draft, v: View[], o = near) => clashSaid(clashesOf(d, v, o), o), free = (d: Draft, v: View[], o = near) => freeNear(d, v, o).map((f) => f.label);
const every = (e: Repeat['every'], more: Partial<Repeat> = {}): Partial<Draft> => ({ repeat: { every: e, interval: 1, ...more } });
const lunch = event('Lunch with Sam', WED, '13:00', '14:00'), dentist = event('Dentist', WED, '13:30', '14:15');

test('one thing in the way is named with when it is, two are named, and more are counted', async () => {
  const v = await days([lunch, dentist]), more = await days([lunch, dentist, event('Choir', WED, '12:00', '18:00'), event('Bins', WED, '13:45', '13:50')]);
  assert.equal(said(draft(WED, '12:30', '13:15'), v), 'Overlaps Lunch with Sam, 13:00 to 14:00'); assert.equal(said(draft(WED, '13:00', '14:00'), v), 'Overlaps Lunch with Sam, 13:00 to 14:00, and Dentist'); assert.equal(said(draft(WED, '13:00', '14:00'), more), 'Overlaps 4 things');
  assert.equal(said(draft(WED, '16:00', '17:00'), v), '', 'and with nothing in the way nothing’s said'); assert.deepEqual(free(draft(WED, '16:00', '17:00'), await days([])).length > 0, true); assert.equal(said(draft(WED, '16:00', '17:00'), await days([])), '');
  assert.match(said(draft(WED, '13:00', '14:00'), await days([event(`A ${'very '.repeat(60)}long name`, WED, '13:00', '14:00')])), /^Overlaps A very .{40,60}…, 13:00 to 14:00$/);
});
test('touching isn’t overlapping', async () => {
  const v = await days([lunch]); assert.deepEqual([said(draft(WED, '12:00', '13:00'), v), said(draft(WED, '14:00', '15:00'), v)], ['', '']); assert.notEqual(said(draft(WED, '13:59', '15:00'), v), ''); assert.notEqual(said(draft(WED, '12:00', '13:01'), v), '');
});
test('what counts is an event, a planned session or a booking, in any space; nothing for a whole day, to do, voted on or over', async () => {
  const env = envWith(); await shared(env, 'spc_home', 'Home', [[maya, 'owner'], [tom, 'edit']]); await shared(env, 'spc_club', 'Club', [[tom, 'owner']]); const see = async (x: object, by = maya) => { const e = envWith(); await shared(e, 'spc_home', 'Home', [[maya, 'owner'], [tom, 'edit']]); await shared(e, 'spc_club', 'Club', [[tom, 'owner']]); await addAll(e, by, [x as unknown as NewItem]); return said(draft(WED, '13:00', '14:00'), (await makeDays(e, maya, '2026-12-21', '2026-12-28', near.now)).days); };
  assert.equal(await see(event('Boiler', WED, '13:30', '14:30', {}, { space: 'spc_home' }), tom), 'Overlaps Boiler, 13:30 to 14:30'); assert.equal(await see(event('Their own', WED, '13:30', '14:30', {}, { space: 'spc_club' }), tom), '');
  assert.equal(await see({ type: 'activity', title: 'Easy run', starts: at(WED, '13:15'), data: { sport: 'run', planned: true, minutes: 40 } }), 'Overlaps Easy run, 40 min, 13:15 to 13:55'); assert.equal(await see({ type: 'activity', title: 'Easy run', starts: at(WED, '13:15'), data: { sport: 'run', planned: true, minutes: 40, done: true } }), '');
  const booked = (kind: string, title: string, starts: string, ends?: string, more: object = {}) => ({ type: 'trip', title: 'Lisbon', allDay: WED, allDayUntil: addDays(WED, 3), data: { parts: [{ id: 'a', kind, title, starts, ...(ends ? { ends } : {}), ...more }] } });
  assert.equal(await see(booked('train', 'Train to Sintra', at(WED, '13:41'), at(WED, '14:20'))), 'Overlaps Train to Sintra, 13:41 to 14:20'); assert.equal(await see(booked('activity', 'Tram 28', at(WED, '13:30'), undefined, { notes: 'Until late' })), 'Overlaps Tram 28, 13:30');
  assert.equal(await see(booked('stay', 'Casa do Alecrim', at(WED, '12:00'), at(addDays(WED, 1), '05:00'))), '', 'somewhere to sleep isn’t somewhere to be'); assert.equal(await see(booked('car', 'Hired car', at(WED, '10:00'), at(addDays(WED, 2), '10:00'))), '', 'nor is a hired car');
  assert.equal(await see({ type: 'event', title: 'Tom away', allDay: WED, data: {} }), ''); assert.equal(await see({ type: 'task', title: 'Ring Nan', data: { due: at(WED, '13:30') } }), ''); assert.equal(await see({ type: 'person', title: 'Ada', data: { kind: 'person', birthday: '--12-23' } }), '');
  assert.equal(await see({ type: 'event', title: 'Sunday ride', data: { poll: { options: [{ id: 'a', starts: at(WED, '13:15') }, { id: 'b', starts: at(THU, '13:15') }] } } }), '', 'it isn’t settled');
  const later = { ...near, now: Date.parse('2026-12-23T14:30:00Z') }; assert.equal(said(draft(WED, '13:00', '16:00'), await days([lunch], '2026-12-21', 7, later.now), later), '', 'it’s over'); assert.equal(said(draft(WED, '13:00', '14:00'), await days([lunch]), later), '', 'and so is this, though the day was read before it was');
});
test('something with no end is taken to last half an hour, and its end isn’t made up', async () => {
  const v = await days([event('Ring Uma', WED, '13:00', '')]); assert.equal(said(draft(WED, '13:15', '14:00'), v), 'Overlaps Ring Uma, 13:00'); assert.equal(said(draft(WED, '13:30', '14:00'), v), ''); assert.equal(said(draft(WED, '12:45', ''), v), 'Overlaps Ring Uma, 13:00');
});
test('what’s being changed doesn’t clash with itself, and other times of the same series don’t clash with it', async () => {
  const v = await days([event('Yoga', '2026-12-16', '18:00', '19:00', { repeat: { every: 'week' }, zone: L })]), it = v.find((d) => d.date === WED)!.moments[0]!.item!; assert.equal(said(draft(WED, '18:30', '19:30'), v), 'Overlaps Yoga, 18:00 to 19:00'); assert.equal(said(draft(WED, '18:30', '19:30'), v, { ...near, except: [it] }), '');
  assert.equal(said(draft('2026-12-16', '18:15', '19:15', every('week')), v, { ...near, except: [it] }), '');
});
test('across midnight', async () => {
  const v = await days([event('Night train', WED, '23:30', '06:10'), event('Breakfast', THU, '06:00', '06:30')]); assert.equal(said(draft(WED, '23:00', '00:30'), v), 'Overlaps Night train, 23:30 to 06:10', 'on both days, and one thing'); assert.equal(said(draft(THU, '05:00', '05:30'), v), 'Overlaps Night train, 23:30 to 06:10', 'though it began the day before');
  assert.equal(said(draft(WED, '22:00', '07:00'), v), 'Overlaps Night train, 23:30 to 06:10, and Breakfast');
});
test('what lasts a day or more is somewhere to be, not something to be at; nor is a room for the night, or when a parcel may come', async () => {
  const from = async (x: object, more: object = {}) => { const env = envWith(); await addAll(env, maya, [x as unknown as NewItem], more); return said(draft(THU, '10:00', '12:00'), (await makeDays(env, maya, '2026-12-21', '2027-01-04', near.now)).days); }, mail = { source: 'gen1-day', readonly: true };
  const on = (title: string, a: string, b: string) => ({ type: 'event', title, starts: a, ends: b, data: {} });
  assert.equal(await from(on('The fair', at(WED, '09:00'), at('2026-12-26', '17:00'))), ''); assert.equal(await from(on('The fair', at(WED, '14:00'), at(THU, '13:30'))), 'Overlaps The fair, 14:00 to 13:30');
  assert.equal(await from(on('The Mill Hotel', at(WED, '15:00'), at(THU, '11:00')), mail), ''); assert.equal(await from(on('Table for two', at(THU, '11:30'), at(THU, '13:00')), mail), 'Overlaps Table for two, 11:30 to 13:00'); assert.equal(await from(on('Parcel from Ada’s Books', at(THU, '10:00'), at(THU, '14:00')), mail), ''); assert.equal(await from(on('Parcel from Ada’s Books', at(THU, '10:00'), at(THU, '14:00'))), 'Overlaps Parcel from Ada’s Books, 10:00 to 14:00', 'one written by hand is');
});
test('a session with no length is taken to last an hour, as core takes it', async () => {
  const v = await days([{ type: 'activity', title: 'Long ride', starts: at(WED, '13:00'), data: { sport: 'ride', planned: true } } as unknown as NewItem]); assert.match(said(draft(WED, '13:45', '14:30'), v), /^Overlaps Long ride, 13:00$/); assert.equal(said(draft(WED, '14:00', '14:30'), v), '');
  assert.equal(said(draft(WED, '13:00', '14:30'), v, { ...near, links: [v.find((d) => d.date === WED)!.moments[0]!.item!] }), '', 'and one it’s linked to is the same ride');
});
test('a repeat kept on another place’s clocks is on when they say, and said by the person’s own', async () => {
  // (New York's clocks change two weeks before London's, so 09:00 there is 13:00 here for those two weeks)
  const NY = 'America/New_York', o = { ...near, now: Date.parse('2027-03-01T09:00:00Z') }, v = await days([event('Lunch', '2027-03-17', '13:00', '13:30')], '2027-03-01', 42, o.now), copy = draft('2027-03-03', '09:00', '10:00', { ...every('week'), zone: NY });
  assert.equal(said(copy, v, o), 'Overlaps Lunch 1 of the next 5 times: 17 March'); assert.deepEqual(free(copy, v, o), [], 'a time here wouldn’t be the time on the sheet'); assert.equal(said(draft('2027-03-03', '14:00', '15:00', every('week')), v, o), '');
  assert.equal(said(draft('2027-03-03', '14:00', '15:00', every('week')), v, { ...o, kept: NY }), 'Overlaps Lunch 1 of the next 5 times: 17 March', 'one that’s being changed as well, though the sheet has it by the clocks here');
  // (late on a Tuesday there is Wednesday here, and a day it's left out is one of theirs)
  const late = draft('2027-03-03', '01:00', '02:00', every('week', { on: [2] })), w = { ...o, kept: NY }; assert.deepEqual(timesOf(late, w).map((t) => t.day).slice(0, 4), ['2027-03-03', '2027-03-10', '2027-03-17', '2027-03-24']); assert.deepEqual(timesOf(late, { ...w, out: ['2027-03-09'] }).map((t) => t.day).slice(0, 2), ['2027-03-03', '2027-03-17']);
});
test('the clocks going back, and forward', async () => {
  const back = '2026-10-25', o = { ...near, now: Date.parse('2026-10-24T09:00:00Z') }, v = await days([event('Night watch', back, '00:30', '01:45')], '2026-10-19', 14, o.now); // (01:45 the first time round)
  assert.equal(timesOf(draft(back, '00:00', '03:00'), o)[0]!.to - timesOf(draft(back, '00:00', '03:00'), o)[0]!.from, 4 * 36e5, 'three hours by the clock are four'); assert.equal(said(draft(back, '00:00', '03:00'), v, o), 'Overlaps Night watch, 00:30 to 01:45'); assert.equal(said(draft(back, '02:00', '03:00'), v, o), '');
  const on = '2027-03-28', p = { ...near, now: Date.parse('2027-03-27T09:00:00Z') }, w = await days([event('Lunch', on, '13:00', '14:00')], '2027-03-22', 14, p.now); assert.equal(said(draft(on, '13:30', '14:30'), w, p), 'Overlaps Lunch, 13:00 to 14:00'); assert.deepEqual(free(draft(on, '13:00', '14:00'), w, p), ['Free at 11:45', 'Free at 14:15', 'Monday, 13:00'], 'and days are read by the person’s own clocks');
});
test('a day not on the device says nothing', async () => {
  const v = (await days([lunch])).filter((d) => d.date <= WED), d = draft(THU, '13:00', '14:00'); assert.equal(clashesOf(d, v, near)[0]!.with, null); assert.equal(said(d, v), ''); assert.deepEqual(free(d, v), []); assert.deepEqual(free(draft(WED, '13:00', '14:00'), v), ['Free at 11:45', 'Free at 14:15'], 'nor is it called free');
  assert.equal(said(draft(WED, '13:00', '14:00'), []), ''); assert.ok(allRead([{ source: 'weather' }, { source: 'tasks' }])); assert.ok(!allRead([{ source: 'weather' }, { source: 'repeats' }])); assert.ok(!allRead([{ source: 'gen1-calendar' }]));
});
test('free times: the nearest either side, and the day after, with room between, as long as what was chosen', async () => {
  const v = await days([lunch, event('Swim', THU, '13:00', '13:30')]); assert.deepEqual(free(draft(WED, '13:00', '14:00'), v), ['Free at 11:45', 'Free at 14:15', 'Tomorrow, 13:45']); assert.deepEqual(free(draft(WED, '13:00', '13:05'), await days([lunch])), ['Free at 12:30', 'Free at 14:15', 'Tomorrow, 13:00']);
  const d = draft(WED, '13:00', '14:30'), f = freeNear(d, v, near)[0]!; assert.equal(f.from, '11:15'); assert.deepEqual([begins(d, f).from, begins(d, f).to], ['11:15', '12:45']);
  assert.deepEqual(free(draft(WED, '13:00', '14:00'), await days([lunch, event('Choir', WED, '14:20', '15:10'), event('Desk', WED, '09:00', '12:50')])), ['Free at 15:30', 'Tomorrow, 13:00', 'Friday, 13:00'], 'a gap that’s too short isn’t one, and there’s only one that day');
  assert.deepEqual(free(draft(WED, '13:00', '14:00'), await days([lunch, event('Choir', WED, '15:30', '16:30'), event('Desk', WED, '09:00', '12:50')])), ['Free at 14:15', 'Free at 16:45', 'Tomorrow, 13:00'], 'each gap once');
  assert.deepEqual(free(draft('2026-12-30', '20:30', '21:30'), await days([event('Film', '2026-12-30', '20:00', '22:00')])), ['Free at 18:45', '31 December, 20:00', '1 January, 20:00'], 'nothing before eight in the morning or after nine at night'); assert.deepEqual(free(draft(WED, '07:00', '22:00'), v), [], 'and nothing for what would never fit');
});
test('free times are never in the past', async () => {
  const now = Date.parse('2026-12-23T12:50:00Z'), o = { ...near, now }; assert.deepEqual(free(draft(WED, '13:00', '13:30'), await days([lunch], '2026-12-21', 14, now), o), ['Free at 14:15', 'Tomorrow, 13:00', 'Friday, 13:00']);
  const late = { ...near, now: Date.parse('2026-12-23T20:40:00Z') }; assert.deepEqual(free(draft(WED, '21:00', '22:00'), await days([event('Film', WED, '21:00', '22:00')], '2026-12-21', 14, late.now), late), ['Tomorrow, 20:00', 'Friday, 20:00']);
});
test('a repeat is looked at over its next five times', async () => {
  const daily = draft(WED, '13:00', '14:00', every('day')), v = await days([lunch, event('Choir', '2026-12-25', '13:30', '14:30')]); assert.equal(said(daily, v), 'Overlaps something 2 of the next 5 times: 23 and 25 December'); assert.deepEqual(free(daily, v), ['Free at 11:45', 'Free at 14:45'], 'free on all of them');
  assert.equal(said(daily, await days([lunch])), 'Overlaps Lunch with Sam 1 of the next 5 times: 23 December'); assert.equal(said(daily, await days([event('Lunch', WED, '13:00', '14:00', { repeat: { every: 'day' } })])), 'Overlaps Lunch each of the next 5 times'); assert.equal(said(daily, await days([])), '');
  const weekly = draft(WED, '13:00', '14:00', every('week')); assert.equal(said(weekly, await days([lunch])), 'Overlaps Lunch with Sam, 13:00 to 14:00', 'with later weeks not here, only the first is spoken for'); assert.deepEqual(free(weekly, await days([lunch])), []); assert.equal(said(weekly, await days([event('Bins', '2026-12-30', '13:00', '14:00')])), '');
  // (one that began long ago, changed now: what's to come is what matters, and the days it's left out are left out)
  const old = draft('2019-01-02', '13:00', '14:00', every('week')), all = await days([lunch], '2026-12-21', 42); assert.deepEqual(timesOf(old, near).map((t) => t.day), ['2026-12-23', '2026-12-30', '2027-01-06', '2027-01-13', '2027-01-20']); assert.equal(said(old, all), 'Overlaps Lunch with Sam 1 of the next 5 times: 23 December'); assert.equal(said(old, all, { ...near, out: [WED] }), ''); assert.notEqual(said(draft(WED, '13:00', '14:00'), all, { ...near, out: [WED] }), '', 'but one of them moved to such a day by itself is on it'); assert.equal(said(old, await days([lunch, event('Lunch with Sam', '2027-01-06', '13:00', '14:00')], '2026-12-21', 42)), 'Overlaps Lunch with Sam 2 of the next 5 times: 23 December and 6 January');
  assert.equal(timesOf(draft(WED, '13:00', '14:00', every('month')), near).length, 3, 'within 62 days'); assert.equal(timesOf(draft(WED, '13:00', '14:00', every('day', { count: 2 })), near).length, 2);
});
test('a repeat falls on the days core has it on', () => {
  const rules: Repeat[] = [{ every: 'day' }, { every: 'day', interval: 3 }, { every: 'week' }, { every: 'week', interval: 2, on: [1, 5] }, { every: 'week', on: [5, 1, 1] }, { every: 'week', on: [1, 2, 3, 4, 5], count: 7 }, { every: 'month' }, { every: 'month', interval: 2, day: 30 }, { every: 'year' }, { every: 'day', until: '2027-01-04' }, { every: 'month', count: 3 }] as Repeat[];
  const take = (g: Generator<string>, n: number, from = '') => { const out: string[] = []; for (const d of g) { if (d < from) continue; if (out.push(d) >= n) break; } return out; };
  for (const r of rules) for (const first of [WED, '2026-12-27', '2027-01-31', '2024-02-29']) { assert.deepEqual(take(fallsOn(r, first), 9), take(repeatDays(r, first), 9), `${JSON.stringify(r)} from ${first}`); const on = addDays(first, 800); assert.deepEqual(take(fallsOn(r, first, on), 5, on), take(repeatDays(r, first, on), 5, on), `${JSON.stringify(r)} from ${first}, later`); assert.deepEqual(take(fallsOn(r, first, on, true), 5, on), take(repeatDays(r, first, on, 'skip'), 5, on), `${JSON.stringify(r)} from ${first}, where short months go without`); }
});
test('a repeat that’s changed keeps what its own calendar has of it, and a copy or one time by itself doesn’t', async () => {
  const from = (source: string, data: object = {}) => ({ id: 'evt_1', type: 'event', title: 'Rent', source, links: [], data }) as unknown as Item, NY = 'America/New_York', out = ['2027-01-14T01:00:00.000Z'];
  for (const source of ['inflite', 'mail', 'statement', 'gen1-calendar', 'google~work', 'outlook', 'icloud~1']) assert.equal(keptAs(from(source), 'all', L).skip, shortOf({ source }) === 'skip', source);
  assert.deepEqual(keptAs(from('google', { zone: NY, except: out }), 'all', L), { kept: NY, out: ['2027-01-13'], skip: true }, 'the day it was there'); assert.deepEqual(keptAs(from('google', { zone: NY, except: out }), 'copy', L), { kept: NY, out: ['2027-01-13'], skip: false });
  assert.deepEqual(keptAs(from('google', { zone: NY, except: out }), 'one', L), { kept: NY }); assert.deepEqual(keptAs(from('google', { zone: NY }), null, L), {}, 'a copy of one time is on the clocks here, however it’s then repeated'); assert.equal(keptAs(from('google', { zone: 'Nowhere/There' }), 'all', 'Europe/Paris').kept, 'Europe/Paris', 'as core has it');
  // (on the 31st: February goes without, in Google’s calendar, and has it on the 28th in ours)
  const o = { ...near, now: Date.parse('2027-02-01T09:00:00Z') }, v = await days([event('Lunch', '2027-02-28', '13:00', '14:00')], '2027-02-01', 91, o.now), rent = draft('2027-01-31', '13:00', '13:30', every('month')); assert.equal(said(rent, v, { ...o, ...keptAs(from('inflite'), 'all', L) }), 'Overlaps Lunch 1 of the next 2 times: 28 February'); assert.equal(said(rent, v, { ...o, ...keptAs(from('google'), 'all', L) }), '');
});
test('its series, and a session linked from either end, are the same thing', () => {
  const on = (id: string, type: string, links: string[] = [], data: object = {}) => ({ id, type, links, data }) as unknown as Item, all = [on('a', 'event', [], { series: 'evt_1' }), on('b', 'event', [], { series: 'evt_2' }), on('c', 'activity', ['evt_1']), on('d', 'activity', ['evt_3']), on('e', 'event', ['evt_1']), on('f', 'document', ['evt_1']), on('g', 'event')], ids = (i: Item) => all.filter(sameAs(i)).map((x) => x.id);
  assert.deepEqual(ids(on('evt_1', 'event', [], { repeat: { every: 'week' } })), ['a', 'c']); assert.deepEqual(ids(on('evt_1', 'event')), ['c'], 'another event that’s linked is still another event'); assert.deepEqual(ids(on('evt_9', 'event', [], { series: 'evt_2' })), ['b']);
});
test('it asks for whole weeks, as Day does, and for none while there’s nothing to ask', () => {
  const w = (d: Draft) => weeksFor([d], near); assert.deepEqual(w(draft(WED, '13:00', '14:00')), ['2026-12-21']); assert.deepEqual(w(draft('2026-12-26', '13:00', '14:00')), ['2026-12-21', '2026-12-28']); assert.deepEqual(w(draft(WED, '13:00', '14:00', every('week'))), ['2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18']); assert.deepEqual(w(draft('2026-12-27', '23:00', '01:00', every('week', { interval: 2 }))).length, 10);
  for (const d of [draft(WED, '', ''), draft('', '13:00', ''), draft(WED, '13:00', '14:00', { allDay: true }), draft(WED, '13:00', '14:00', { vote: true }), draft('2026-12-20', '13:00', '14:00'), draft('0002-12-23', '13:00', '14:00')]) { assert.deepEqual(w(d), []); assert.deepEqual(clashesOf(d, [], near), []); assert.deepEqual(freeNear(d, [], near), []); }
  assert.deepEqual(weeksFor([draft('2026-12-26', '13:00', ''), draft('2026-12-27', '13:00', '')], near), ['2026-12-21']);
});
