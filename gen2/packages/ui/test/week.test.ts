// The week and the month as they're heard, drawn with no browser: a table with every day named, a link for each thing, and nothing said twice.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { GridDay, MonthCell, Slot, WeekProps } from '../src/index.ts'; import { every, h, heard, onPhone, text, ui } from './draw.ts'; import { opensAt } from '../src/more/week-at.ts';

const days: GridDay[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((name, i) => ({ date: `2026-12-${21 + i}`, name, number: 21 + i, said: `${name} the ${21 + i}`, href: `/day/2026-12-${21 + i}`, ...(i === 1 ? { today: true, more: 2 } : i === 3 ? { bare: '1 to-do' } : {}) }));
const slot = (title: string, x: Partial<Slot> = {}): Slot => ({ id: title, title, href: `/item/${title}`, time: '09:00', day: 1, from: 12, to: 20, at: 0, of: 1, said: `Tuesday, 09:00 to 11:00, ${title}`, ...x });
const week: WeekProps = { label: 'This week', days, hours: [6, 22], allDay: [{ id: 'a', title: 'Away', href: '/item/away', from: 0, to: 3, row: 0, said: '21 to 23, Away' }, { id: 'b', title: 'Not drawn', href: '/item/b', from: 1, to: 2, said: 'Not drawn' }], slots: [slot('One', { of: 3, more: [4, 0] }), slot('Two', { at: 1, of: 3 }), slot('Three', { at: 2, of: 3, more: [0, 2] }), slot('Four', { at: 3, of: 3 }), slot('Five', { at: 4, of: 3 })], now: { day: 1, row: 14 } };

test('with room, a week is a table: seven days, what’s all day across as many as it’s on, and the hours', () => {
  const html = text(h(ui.WeekGrid, week)); assert.equal(every(html, /role="columnheader"/).length, 7); assert.deepEqual(every(html, /aria-colspan="([2-7])"/), ['3']); assert.ok(html.includes('aria-label="21 to 23, Away"')); assert.ok(!html.includes('Not drawn')); assert.ok(html.includes('aria-label="Tue the 22, 2 more all day"')); assert.equal(every(html, /="false"/).length, 0, 'nothing’s marked as not being something');
  assert.ok(['One', 'Two', 'Three'].every((x) => html.includes(`/item/${x}"`))); assert.ok(!html.includes('/item/Four"')); assert.ok(html.includes('aria-label="Tue the 22, and 4 more"') && html.includes('aria-label="Tue the 22, and 2 more"')); assert.equal(every(html, /aria-current="date"/).length, 1);
  const box = html.slice(html.indexOf('<tbody'), html.indexOf('<tbody') + 200); assert.match(box, /tabindex="0"/i, 'a keyboard can scroll it');
});
test('one too short for its name and how many more is how many, itself among them', () => {
  const html = text(h(ui.WeekGrid, { ...week, slots: [slot('One', { of: 3, more: [3, 0] }), slot('Two', { at: 1, of: 3 }), slot('Three', { at: 2, of: 3, from: 12, to: 14, more: [0, 1] })] })); assert.ok(html.includes('aria-label="Tue the 22, and 2 more"')); assert.match(html, /data-only/);
});
test('on a phone it’s a block a day: four lines at most, and how many more', () => {
  const html = onPhone(() => text(h(ui.WeekGrid, week))), all = every(html, /<li data-today.*?<\/ul><\/li>/); assert.equal(all.length, 1); assert.match(heard(all[0]!), /Tue the 22 All day Away All day Not drawn 09:00 One 09:00 Two and 3 more$/); assert.ok(!html.includes('<table')); assert.ok(!html.includes('/item/'), 'the whole of it opens the day'); assert.ok(html.includes('1 to-do')); assert.equal(every(html, /Nothing planned/).length, 3);
  const wait = onPhone(() => text(h(ui.WeekGrid, { ...week, allDay: [], slots: [], waiting: 'Opening this week' }))); assert.ok(!wait.includes('Nothing planned')); assert.match(wait, /role="status" aria-label="Opening this week"/);
});
test('a month has its days, and on a phone is one to pick from', () => {
  const cell: MonthCell = { date: '2026-12-22', number: 22, said: 'Tuesday 22 December, 4 things', href: '/day/2026-12-22', pick: '/month/2026-12-22', today: true, things: [{ id: 'a', title: 'Away', href: '/item/a' }, { id: 'b', title: 'Lunch', href: '/item/b', time: '13:00' }, { id: 'c', title: 'Film', href: '/item/c', time: '20:00' }, { id: 'd', title: 'Late', href: '/item/d', time: '22:00' }] }, p = { label: 'December', heads: ['Tuesday'], weeks: [[cell]] };
  const html = text(h(ui.MonthGrid, p)); assert.match(html, /href="\/day\/2026-12-22" aria-label="Tuesday 22 December, 4 things"/); assert.match(heard(html), /Tue 22 Away 13:00 Lunch and 2 more/); assert.match(onPhone(() => text(h(ui.MonthGrid, p))), /href="\/month\/2026-12-22" aria-label="Tuesday 22 December, 4 things"/);
});
test('where the hours open cuts neither what’s nearly over nor an hour’s own label', () => {
  const on = (from: number, to: number, at = 0) => ({ from, to, at }), whole = (top: number) => Math.abs(top - Math.round(top / 4) * 4) >= .69;
  assert.equal(opensAt(7.3, []), 7.3, 'just above the hour, its label’s whole'); assert.equal(opensAt(5.2, []), 5.2);
  // (half an hour’s event that’s half over: it used to open exactly on the hour, through the middle of its label)
  assert.equal(opensAt(13.5, [on(12, 14)]), 11.3); assert.equal(opensAt(13.5, [on(12, 14, 3)]), 13.5, 'what isn’t drawn doesn’t count');
  for (const slots of [[on(12, 14)], [on(8, 12), on(12, 14)], [on(0, 12, 1), on(10, 14)], []]) for (let at = 0; at < 24; at += .1) { const top = opensAt(at, slots); assert.ok(top <= at && (top === 0 || whole(top)), `${at} opens at ${top}`); assert.ok(top === 0 || !slots.some((s) => s.from < top && s.to > top && s.to - top < 2), `${at} cuts something short`); }
  assert.equal(opensAt(-1, []), 0);
});
