// A month as the app has it (../src/native/month-paper.ts), and the made-up one the app's own tests draw: `node --test` with WRITE=1 writes it. Everything in it is made up.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { readFileSync, writeFileSync } from 'node:fs';
import type { View } from '../src/parts/days.ts'; import type { Moment } from '../src/parts/kinds.ts'; import { addDays, instantOn } from '../src/parts/words.ts';
import { marksOf, monthPaper, spanOf, type Asked } from '../src/native/month-paper.ts'; import type { Paper, Part } from '../src/native/paper.ts'; import { isPaper } from './native-good.ts';
const ZONE = 'Europe/London', TODAY = '2026-10-15', m = (id: string, date: string, o: Partial<Moment> = {}) => ({ id, item: id, type: 'event', slot: 'timed', at: instantOn(ZONE, date, '10:00'), title: id, source: 'inflite', space: 'me', actions: [], past: false, ...o }) as Moment;
const KIND: Partial<Moment>[] = [{ type: 'event' }, { type: 'activity' }, { type: 'task', slot: 'to-do' }, { type: 'person', slot: 'all-day' }];
const days = (month: string): View[] => { const { from, to } = spanOf(month), out: View[] = []; for (let d = from, i = 0; d < to; d = addDays(d, 1), i++) out.push({ date: d, zone: ZONE, weather: null, moments: KIND.filter((_, n) => (i * 7 + n * 3) % (4 + n) === 0).map((o, n) => m(`${d}:${n}`, d, o)) }); return out; };
const paper = (o: Partial<Asked> = {}) => monthPaper({ month: '2026-10-01', days: days('2026-10-01'), now: Date.parse(instantOn(ZONE, TODAY, '12:00')), today: TODAY, zone: ZONE, missing: [], notes: [], ...o }), of = <K extends Part['k']>(p: { parts: Part[] }, k: K) => p.parts.filter((x) => x.k === k) as Extract<Part, { k: K }>[];

test('every day of its weeks, each week going to all seven, and today marked', () => {
  const p = paper(), its = of(p, 'month')[0]!; assert.deepEqual([p.title, p.look, p.up], ['October', 'plain', undefined]); assert.equal(its.weeks.length, 5); assert.deepEqual(its.weeks.map((w) => w.href), ['/week/2026-09-28', '/week/2026-10-05', '/week', '/week/2026-10-19', '/week/2026-10-26']); assert.equal(its.weeks[0]!.label, '28 September to 4 October');
  const all = its.weeks.flatMap((w) => w.days); assert.deepEqual(all.filter((d) => d.out).map((d) => d.n), [28, 29, 30, 1]); assert.deepEqual(all.filter((d) => d.on).map((d) => [d.day, d.href]), [[TODAY, '/']]); assert.equal(all[4]!.href, '/day/2026-10-02'); assert.match(all[17]!.says, /^Thursday 15 October, today/);
});
test('a mark for each sort of thing, three at most, always in the one order', () => {
  assert.deepEqual(marksOf({ moments: [m('a', TODAY, { type: 'task' }), m('b', TODAY), m('c', TODAY), m('d', TODAY, { type: 'activity' }), m('e', TODAY, { type: 'trip' })] }), ['trip', 'event', 'train']); assert.deepEqual(marksOf({ moments: [m('a', TODAY, { type: 'money' })] }), ['other']); assert.deepEqual(marksOf(undefined), []);
});
test('the month after is under it once it’s come, and either side is a press away', () => {
  const p = paper({ next: days('2026-11-01') }), ids = p.parts.map((x) => x.id); assert.deepEqual(ids, ['month', 'then', 'month:then', 'turn']); assert.deepEqual(of(p, 'head').map((x) => [x.text, x.href]), [['November', '/month/2026-11']]); assert.deepEqual(of(p, 'acts')[0]!.acts.map((x) => [x.label, x.href]), [['September', '/month/2026-09'], ['November', '/month/2026-11']]);
  assert.equal(paper({ days: [] }).says, 'Nothing on this month'); assert.equal(paper({ days: [], missing: [{ source: 'gen1', label: 'Your calendar', message: 'It isn’t answering.' }] }).says, undefined); assert.equal(paper({ month: '2027-01-01', days: [] }).title, 'January 2027');
  const file = new URL('../../ios/Fixtures/papers/paper-month.json', import.meta.url), full: Paper = { at: '/month', ...p }, text = `${JSON.stringify(full, null, 1)}\n`; isPaper({ ...full, parts: full.parts.filter((x) => x.k !== 'head') }); if (process.env.WRITE) writeFileSync(file, text); assert.equal(readFileSync(file, 'utf8'), text);
});
