// Things drawn in place of sentences: what each says to whoever can't see it, and what it leaves out.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { every, h, heard, text, ui } from './draw.ts';
const { Changing, ComingDays, DateTile, DayFold, Drawn, Hero, Moment, PictureRoom, Plan, RouteLine, TodayList, WeekBars } = ui, none = () => {}, pic = h('em', {}, 'pic');

test('a date, a change and a week each say in words what they show', () => {
  for (const [of, label] of [[h(DateTile, { weekday: 'Mon', date: '28', month: 'Dec', label: 'Monday 28 December' }), 'Monday 28 December'], [h(Changing, { was: '250 W', to: '262 W', label: 'From 250 watts to 262 watts' }), 'From 250 watts to 262 watts'], [h(WeekBars, { to: [60, 0, 0, 0, 0, 0, 0], label: '1 h on Monday' }), '1 h on Monday']] as const) assert.match(text(of), new RegExp(`role="img" aria-label="${label}"`));
});
test('a number with nothing before it has no arrow', () => { assert.match(text(h(Changing, { was: '250 W', to: '262 W', label: '' })), /250 W.*<svg.*262 W/s); assert.doesNotMatch(text(h(Changing, { to: '262 W', label: '' })), /<svg/); });
test('a week is drawn against its longest day, and against what it was when that’s known', () => {
  const both = text(h(WeekBars, { was: [120, 0, 0, 0, 0, 0, 0], to: [60, 240, 0, 0, 0, 0, 0], label: '' })); assert.deepEqual(every(both, /<b style="height:\s*(\d+%)/).slice(0, 3), ['25%', '100%', '0%']); assert.equal(every(both, /<u style="height:\s*(\d+%)/)[0], '50%');
  const none = text(h(WeekBars, { to: [0, 0, 0, 0, 0, 0, 0], label: '' })); assert.doesNotMatch(none, /<u|NaN/); assert.equal(every(none, /<b style/).length, 7);
});
test('a drawn thing has only what it’s given, and its sentence is folded away', () => {
  const all = text(h(Drawn, { title: 'Mill to ford', detail: 'A new route', picture: pic, figures: [{ value: '22', unit: 'km', name: 'Distance' }], words: 'Add the route.' })); assert.equal(heard(all), 'Mill to ford A new route pic Distance 22 km Details Add the route.'); assert.match(all, /<details class="i-opens"><summary>/);
  assert.equal(text(h(Drawn, { title: 'Mill to ford', figures: [] })), '<div class="i-drawn"><div class="i-drawn-h"><div><b>Mill to ford</b></div></div></div>');
});

const plan = (lines: { drawn?: unknown; on?: boolean }[], also?: { drawn?: unknown; on?: boolean }[]) => { const of = (all: typeof lines, at: string) => all.map((l, i) => ({ id: at + i, when: 'Mon', text: `Thing ${at}${i}`, on: true, ...l })); return text(h(Plan, { lines: of(lines, 'a'), also: also && { label: 'Also', lines: of(also, 'b') }, onApprove: none, onChange: none, onToggle: none } as never)); };
test('a plan’s line is drawn in place of its words, which its tick still says', () => {
  const p = plan([{ drawn: pic }, {}]), [first, second] = every(p, /<li.*?<\/li>/); assert.match(first!, /data-drawn/); assert.match(first!, /aria-label="Include: Mon Thing a0"/); assert.equal(heard(first!), 'pic'); assert.doesNotMatch(second!, /data-drawn/); assert.equal(heard(second!), 'Mon Thing a1');
  assert.match(plan([{ drawn: pic, on: false }, {}]), /<li class="i-plan-line" data-off="true" data-drawn="true">/); assert.match(plan([{}], [{ drawn: pic }]), /aria-label="Also".*data-drawn/s); assert.doesNotMatch(plan([{ drawn: pic }]), /type="checkbox"/, 'one by itself has no tick');
});
test('a plan whose lines say it all can go without a title, and has one otherwise', () => {
  const of = (more: object) => text(h(Plan, { lines: [{ id: 'a', text: 'Thing', on: true, drawn: pic }], onApprove: none, onChange: none, ...more } as never)); assert.match(of({ title: null }), /^<div class="i-card i-plan"><ol>/); assert.match(of({}), /<b class="i-plan-name">Here’s a plan<\/b>/); assert.match(of({ title: 'Garden' }), /<b class="i-plan-name">Garden<\/b>/);
});
test('what’s on a day is drawn in its line, and not once it’s past', () => {
  const moment = (x: object) => text(h(Moment, { time: '09:30', title: 'Ride', detail: '1 h', picture: pic, href: '/item/1', ...x })); assert.match(moment({}), /<p>1 h<\/p><div class="i-moment-pic">/); assert.doesNotMatch(moment({ past: true }), /pic/); assert.doesNotMatch(moment({ picture: undefined }), /pic/);
  const row = (x: object) => text(h(TodayList, { title: 'Next', items: [{ id: 'a', title: 'Ride', picture: pic, actions: 'Move', ...x }] })); assert.match(row({}), /i-today-pic.*i-acts/s); assert.doesNotMatch(row({ past: true }), /i-today-pic/);
  const fold = (open: boolean) => text(h(DayFold, { title: 'Monday', label: 'Ride', open, onToggle: none, picture: pic })); assert.match(fold(false), /i-day-fold-pic/); assert.doesNotMatch(fold(true), /i-day-fold-pic/, 'open, it’s in the line itself');
  assert.match(text(h(ComingDays, { title: 'Coming up', items: [{ day: 'a', short: 'Sat', n: 26, name: 'Tomorrow', detail: 'Ride', href: '#', picture: pic, high: '12°' }] })), /i-today-mark.*i-today-sky/s); assert.match(text(h(Hero, { alt: '', title: 'Ride', detail: 'Soon', picture: pic, children: 'Start' })), /Soon.*i-today-plate.*Start/s);
});
test('room kept for a picture is nothing to hear, and a route’s mark says what it is only when it’s told', () => {
  assert.match(text(h(PictureRoom, { small: true })), /^<span class="i-drawn-room" data-small="true" aria-hidden="true"><\/span>$/);
  const mark = (label?: string) => text(h(RouteLine, { d: 'M0 0', w: 1, h: 1, from: [0, 0], size: 'mark', label })); assert.match(mark('A loop'), /role="img" aria-label="A loop"/); assert.doesNotMatch(mark('A loop'), /aria-hidden/); assert.match(mark(), /<span class="i-fitness-mark" aria-hidden="true">/);
});
