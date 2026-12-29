// Your week as the app has it (../src/native/week-paper.ts). Everything in it is made up.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import type { View } from '../src/parts/days.ts'; import type { Moment } from '../src/parts/kinds.ts'; import { addDays, instantOn } from '../src/parts/words.ts';
import { weekPaper, type Asked } from '../src/native/week-paper.ts'; import type { Part } from '../src/native/paper.ts';
const ZONE = 'Europe/London', FROM = '2026-10-12', TODAY = '2026-10-15', at = (d: string, t: string) => instantOn(ZONE, d, t), m = (id: string, o: Partial<Moment> = {}) => ({ id, item: id, type: 'event', slot: 'timed', title: id, source: 'inflite', space: 'me', actions: [], past: false, ...o }) as Moment;
const day = (n: number, moments: Moment[] = []): View => ({ date: addDays(FROM, n), zone: ZONE, moments, weather: n < 3 ? null : { place: 'Home', hours: [], say: '', day: { sky: n === 4 ? 'rain' : 'part', high: 12.3, low: -.4 } } });
const paper = (days: View[], o: Partial<Asked> = {}) => weekPaper({ from: FROM, days, now: Date.parse(at(TODAY, '12:00')), today: TODAY, zone: ZONE, missing: [], notes: [], ...o }), of = <K extends Part['k']>(p: { parts: Part[] }, k: K) => p.parts.filter((x) => x.k === k) as Extract<Part, { k: K }>[];

test('seven days, each with what’s in it and how it’ll be, and today’s the open one', () => {
  const p = paper([day(0, [m('Choir', { at: at(FROM, '19:00') })]), day(1), day(2), day(3, [m('Lunch', { at: at(TODAY, '13:00') }), m('Post it', { type: 'task', slot: 'to-do' })]), day(4), day(5), day(6)]), d = of(p, 'days')[0]!; assert.equal(p.says, '12 to 18 October'); assert.equal(d.on, TODAY);
  assert.deepEqual(d.items.map((x) => x.short).join(''), 'MTWTFSS'); assert.deepEqual([d.items[3]!.name, d.items[3]!.says, d.items[3]!.count, d.items[3]!.href, d.items[3]!.high], ['Today', '13:00 Lunch and Post it', 2, `/day/${TODAY}`, '12°']); assert.equal(d.items[4]!.glyph, 'rain'); assert.equal(d.items[0]!.glyph, undefined, 'a day that’s been has none'); assert.equal(d.items[1]!.says, 'Nothing planned');
  const lists = of(p, 'list'); assert.deepEqual(lists.map((x) => x.fold ?? x.title), ['Monday 12 October', 'Thursday 15 October, today']); assert.equal(lists[0]!.rows[0]!.tone, 'past'); assert.deepEqual(lists[1]!.rows.map((r) => r.end), ['13:00', 'To do']);
});
test('a week with nothing on says so, unless some of it couldn’t be read, and hidden weather isn’t in it', () => {
  const none = Array.from({ length: 7 }, (_, i) => day(i)); assert.equal(paper(none).says, 'Nothing on this week'); const p = paper(none, { bare: true, missing: [{ source: 'gen1', label: 'Your calendar', message: 'It isn’t answering.' }] }); assert.equal(p.says, '12 to 18 October'); assert.equal(of(p, 'list')[0]!.rows[0]!.title, 'Your calendar: it isn’t answering.'); assert.ok(of(p, 'days')[0]!.items.every((x) => !x.glyph)); assert.equal(p.look, 'plain');
});
test('in glass: how warm each day is beside the others, and the + is a menu; an older app has neither', () => {
  const days = Array.from({ length: 7 }, (_, i) => day(i)); days[5]!.weather!.day!.high = 21.6; days[6]!.weather!.day!.low = 9.6; const p = paper(days, { glassy: true }), d = of(p, 'days')[0]!.items; assert.deepEqual(d.map((x) => [x.from, x.to]), [[undefined, undefined], [undefined, undefined], [undefined, undefined], [0, .58], [0, .58], [0, 1], [.45, .58]]);
  assert.equal(p.acts![0]!.acts!.length, 7); const old = paper(days); assert.ok(of(old, 'days')[0]!.items.every((x) => x.from === undefined)); assert.equal(old.acts![0]!.acts, undefined); assert.ok(of(paper(days, { glassy: true, bare: true }), 'days')[0]!.items.every((x) => x.from === undefined && !x.high));
});
test('any other week is said by name, and leads back to this one', () => {
  const p = weekPaper({ from: addDays(FROM, 7), days: Array.from({ length: 7 }, (_, i) => ({ ...day(i + 7), weather: null })), now: Date.parse(at(TODAY, '12:00')), today: TODAY, zone: ZONE, missing: [], notes: [], glassy: true }); assert.deepEqual([p.title, p.says], ['Next week', '19 to 25 October. Nothing planned.']); assert.equal(of(p, 'days')[0]!.on, '2026-10-19'); assert.deepEqual(of(p, 'acts')[0]!.acts.map((x) => x.href), ['/week', '/week/2026-10-26', '/month']);
});
