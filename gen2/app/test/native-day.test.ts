// Any day but today as the app has it (../src/native/day-paper.ts). Everyone and everything in it is made up.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { readFileSync, writeFileSync } from 'node:fs';
import type { Moment } from '../src/parts/kinds.ts'; import type { Hour } from '../src/parts/sky.ts'; import { addDays, instantOn } from '../src/parts/words.ts';
import { dayPaper, whenOf, type Asked } from '../src/native/day-paper.ts'; import { ofDay, sceneOf, skyOf } from '../src/native/scene.ts'; import { fits } from './native-fits.ts'; import { isNative, type Paper, type Part, type Row } from '../src/native/paper.ts'; import type { Shown } from '../src/native/today-paper.ts';
const ZONE = 'Europe/London', T = '2026-10-15', D = addDays(T, 1), at = (t: string, d = D) => instantOn(ZONE, d, t);
const m = (id: string, o: Partial<Moment> = {}): Moment => ({ id, item: id, type: 'event', slot: 'timed', title: id, source: 'inflite', space: 'me', actions: [], past: false, ...o }) as Moment;
const task = (id: string, o: Partial<Moment> = {}) => m(id, { type: 'task', slot: 'to-do', actions: [{ kind: 'done', label: 'Done', route: 'items.change', params: { id }, body: { version: 1, data: { done: 'x' } } }], ...o });
const hoursOn = (d: string): Hour[] => Array.from({ length: 24 }, (_, i) => { const time = `${String(i).padStart(2, '0')}:00`, wet = i >= 17; return { time, at: at(time, d), temp: 6 + 7 * Math.sin(Math.max(0, Math.PI * (i - 6) / 14)), rain: wet, mm: wet ? 1.2 : 0, chance: wet ? 80 : 5, wind: 12, sky: wet ? 'rain' : 'part', label: wet ? 'Rain' : 'Partly cloudy' }; });
const day = (moments: Moment[], date = D, o: Partial<Shown> = {}): Shown => ({ date, zone: ZONE, moments, weather: { place: 'Home', hours: hoursOn(date), say: 'Dry until 17:00, then rain. High 13°.', day: { sky: 'rain', high: 13, low: 6, sunrise: at('07:26', date), sunset: at('18:01', date) } }, ...o });
const paper = (d: Shown, o: Partial<Asked> = {}) => dayPaper({ day: d, now: Date.parse(at('19:42', T)), today: T, shows: { off: [], order: [] }, missing: [], write: (id) => `/people/${id}`, isOn: () => false, every: false, face: (id, name) => ({ id, name }), notes: [], ...o });
const part = (p: { parts: Part[] }, id: string) => p.parts.find((x) => x.id === id), rows = (p: { parts: Part[] }, id: string): Row[] => { const x = part(p, id); return x?.k === 'list' ? x.rows : []; };
const swim = m('Swim', { at: at('07:30'), until: at('08:30'), where: 'The baths' }), lunch = m('Lunch', { at: at('13:00'), until: at('14:00'), where: 'The Heron, Mill Lane', with: [{ id: 'per_sam', name: 'Sam' }] }), choir = m('Choir', { at: at('19:00') });

test('tomorrow has its first thing on the card, the rest along the sun’s way and under it, and its own weather', () => {
  const { paper: p } = paper(day([choir, task('Post the parcel'), lunch, swim, m('Half-term', { slot: 'all-day' })])); assert.deepEqual([p.title, p.says], ['Tomorrow', 'Friday 16 October. Starts at 07:30 with Swim.']);
  assert.deepEqual((part(p, 'arc') as Extract<Part, { k: 'arc' }>).items.map((x) => x.time), ['07:30', '13:00', '19:00']); assert.deepEqual(p.parts.slice(0, 2).map((x) => x.id), ['arc', 'next']); assert.deepEqual(rows(p, 'next').map((r) => r.title), ['Swim']);
  const later = part(p, 'later') as Extract<Part, { k: 'list' }>; assert.equal(later.title, 'Later tomorrow'); assert.deepEqual(later.rows.map((r) => [r.title, r.end, r.face?.name]), [['Lunch', '13:00', 'Sam'], ['Choir', '19:00', undefined]]); assert.deepEqual(rows(p, 'whole').map((r) => r.title), ['Half-term']);
  const hours = part(p, 'hours') as Extract<Part, { k: 'hours' }>; assert.deepEqual([hours.items.length, hours.items[0]!.at, hours.items[23]!.at], [24, 0, 23]); assert.deepEqual(rows(p, 'sky').map((r) => [r.title, r.end]), [['Rain from 17:00', '13°']]); assert.deepEqual(p.up, { href: '/', label: 'Today' });
});
test('what began the night before goes on, and isn’t said to be all day', () => {
  const night = m('Sleeper train', { slot: 'all-day', at: at('22:00', T), until: at('07:10'), detail: 'Until 07:10' }), whole = (all: Moment[]) => { const x = part(paper(day(all)).paper, 'whole'); return x?.k === 'list' ? [x.title, x.rows.length] : []; };
  assert.deepEqual([whole([night]), whole([night, m('Half-term', { slot: 'all-day' })])], [['Goes on', 1], ['All day', 2]]);
});
test('every day leads to the ones beside it, and today is Today', () => {
  const ends = (d: string) => (part(paper(day([], d)).paper, 'turn') as Extract<Part, { k: 'acts' }>).acts.map((x) => [x.label, x.href]); assert.deepEqual(ends(D), [['Today', '/'], ['Saturday', '/day/2026-10-17'], ['Week', '/week/2026-10-16']]); assert.deepEqual(ends('2026-10-17').slice(0, 2), [['Tomorrow', `/day/${D}`], ['Sunday', '/day/2026-10-18']]); assert.deepEqual(ends('2026-10-14').slice(0, 2), [['Tuesday', '/day/2026-10-13'], ['Today', '/']]);
});
test('a day with nothing on it says so, and something can be added; one that’s been can’t be added to from there', () => {
  const { paper: p, does } = paper(day([], '2026-10-20', { weather: null })); assert.deepEqual([p.title, p.says], ['Tuesday', '20 October. Nothing planned.']); assert.deepEqual((part(p, 'now') as Extract<Part, { k: 'acts' }>).acts.map((x) => [x.label, x.kind]), [['Add something', 'go']]); assert.equal(does.add, 'add'); assert.equal(part(p, 'sky'), undefined);
  const was = paper(day([m('Choir', { at: at('19:00', '2026-10-14'), past: true })], '2026-10-14')).paper; assert.deepEqual([was.title, was.says], ['Yesterday', 'Wednesday 14 October.']); assert.equal(rows(was, 'next')[0]!.tone, 'past'); assert.equal(paper(day([], '2026-10-14')).paper.says, 'Wednesday 14 October. Nothing was planned.'); assert.equal(part(paper(day([], '2026-10-14')).paper, 'now'), undefined);
  assert.match(paper(day([], D, { hid: 1 }), { shows: { off: ['training'], order: [] } }).paper.says!, /Nothing else that day\.$/);
});
test('to-dos are ticked there, a suggestion is answered there, and every id does something', () => {
  const offer = m('pln_1', { item: undefined, type: 'activity', title: 'Move your ride', at: at('16:00'), actions: [{ kind: 'approve', label: 'Yes', route: 'plans.approve', params: { id: 'pln_1' } }, { kind: 'dismiss', label: 'No thanks', route: 'plans.dismiss', params: { id: 'pln_1' } }] } as Partial<Moment>), { paper: p, does } = paper(day([swim, offer, ...['a', 'b', 'c', 'd', 'e', 'f'].map((x) => task(x)), m('Nan’s birthday', { type: 'person', slot: 'all-day' })]));
  assert.equal(rows(p, 'to-do').length, 4); assert.equal(does['to-do'], 'every'); assert.ok('tick' in (does['tick:a'] as object)); assert.deepEqual(rows(p, 'later')[0]!.acts!.map((x) => x.label), ['Yes', 'No thanks']); assert.equal(rows(p, 'birthdays')[0]!.face!.name, 'Nan'); assert.ok(rows(p, 'to-do').every((r) => r.tick!.todo), 'ticked, it’s done and crossed out');
  const ids = p.parts.map((x) => x.id); assert.equal(new Set(ids).size, ids.length); for (const x of p.parts) for (const a of x.k === 'acts' ? x.acts : x.k === 'list' ? [...x.rows.flatMap((r) => [...r.acts ?? [], ...r.tick ? [r.tick] : []]), ...x.end ? [x.end] : []] : []) assert.ok('href' in a && a.href || does[a.id], a.id);
});
test('the lake’s at the first thing’s hour while that’s in daylight, and at midday when it isn’t', () => {
  assert.equal(whenOf(day([swim])), Date.parse(swim.at!)); assert.equal(whenOf(day([choir])), Date.parse(at('12:00'))); assert.equal(whenOf(day([])), Date.parse(at('12:00')));
  const d = day([lunch]), s = sceneOf(ofDay(d, Date.parse(at('19:42', T))), 'shore', Date.parse(at('19:42', T)), { when: whenOf(d) })!; assert.equal(s.now.at, 13); assert.equal(s.up, 7.43);
});
test('any day and any week are the app’s, and the app’s made-up tomorrow is as this says it', () => {
  for (const x of ['/day/2026-10-16', '/week/2026-10-19']) assert.ok(isNative(x), x); assert.deepEqual(fits('/day/2026-10-16'), ['/day/:id', '2026-10-16']);
  const d = day([swim, lunch, choir, task('Post the parcel'), m('Half-term', { slot: 'all-day' })]), known = ofDay(d, Date.parse(at('19:42', T))), scene = { ...sceneOf(known, 'shore', Date.parse(at('19:42', T)), { when: whenOf(d) })!, hours: known!.hours.map((h) => skyOf(h)) }, next = day([m('Market', { at: at('10:00', '2026-10-17') })], '2026-10-17'), text = `${JSON.stringify({ at: `/day/${D}`, ...paper(d, { scene, whole: true, next }).paper }, null, 1)}\n`, file = new URL('../../ios/Fixtures/papers/paper-day.json', import.meta.url);
  if (process.env.WRITE) writeFileSync(file, text); assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')) as Paper, JSON.parse(text));
});
test('from the ground up: a day goes back to its own week, and its wheel ends on the day after', () => {
  const next = day([m('Market', { at: at('10:00', '2026-10-17') })], '2026-10-17'), { paper: p } = paper(day([swim, lunch, choir, task('Post the parcel')]), { whole: true, next }); assert.deepEqual(p.up, { href: '/week', label: 'Week' }); assert.deepEqual(paper(day([], '2026-10-20'), { whole: true }).paper.up, { href: '/week/2026-10-19', label: 'Week' });
  assert.deepEqual(p.parts.slice(0, 2).map((x) => x.id), ['arc', 'after']); assert.equal(part(p, 'next'), undefined); assert.equal(part(p, 'later'), undefined); assert.equal(rows(p, 'after')[0]!.detail, 'Saturday starts at 10:00'); assert.deepEqual([rows(p, 'to-do')[0]!.right!.label, rows(p, 'to-do')[0]!.left!.label], ['Done', 'Saturday']); assert.deepEqual((part(p, 'turn') as Extract<Part, { k: 'acts' }>).acts.map((x) => x.id), ['before', 'after']);
  assert.equal(rows(paper(day([m('Choir', { at: at('19:00', '2026-10-14') })], '2026-10-14'), { whole: true, next: day([], T) }).paper, 'after')[0]!.href, '/', 'the day after yesterday is today');
});
