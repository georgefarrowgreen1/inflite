// What someone's investments have paid them, and may. The first half is 1.0's own cases (its marketsincome.test.mjs), and those the
// app's copy is tested with too.
import test from 'node:test'; import assert from 'node:assert/strict';
import cases from '../../../tools/test/cases/income.json' with { type: 'json' };
import { coming, csv, growthOf, health, marked, paidTo, project, taxYear, taxYearOf, yearDivs } from '../src/views/income.ts';

const divs = (all: [string, number][]) => all.map(([on, amount]) => ({ on, amount })), days = (all: { on: string }[]) => all.map((d) => d.on), ones = (all: [string, number][]) => marked(divs(all)).map((d) => d.special);
const none = { splits: [] };

test('a one-off is told from the usual: a payout many times the rest, not a final twice its interim', () => {
  assert.deepEqual(ones([['2023-03-01', 5], ['2023-09-01', 25], ['2024-03-01', 5], ['2024-09-01', 25], ['2025-03-01', 5], ['2025-09-01', 26]]), [false, false, false, false, false, false], 'an interim and a final five times it');
  assert.deepEqual(ones([['2024-04-01', 10], ['2024-10-01', 20], ['2025-04-01', 10], ['2025-05-14', 60], ['2025-10-01', 21]]), [false, false, false, true, false]);
  assert.equal(ones([['2024-01-05', 10], ['2024-04-05', 10], ['2024-07-05', 10], ['2024-10-05', 10], ['2024-12-20', 30], ['2025-01-05', 10.5], ['2025-04-05', 10.5]]).filter(Boolean).length, 1, 'a quarterly payer’s extra');
  assert.deepEqual(ones([['2010-01-01', 1], ['2010-07-01', 1], ['2011-01-01', 1], ['2014-06-01', 9], ['2015-01-01', 9]]), [false, false, false, false, false], 'only what it paid within three years says what’s usual'); assert.deepEqual(ones([['2025-01-01', 1], ['2025-02-01', 1], ['2025-03-01', 1], ['2025-04-01', 1], ['2025-05-01', 6], ['2025-06-01', 4]]), [false, false, false, false, false, false], 'half as much again as another isn’t');
  assert.deepEqual(ones([['2025-04-01', 4], ['2025-10-01', 40]]), [false, false], 'two alone are too few to say what’s usual'); assert.deepEqual(marked([]), []);
  assert.deepEqual(days(marked(divs([['2025-10-01', 1], ['2025-04-01', 1]]))), ['2025-04-01', '2025-10-01'], 'however they come, oldest first');
});
const annual = marked(divs([['2022-10-05', 20], ['2023-10-04', 21], ['2024-10-02', 22], ['2025-10-03', 23]])), special = marked(divs([['2024-04-01', 10], ['2024-10-01', 20], ['2025-04-01', 10], ['2025-05-14', 60], ['2025-10-01', 21]]));
test('a year of a payer’s dividends, by how often it pays: not missed when it’s late, nor counted twice when it’s early', () => {
  assert.deepEqual(days(yearDivs(annual, '2026-10-06')), ['2025-10-03'], 'a year and three days on'); assert.deepEqual(yearDivs(annual, '2027-01-10'), [], 'a year and three months on: it’s stopped');
  const q = (all: string[]) => marked(all.map((on) => ({ on, amount: 5 })));
  assert.deepEqual(days(yearDivs(q(['2024-11-20', '2025-02-20', '2025-05-20', '2025-08-20', '2025-11-01', '2026-01-30', '2026-04-30', '2026-07-30', '2026-10-28']), '2026-10-30')), ['2026-01-30', '2026-04-30', '2026-07-30', '2026-10-28'], 'five in a year, and four of them the year’s');
  assert.equal(yearDivs(q(['2024-10-01', '2025-01-02', '2025-04-01', '2025-07-01', '2025-10-27', '2026-01-28', '2026-04-28', '2026-07-28']), '2026-10-30').length, 4, 'the one 368 days ago: the next is due any day');
  const halves = marked(divs([['2023-05-10', 20], ['2023-08-10', 10], ['2024-05-10', 21], ['2024-08-10', 10.5], ['2025-05-10', 22], ['2025-08-10', 11]]));
  assert.deepEqual(days(yearDivs(halves, '2025-12-01')), ['2025-05-10', '2025-08-10']); assert.deepEqual(days(yearDivs(halves, '2026-05-20')), ['2025-05-10', '2025-08-10']); assert.deepEqual(days(yearDivs(halves, '2026-09-01')), ['2025-08-10']);
  assert.equal(yearDivs(marked(Array.from({ length: 150 }, (_, i) => ({ on: new Date(Date.UTC(2024, 0, 1 + 7 * i)).toISOString().slice(0, 10), amount: 1 }))), '2026-11-15').length, 52, 'one that pays every week is a whole year of them, and not twelve');
  assert.deepEqual(days(yearDivs(special, '2025-11-01')), ['2025-04-01', '2025-05-14', '2025-10-01']); assert.deepEqual(days(yearDivs(special, '2026-05-20')), ['2025-04-01', '2025-10-01'], 'a one-off is only its own year’s'); assert.deepEqual(yearDivs([], '2026-10-30'), []);
});
test('what’s coming is a year on from each, and never a one-off. One that’s late is due any day, and isn’t on a day that’s been', () => {
  assert.deepEqual(coming(special, '2025-11-01'), [{ on: '2026-04-01', amount: 10 }, { on: '2026-10-01', amount: 21 }]); assert.deepEqual(coming(annual, '2026-10-06'), [{ on: '2026-10-06', amount: 23 }]);
  assert.deepEqual(days(coming(marked(divs([['2024-02-29', 1]])), '2024-06-01')), ['2025-02-28'], 'a leap day'); assert.deepEqual(coming(annual, '2027-01-10'), []); assert.deepEqual(coming(marked(divs([['2026-12-30', 9]])), '2026-12-23'), [], 'one that’s only been announced hasn’t been paid yet');
});
test('how dependable a payer has been: raised, held, cut, and five years’ growth', () => {
  const now = '2026-10-30', twice = (from: number, f: (y: number) => [number, number]) => marked(divs(Array.from({ length: 2027 - from }, (_, i) => from + i).flatMap((y): [string, number][] => [[`${y}-05-01`, f(y)[0]], [`${y}-11-01`, f(y)[1]]])));
  const r = health(twice(2017, (y) => { const a = 10 * 1.06 ** (y - 2017); return [a / 3, 2 * a / 3]; }), now)!; assert.deepEqual(r, { raised: 7, held: 7, cut: null, growth: 6, years: 8, paid: 8 }, '2017 is only where the history starts');
  const c = health(twice(2016, (y) => y >= 2023 ? [5, 5] : [10, 10]), now)!; assert.deepEqual([c.cut, c.raised, c.held], [2023, 0, 2]);
  const q = (y: number, ms = ['03', '06', '09', '12']): [string, number][] => ms.map((m) => [`${y}-${m}-01`, 10]), slip = marked(divs([...q(2020), ...q(2021), ...q(2022, ['03', '06', '09']), ['2023-01-03', 10], ...q(2023), ...q(2024), ...q(2025)]));
  assert.equal(health(slip, now)!.cut, null, 'three in 2022 and five in 2023 is one that slipped, not a cut and a rise'); assert.equal(health([], now), null); assert.equal(health(marked(divs([['2025-05-01', 3]])), now)!.growth, null);
  const gap = health(marked(divs([['2020-05-01', 3], ['2021-05-01', 3], ['2023-05-01', 3], ['2024-05-01', 3], ['2025-05-01', 3]])), now)!; assert.deepEqual([gap.years, gap.paid, gap.cut], [5, 4, 2022], 'a year it paid nothing is a cut');
  const last = (...all: number[]) => { const h = health(marked(divs(all.map((n, i) => [`${2026 - all.length + i}-05-01`, n]))), now)!; return [h.raised, h.held, h.cut]; };
  assert.deepEqual([last(9, 100, 100.4), last(9, 100, 98), last(9, 100, 96), last(9, 100, 94)], [[0, 1, null], [0, 1, null], [0, 0, null], [0, 0, 2025]], 'a hair more isn’t a rise, nor a little less a cut'); assert.deepEqual(last(9, 9, 5, 5, 5, 5, 5, 5, 5, 5), [0, 7, null], 'a cut is said for six years');
  assert.equal(health(twice(2017, () => [1, 1]), now)!.growth, 0, 'none is nought, and never less than nought');
});
test('growth is each payer’s, by how much of it is theirs, within reason', () => {
  assert.equal(growthOf([{ year: 300, growth: 2 }, { year: 100, growth: 6 }, { year: 900, growth: null }]), 3); assert.equal(growthOf([{ year: 1, growth: 40 }]), 10); assert.equal(growthOf([{ year: 1, growth: -30 }]), -5); assert.equal(growthOf([{ year: 5, growth: null }, { year: 0, growth: 4 }]), null); assert.equal(growthOf([]), null);
});

test('it’s paid on what was held the day before it went ex-dividend: bought that day is too late, and sold that day isn’t', () => {
  const h = { divs: divs([['2026-03-10', .5], ['2026-09-10', .25]]), ...none }, units = (trades: object[], today = '2026-12-23') => paidTo({ trades } as never, h, today)!.map((g) => [g.on, g.units, g.amount]);
  assert.deepEqual(units([{ id: 'a', on: '2026-03-10', units: 100, price: 1 }]), [['2026-09-10', 100, 25]]); assert.deepEqual(units([{ id: 'a', on: '2026-03-09', units: 100, price: 1 }]), [['2026-03-10', 100, 50], ['2026-09-10', 100, 25]]);
  assert.deepEqual(units([{ id: 'a', on: '2026-01-01', units: 100, price: 1 }, { id: 'b', on: '2026-03-10', units: -100, price: 1 }]), [['2026-03-10', 100, 50]], 'all sold on the day itself: it’s still theirs, and the next isn’t');
  assert.deepEqual(units([{ id: 'a', on: '2026-01-01', units: 100, price: 1 }, { id: 'b', on: '2026-06-01', units: 40, price: 1 }], '2026-09-09'), [['2026-03-10', 100, 50]], 'nothing that’s still to come');
});
test('with no buys, it’s from the day someone said; with neither, nobody can say', () => {
  const h = { divs: divs([['2026-03-10', .5], ['2026-09-10', .25]]), ...none }; assert.deepEqual(paidTo({ units: 10, since: '2026-04-01' }, h, '2026-12-23')!.map((g) => g.amount), [2.5]); assert.deepEqual(paidTo({ units: 10, since: '2026-03-10' }, h, '2026-12-23')!.length, 1);
  assert.equal(paidTo({ units: 10 }, h, '2026-12-23'), null); assert.equal(paidTo({ units: 10, trades: [] }, h, '2026-12-23'), null); assert.deepEqual(paidTo({ units: 10, since: '2026-04-01' }, { divs: [], ...none }, '2026-12-23'), []);
});
test('across a split: the source’s old dividends are as today’s shares, and so is what was held once they’ve said it split', () => {
  const h = { divs: divs([['2026-01-10', .1], ['2026-09-10', .1]]), splits: [{ on: '2026-06-03', times: 10 }] };
  for (const more of [[], [{ id: 'split-2026-06-03', on: '2026-06-03', times: 10 }]]) assert.deepEqual(paidTo({ trades: [{ id: 'a', on: '2025-01-01', units: 12, price: 50 }, ...more] }, h, '2026-12-23')!.map((g) => g.units), more.length ? [120, 120] : [12, 12], 'and until they have, how many they typed is how many there were');
});

for (const c of cases.taxYears) test(`tax year: ${c.it}`, () => { const { it, day, ...want } = c; void it; assert.deepEqual(taxYearOf(day), want); assert.deepEqual(taxYear(c.start), want); });
for (const c of cases.ahead) test(`ahead: ${c.it}`, () => { const { it, first, next, last, reach, taken, ...o } = c, p = project(o), near = (a: number, b: number) => assert.ok(Math.abs(a - b) < .01 * Math.max(1, b / 1e4), `${a}, not ${b}`); void it; assert.equal(p.income.length, 21); near(p.income[0]!, first); near(p.income[1]!, next); near(p.income[20]!, last); assert.equal(p.reach, reach); near(p.taken, taken); });
for (const c of cases.csv) test(`spreadsheet: ${c.it}`, () => assert.equal(csv(c.rows), c.text));
