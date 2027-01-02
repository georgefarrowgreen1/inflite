// What's still to go, and what that leaves a day: never more than there is, and nothing where it can't be known.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { tried } from '../src/index.ts'; import { add, balance, bill, monthly, paid, pays, steady, sum, yearly, ME } from './life.ts'; import type { Cash } from '../src/types.ts';

/** £1,480 on 30 November, and food to yesterday. On 22 December: out 8000, so 140000 is left, and nine days to go. */
const base = (o: { until?: string; each?: number } = {}) => [...pays('2026-08-28', '2026-12-01'), ...steady('2026-09-01', o.until ?? '2026-12-21', o.each ?? 1000), ...(o.until ? [] : [paid('2026-12-21', 'Bakery', -1)])], at = '2026-12-22', /* as core moves one on: with which day of the month it's for put down */ day = (x: Cash, due: string) => ({ ...x, data: { ...x.data, due, repeat: { ...x.data.repeat!, day: Number(x.data.due!.slice(8)) } } }) as Cash;
const due = (all: Cash[], today = at) => sum(today, all).due.map((d) => [d.title, d.on, d.amount, d.is]);
test('ticking a bill paid never leaves more to spend: £46 a day before it’s ticked, and £46 after', () => {
  const all = [...pays('2026-08-28', '2026-12-01'), ...steady('2026-09-01', '2026-12-21', 1000), paid('2026-12-21', 'Keswick Boots', -8800)], rent = bill('Hollin Lettings', '2026-12-24', -90000, { data: monthly }), a = sum(at, [...all, rent]); assert.deepEqual([a.left, a.rate!.day], [131200, 4578]);
  // core's own way of marking one paid: it's moved on to the next, and there's no payment
  const b = sum(at, [...all, { ...day(rent, '2027-01-24'), updated: '2026-12-22T10:00:00Z' }]); assert.deepEqual([b.rate!.day, b.due[0]!.is, b.due[0]!.on], [4578, 'ticked', '2026-12-24']);
  // once a statement has it, it has gone; and it isn't counted twice
  const c = sum(at, [...all, { ...day(rent, '2027-01-24'), updated: '2026-12-22T10:00:00Z' }, paid('2026-12-21', 'Hollin Lettings', -90000)]); assert.deepEqual([c.left, c.rate!.free, c.due], [41200, 41200, []]);
  // one that doesn't come round again
  const once = bill('Hollin Plumbing', '2026-12-24', -90000), d = sum(at, [...all, once]), e = sum(at, [...all, { ...once, updated: '2026-12-22T10:00:00Z', data: { ...once.data, paid: '2026-12-22T10:00:00Z' } }]); assert.deepEqual([d.rate!.day, e.rate!.day, e.due[0]!.is], [4578, 4578, 'ticked']);
  // and one left from before they were paid, ticked now
  const late = bill('Hollin Plumbing', '2026-11-27', -20000), f = sum(at, [...all, late]), g = sum(at, [...all, { ...late, updated: '2026-12-22T10:00:00Z', data: { ...late.data, paid: '2026-12-22T10:00:00Z' } }]); assert.deepEqual([f.due[0]!.is, g.due[0]!.is, f.rate!.day === g.rate!.day], ['late', 'ticked', true]);
});
test('one that isn’t due till after payday, and was paid today, has still to leave', () => {
  const b = bill('Hollin Plumbing', '2027-01-20', -20000), at2 = '2026-12-22T10:00:00Z', had = sum(at, [...base(), b]), p = sum(at, [...base(), { ...b, updated: at2, data: { ...b.data, paid: at2 } }]); assert.deepEqual([had.due, p.due.map((d) => [d.on, d.amount, d.is]), had.rate!.free - p.rate!.free], [[], [['2026-12-22', 20000, 'ticked']], 20000]); assert.deepEqual(sum(at, [...base(), { ...b, updated: at2, data: { ...b.data, paid: at2 } }, paid('2026-12-20', 'Hollin Plumbing', -20000)]).due, []);
  // and one that was written down late is still to pay, and so is it once it's been ticked
  const late = bill('Hollin Plumbing', '2026-12-04', -20000, { created: '2026-12-21T09:00:00Z', updated: '2026-12-21T09:00:00Z', data: yearly }), a = sum(at, [...base(), late]), c = sum(at, [...base(), { ...late, updated: at2, data: { ...late.data, due: '2027-12-04', repeat: { ...yearly.repeat, day: 4 } } }]); assert.deepEqual([a.due[0]!.is, c.due[0]!.is, a.rate!.day === c.rate!.day], ['late', 'ticked', true]);
});
test('a subscription that should have gone since it was last seen is taken off, until five days have been seen past it', () => {
  const sub = (d: string) => bill('Harbour Films', d, -1200, { data: { ...monthly, kind: 'subscription' } }); const all = base({ until: '2026-12-18' }); assert.deepEqual(due([...all, sub('2026-12-19')], '2026-12-21'), [['Harbour Films', '2026-12-19', 1200, 'taken']]); assert.deepEqual(due([...all, sub('2026-12-15')], '2026-12-21'), [['Harbour Films', '2026-12-15', 1200, 'taken']]); assert.deepEqual(due([...base(), sub('2026-12-15')]), []);
  assert.deepEqual(due([...base(), paid('2026-12-16', 'Harbour Films', -1200), sub('2026-12-15')]), []); assert.deepEqual(due([...base(), sub('2026-12-28')]), [['Harbour Films', '2026-12-28', 1200, 'due']]);
});
test('a bill that’s gone up is at what it was last paid at, and one that was paid isn’t late', () => {
  const phone = bill('Phone', '2026-12-28', -1500, { data: monthly }), was = ['2026-09-28', '2026-10-28'].map((d) => paid(d, 'Phone', -1500)), up = paid('2026-11-28', 'Phone', -1800); assert.deepEqual(due([...base(), phone, ...was, up]), [['Phone', '2026-12-28', 1800, 'due']]); assert.deepEqual(Object.values(sum(at, [...base(), phone, ...was, up]).up), [{ by: 300, since: '2026-10-28', now: 1800 }]);
  assert.deepEqual(due([...base(), { ...phone, data: { ...phone.data, due: '2026-12-10' } }, ...was, paid('2026-12-10', 'Phone', -1800)]), []); assert.deepEqual(due([...base(), { ...phone, data: { ...phone.data, due: '2026-12-10' } }]), [['Phone', '2026-12-10', 1500, 'late']]);
  // different every time says nothing, nor does a few pence, or one that's long gone
  const ups = (l: [string, number][]) => Object.values(sum(at, [...base(), phone, ...l.map(([d, n]) => paid(d, 'Phone', -n))]).up); assert.deepEqual([ups([['2026-09-28', 1450], ['2026-10-28', 1600], ['2026-11-28', 1800]]), ups([['2026-09-28', 1500], ['2026-10-28', 1500], ['2026-11-28', 1549]]), ups([['2026-06-28', 1500], ['2026-07-28', 1500], ['2026-08-28', 1800]])], [[], [], []]); assert.equal(ups([['2026-09-28', 1500], ['2026-10-28', 1500], ['2026-11-28', 1550]]).length, 1);
});
test('a shared bill is their own share of it, unless they’ve paid all of it twice running', () => {
  const rent = bill('Hollin Lettings', '2026-12-28', -90000, { space: 'spc_home', data: { ...monthly, split: [ME, 'acc_ben', 'acc_jo'] } }); assert.deepEqual(due([...base(), rent]), [['Hollin Lettings', '2026-12-28', 30000, 'due']]);
  const mine = ['2026-10-28', '2026-11-28'].map((d) => paid(d, 'Hollin Lettings', -90000)); assert.deepEqual(due([...base(), rent, ...mine])[0]![2], 90000); assert.deepEqual(due([...base(), rent, mine[1]!, paid('2026-10-28', 'Hollin Lettings', -30000)])[0]![2], 30000); assert.deepEqual(due([...base(), { ...rent, data: { ...rent.data, split: ['acc_ben', 'acc_jo'] } }]), []);
});
test('rent that’s found and isn’t written down is taken off too', () => {
  const rent = ['2026-10-05', '2026-11-05', '2026-12-05'].map((d) => paid(d, 'Hollin Lettings', -90000)), next = ['2026-09-27', '2026-10-27', '2026-11-27'].map((d) => paid(d, 'Hollin Hall', -40000)), p = sum(at, [...base(), ...rent, ...next]); assert.deepEqual(p.due.map((d) => [d.title, d.on, d.amount, d.is]), [['Hollin Hall', '2026-12-27', 40000, 'regular']]); assert.equal(p.rate!.free, 140000 - 1 - 90000 - 40000);
  // and it isn't day to day, whoever's sorted it: £30 every three days is £10
  const usual = sum('2026-12-22', [...base({ each: 3000 }), ...['2026-09-05', '2026-10-05', '2026-11-05', '2026-12-05'].map((d) => paid(d, 'Hollin Lettings', -90000))]); assert.ok(usual.usual! > 900 && usual.usual! < 1100, `${usual.usual}`);
  // written down, it's that and not both
  assert.deepEqual(due([...base(), ...next, bill('Hollin Hall', '2026-12-27', -40000, { data: monthly })]), [['Hollin Hall', '2026-12-27', 40000, 'due']]);
});
test('never more than there is: a balance under what’s left, one that’s overdrawn, and one that isn’t known', () => {
  const less = sum(at, [...base(), balance('2026-12-21', 27000)]); assert.deepEqual([less.have, less.rate!.free, less.rate!.day], [{ amount: 27000 }, 27000, 3000]); const more = sum(at, [...base(), balance('2026-12-21', 900000)]); assert.equal(more.rate!.free, more.left);
  const card = steady('2026-09-01', '2026-12-21', 700, { in: 'Second' }), under = sum(at, [...base(), ...card, balance('2026-12-21', 90000), balance('2026-12-21', -38800, 'Second')]); assert.deepEqual([under.have, under.rate, tried(under, 1000)], [{ amount: 51200, under: { account: 'Second', amount: 38800 } }, null, null]);
  assert.equal(sum(at, base()).have, null); assert.ok(sum(at, base()).rate); assert.equal(sum(at, [...base(), balance('2026-12-20', 27000)]).have, null, 'older than a payment'); assert.equal(sum(at, [...base(), ...card, balance('2026-12-21', 90000)]).have, null, 'one of two');
  // a card's is owed and not had, and what's been written down since comes off
  assert.deepEqual(sum(at, [...base(), ...steady('2026-09-01', '2026-12-21', 700, { in: 'Alder credit card' }), balance('2026-12-21', 90000), balance('2026-12-21', -38800, 'Alder credit card')]).have, { amount: 90000 }); assert.deepEqual(sum(at, [...base(), balance('2026-12-21', 90000), paid('2026-12-22', 'Keswick Boots', -5000, { hand: true }), paid('2026-12-21', 'Whitby Chips', -700, { hand: true })]).have, { amount: 85000 });
});
test('three days or fewer to go says what’s there, with no verdict; on the last of them it’s one day', () => {
  for (const [today, days, sure] of [['2026-12-27', 4, true], ['2026-12-28', 3, false], ['2026-12-29', 2, false], ['2026-12-30', 1, false]] as const) { const p = sum(today, [...base(), ...steady('2026-12-22', add(today, -1), 1)]); assert.deepEqual([p.rate!.days, p.rate!.sure], [days, sure], today); assert.equal(tried(p, 100)!.is === 'plain', !sure); }
});
test('bills that come to more than there is: no day’s figure', () => { const p = sum(at, [...base(), bill('Hollin Roofing', '2026-12-28', -150000)]); assert.deepEqual([p.rate, p.due[0]!.amount], [null, 150000]); });
test('€400 that’s due, and money that usually comes in: said, and never added in', () => {
  const p = sum(at, [...base(), bill('Gîte', '2026-12-28', -40000, { data: { currency: 'EUR' } })]); assert.deepEqual([p.also, p.rate!.sure, p.rate!.free, p.due], [[{ title: 'Gîte', on: '2026-12-28', amount: 40000, currency: 'EUR', is: 'currency' }], false, p.left, []]);
  const lodger = ['2026-09-28', '2026-10-28', '2026-11-28'].map((d) => paid(d, 'Jo Reyes', 30000)), q = sum(at, [...base(), ...lodger]); assert.deepEqual([q.also, q.rate!.free, q.rate!.sure], [[{ title: 'Jo Reyes', on: '2026-12-28', amount: 30000, currency: 'GBP', is: 'income' }], q.left, true]); assert.equal(tried(q, q.rate!.free + 1000)!.is, 'plain'); assert.equal(tried(q, 500)!.is, 'easy');
  const written = sum(at, [...base(), bill('Jo Reyes', '2026-12-28', 30000, { data: monthly })]); assert.deepEqual(written.also.map((a) => [a.title, a.is, a.amount]), [['Jo Reyes', 'income', 30000]]);
});
test('usual needs three whole months of pay, and is the middle one of six', () => {
  const from = (d: string) => sum(at, [...pays(d, '2026-12-01').map((x, i, all) => i === all.length - 1 ? { ...x, data: { ...x.data, payday: { is: 'month' as const, at: '2026-12-01T00:00:00Z' } } } : x), ...steady(d, '2026-12-21', 1000, { every: 1 })]); assert.equal(from('2026-09-30').usual, null); assert.deepEqual([from('2026-09-30').rate!.sure, tried(from('2026-09-30'), 1000)!.is], [false, 'plain']); assert.equal(from('2026-08-28').usual, 1000);
  // seven of them, the oldest (£90 a day) left out of it: 10, 10, 10, 20, 30, 40
  const spans: [string, string, number][] = [['2026-04-30', '2026-05-28', 9000], ['2026-05-29', '2026-06-29', 1000], ['2026-06-30', '2026-07-30', 4000], ['2026-07-31', '2026-08-27', 1000], ['2026-08-28', '2026-09-29', 3000], ['2026-09-30', '2026-10-29', 2000], ['2026-10-30', '2026-11-29', 1000], ['2026-11-30', '2026-12-21', 500]]; assert.equal(sum(at, [...pays('2026-04-30', '2026-12-01'), ...spans.flatMap(([a, b, n]) => steady(a, b, n, { every: 1 }))]).usual, 1500);
});
test('a large bill that isn’t known of: what bills usually come to says so, and there’s no verdict', () => {
  const bills = ['2026-09-08', '2026-10-15', '2026-11-04'].map((d) => paid(d, 'Hollin Heating', -30000, { cat: 'Bills' })), p = sum(at, [...base(), ...bills]); assert.equal(p.rate!.sure, false); assert.equal(sum(at, [...base(), ...bills, bill('Hollin Heating', '2026-12-28', -30000)]).rate!.sure, true);
});
