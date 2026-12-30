// How it's going as the app has it (../src/native/progress-paper.ts), and the made-up one the app's own tests draw: `node --test` with WRITE=1 writes it. Nobody in it is real.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { answers } from './fit-answers.ts'; import { fixture, renamed } from './native-fit-made.ts'; import { isPaper } from './native-good.ts';
import { doorsOf, type Got, type Records } from '../src/screens/fitness/says.ts';
import { effortsOf, progressPaper, yearsOf, type Asked, type Figure } from '../src/native/progress-paper.ts'; import type { Part } from '../src/native/paper.ts';
const TODAY = '2026-12-30', from = (n: number) => new Date(Date.parse(TODAY) + n * 864e5).toISOString().slice(0, 10);
/** Somebody's year: three or four times a week, more in the summer, and `k` of it. */
const yearOf = (y: number, k: number): Figure[] => Array.from({ length: 365 }, (_, i) => i).filter((i) => (i * 7 + y) % 13 < 6).map((i) => { const day = new Date(Date.UTC(y, 0, 1 + i)).toISOString().slice(0, 10), up = 1 + .6 * Math.sin((i - 90) / 365 * Math.PI * 2), km = Math.round((14 + i * 5 % 17) * up * k * 10) / 10; return { day, minutes: Math.round(km * 2.4), distance: km * 1000, climb: Math.round(km * 12) }; }).filter((f) => f.day <= TODAY);
const now = yearOf(2026, 1.12), last = yearOf(2025, 1), day = (n: number) => { const load = (n * 5 + 1400) % 7 < 3 ? 0 : 40 + (n * 37 + 9000) % 90; return { ...answers['fitness.progress'].days[0]!, day: from(n), load, fitness: Math.round((46 + n / 9 + 3 * Math.sin(n / 8)) * 10) / 10 }; };
const curve: Got['curve'] = [[5, 812, -8], [30, 520, -8], [60, 402, -19], [300, 312, -3], [1200, 268, -3], [3600, 247, -24]].map(([at, value, d]) => ({ at: at!, value: value!, id: d === -3 ? 'itm_pass' : `itm_was${-d!}`, day: from(d!) }));
const got: Got = renamed({ ...answers['fitness.progress'], days: Array.from({ length: 42 }, (_, i) => day(i - 41)), ahead: Array.from({ length: 28 }, (_, i) => day(i + 1)), curve, before: curve.map((b) => ({ ...b, value: Math.round(b.value * .97), day: from(-70), id: 'itm_before' })) }), records: Records = renamed({ ...answers['fitness.records'], bests: [{ kind: 'power', at: 1200, name: '20 minutes', value: 268, id: 'itm_pass', day: from(-3), before: 259 }] } as Records);
const nights = { of: { nights: Array.from({ length: 21 }, (_, i) => ({ day: from(i - 20), source: 'watch', minutes: 400 + i * 23 % 80, hrv: 50 + i * 7 % 15, rest: 47 + i * 3 % 6 })), usual: { hrv: [49, 63], rest: [47, 52] } } as never, from: from(-41), what: 'hrv' as const };
const paper = (o: Partial<Asked> = {}) => progressPaper({ got, over: '6w', sport: 'ride', curve: got, records, now, last, by: 'distance', days: Array.from({ length: 200 }, (_, i) => day(i - 199)), nights, race: null, doors: doorsOf({ got, records, today: TODAY, sports: ['ride'] } as never), today: TODAY, notes: [], ...o });
type Years = Extract<Part, { k: 'years' }>; type Efforts = Extract<Part, { k: 'efforts' }>; const part = <T,>(p: { parts: Part[] }, id: string) => p.parts.find((x) => x.id === id) as T;
test('this year against last, by the day: the figure’s the difference of the two that are said', () => {
  const p = paper(), y = part<Years>(p, 'years'); isPaper({ at: '/fitness/progress', ...p }); assert.equal(p.title, 'Ahead of last year'); assert.match(y.value, /^\+[\d,]+$/); const it = y.items[y.on]!, [a, b] = it.detail.match(/[\d,]+/g)!.map((s) => Number(s.replaceAll(',', ''))); assert.equal(Number(it.value.replace(/[+,]/g, '')), a! - b!); assert.equal(it.label, 'Today'); assert.ok(y.items.every((x, i) => (x.a === null) === i > y.on)); assert.equal(y.ticks.map((t) => t.label).join(' '), 'Jan Apr Jul Oct');
  const sum = Math.round(now.reduce((n, f) => n + f.distance! / 1000, 0)); assert.equal(a, sum);
});
test('part of a year in, last year’s line goes on, and less than last year says so', () => {
  const y = yearsOf(now.filter((f) => f.day <= '2026-06-15').slice(0, 60), last, 'time', '2026-06-15')!; assert.equal(y.title, 'Behind last year'); assert.match(y.part.value, /^−/); assert.equal(y.part.unit, 'hours'); const end = y.part.items.at(-1)!; assert.equal(end.a, null); assert.ok(end.b! > .9); assert.equal(end.detail, 'by then last year');
  const one = yearsOf(now, null, 'climb', TODAY)!; assert.equal(one.title, '2026 so far'); assert.equal(one.part.detail, undefined); assert.ok(one.part.items.every((x) => x.b === null)); assert.equal(yearsOf([], last, 'distance', TODAY), null);
});
test('the best at each length: a new one’s only new when it beat one before it', () => {
  const e = part<Efforts>(paper(), 'efforts'); assert.deepEqual(e.items.map((x) => x.label), ['5 s', '30 s', '1 m', '5 m', '20 m', '1 h']); assert.equal(e.items[e.on]!.value, '268 W, new'); assert.equal(e.items.filter((x) => x.fresh).length, 1); assert.deepEqual([e.items[0]!.at, e.items[5]!.at, e.items[0]!.part, e.items[5]!.part], [0, 1, 1, 0]); assert.equal(e.items[4]!.href, '/fitness/activities/itm_pass');
  assert.deepEqual(effortsOf({ curve: curve.slice(0, 1), before: [] }, 'ride', undefined, '6w', TODAY), []); assert.equal((effortsOf(got, 'ride', undefined, '3m', TODAY)[0] as Efforts).items.some((x) => x.fresh), false);
});
test('everything the web’s page leads to is here, and with little it’s still a page', () => {
  const p = paper(), doors = part<Extract<Part, { k: 'list' }>>(p, 'doors').rows.map((r) => r.href); for (const d of doorsOf({ got, records, today: TODAY, sports: ['ride'] } as never)) assert.ok(doors.includes(d.href)); for (const id of ['fitness', 'days', 'nights', 'nights:by']) assert.ok(part(p, id), id);
  const bare = paper({ got: { ...got, days: [], ahead: [], weeks: [], curve: [], before: [], says: [] }, curve: { curve: [], before: [] }, now: [], last: [], days: null, nights: null }); isPaper({ at: '/fitness/progress', ...bare }); assert.equal(bare.title, 'Nothing yet in 2026');
  const late = paper({ nights: { ...nights, from: from(1) } }); isPaper({ at: '/fitness/progress', ...late }); assert.equal(part(late, 'nights'), undefined); // (kept from before midnight, with every night of it before the first that’s asked for now)
});
test('the made-up one the app draws', () => { fixture('progress', { at: '/fitness/progress', ...paper() }); });
