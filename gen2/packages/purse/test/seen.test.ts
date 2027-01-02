// What's counted, how far it's been seen, and each payment once.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { monthsIn } from '../src/index.ts'; import { add, balance, paid, pays, steady, sum } from './life.ts';

const life = (to: string) => [...pays('2026-08-28', '2026-12-01'), ...steady('2026-09-01', to, 1000)];
test('the day it’s been seen to is the earliest of the accounts that are in use, or the day a balance was true', () => {
  const all = life('2026-12-18'); assert.equal(sum('2026-12-22', all).seen, '2026-12-18'); assert.equal(sum('2026-12-22', [...all, balance('2026-12-21', 90000)]).seen, '2026-12-21'); assert.equal(sum('2026-12-22', [...all, balance('2026-12-29', 90000)]).seen, '2026-12-22');
  // another account, not read for as long; and one that's hardly used doesn't count
  const card = steady('2026-10-01', '2026-12-10', 500, { in: 'Card', every: 7 }); assert.equal(sum('2026-12-22', [...all, ...card]).seen, '2026-12-10'); assert.equal(sum('2026-12-22', [...all, ...card.slice(0, 4)]).seen, '2026-12-18');
  // everything by hand
  assert.deepEqual([sum('2026-12-22', [paid('2026-12-01', 'Market', -500, { hand: true })]).seen, sum('2026-12-22', []).seen], ['2026-12-22', '2026-12-22']);
});
test('three days behind is still today; at four it’s as it was then, with nothing said of a day', () => {
  const all = life('2026-12-18'); const three = sum('2026-12-21', all), four = sum('2026-12-22', [...all, paid('2026-12-20', 'Northside Cycles', -19000, { hand: true })]); assert.deepEqual([three.behind, three.rate?.days, three.days.at(-1)!.on], [3, 10, '2026-12-21']);
  assert.deepEqual([four.behind, four.rate, four.days.at(-1)!.on, four.left, four.seen], [4, null, '2026-12-18', three.left, '2026-12-18']);
});
test('written down and then read from a statement is one payment, and what was said of it is kept', () => {
  const by = paid('2026-12-04', 'Northside Cycles', -19000, { hand: true, data: { sort: { as: 'Bikes', at: '2026-12-04T12:00:00Z' } } }), read = paid('2026-12-06', 'NORTHSIDE CYCLES 4417', -19000), all = life('2026-12-21'), p = sum('2026-12-22', [...all, by, read]), had = sum('2026-12-22', all);
  assert.equal(p.out - had.out, 19000); const pay = p.sorts!.find((s) => s.id === 'bikes')!.pays; assert.deepEqual(pay.map((x) => [x.id, x.twice, x.by]), [[read.id, by.id, 'you']]);
  // two the same on the statement and one by hand: each is used once. Four days off, or another shop, and they're two
  assert.equal(sum('2026-12-22', [...all, by, read, paid('2026-12-06', 'Northside Cycles', -19000)]).out - had.out, 38000); assert.equal(sum('2026-12-22', [...all, { ...by, allDay: '2026-12-02' }, read]).out - had.out, 38000); assert.equal(sum('2026-12-22', [...all, { ...by, title: 'Keswick Boots', data: { ...by.data, payee: 'Keswick Boots' } }, read]).out - had.out, 38000);
});
test('sixteen small payments in euros don’t turn the page to euros', () => {
  const all = [...life('2026-12-21'), ...Array.from({ length: 16 }, (_, i) => paid(add('2026-12-02', i), 'Gelateria', -300, { data: { currency: 'EUR' } }))], p = sum('2026-12-22', all); assert.deepEqual([p.currency, p.in], ['GBP', 148000]);
  // and the pay's own, when most of what's spent is in another
  const more = Array.from({ length: 90 }, (_, i) => paid(add('2026-09-20', i), 'Gelateria', -300, { data: { currency: 'EUR' } })); assert.equal(sum('2026-12-22', [...life('2026-12-21'), ...more], {}).currency, 'EUR', 'found only among what most is in'); const said = [...life('2026-12-21'), ...more].map((x) => x.allDay === '2026-11-30' && x.data.amount > 0 ? { ...x, data: { ...x.data, payday: { is: 'month' as const, at: '2026-12-01T09:00:00Z' } } } : x); assert.equal(sum('2026-12-22', said).currency, 'GBP');
});
test('the same money from one of their accounts to another only moved, and a card paid off isn’t spending', () => {
  const sorts = (p: ReturnType<typeof sum>) => p.sorts!.reduce((n, s) => n + s.out, 0), all = [...life('2026-12-21'), ...steady('2026-10-02', '2026-12-20', 2000, { in: 'Card', cat: 'Shopping' })], had = sum('2026-12-22', all), off = [paid('2026-12-10', 'Alder Card', -40000), paid('2026-12-11', 'Payment received', 40000, { in: 'Card' })], p = sum('2026-12-22', [...all, ...off]);
  assert.deepEqual([p.moved, p.left - had.left, p.in - had.in], [40000, 0, 40000]); assert.equal(sorts(p), sorts(had)); assert.ok(!p.loose.some((x) => x.amount === -40000)); assert.equal(p.out - p.moved, had.out);
  // said to be spent, it is; and four days apart, nobody can say
  const spent = sum('2026-12-22', [...all, { ...off[0]!, data: { ...off[0]!.data, sort: { as: 'Shopping', at: '2026-12-12T00:00:00Z' } } }, off[1]!]); assert.equal(spent.moved, 0); assert.equal(sum('2026-12-22', [...all, off[0]!, { ...off[1]!, allDay: '2026-12-14' }]).moved, 0);
});
test('what’s checked against the servers is every payment, with nothing left out or joined', () => {
  const m = monthsIn([paid('2026-12-04', 'Northside Cycles', -19000, { hand: true }), paid('2026-12-04', 'Northside Cycles', -19000), paid('2026-12-05', 'Alder Dental', 148000), paid('2026-12-05', 'Gelateria', -300, { data: { currency: 'EUR' } }), balance('2026-12-05', 5)]); assert.deepEqual([...m], [['2026-12 GBP', { in: 148000, out: 38000 }], ['2026-12 EUR', { in: 0, out: 300 }]]);
});
