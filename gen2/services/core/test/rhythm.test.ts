// What comes round: a bill's days before the one it's on, the payments that were for them, and payments nobody's written down.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { alike, daysBefore, daysOf, paceOf, pastOf, regular, rhythmOf, type Paid, type Round } from '../src/views/rhythm.ts'; import { addDays, repeatDays, type Repeat } from '../src/views/when.ts';
const today = '2026-12-21', take = (g: Iterable<string>, n: number) => { const out: string[] = []; for (const x of g) { if (out.length >= n) break; out.push(x); } return out; };
let made = 0; const paid = (on: string, payee = 'READING COUNCIL', amount = -4210, o: Partial<Paid> = {}): Paid => ({ id: `itm_${++made}`, on, payee, amount, currency: 'GBP', ...o });
const bill = (due: string, repeat: Partial<Repeat> = { every: 'month' }, data: Partial<Round['data']> = {}, o: Partial<Round> = {}): Round => ({ title: 'Council tax', data: { kind: 'bill', amount: -4210, currency: 'GBP', payee: 'Reading Council', due, repeat: { interval: 1, ...repeat } as Repeat, ...data }, how: 'last', ...o });
const monthly = (n: number, day = '01', from = 12) => Array.from({ length: n }, (_, i) => { const m = from - i; return `${2026 + Math.floor((m - 1) / 12)}-${String(((m - 1) % 12 + 12) % 12 + 1).padStart(2, '0')}-${day}`; });

test('the days before a bill’s, as it would have had them', () => {
  const back = (due: string, rule: object, n = 4, how?: 'last' | 'skip') => take(daysBefore({ interval: 1, ...rule } as Repeat, due, how), n);
  assert.deepEqual(back('2026-03-31', { every: 'month' }), ['2026-02-28', '2026-01-31', '2025-12-31', '2025-11-30']); assert.deepEqual(back('2026-03-31', { every: 'month' }, 2, 'skip'), ['2026-01-31', '2025-12-31']); assert.deepEqual(back('2026-02-28', { every: 'month', day: 31 }, 2), ['2026-01-31', '2025-12-31'], 'it knows the day it means');
  assert.deepEqual(back('2026-02-10', { every: 'month', interval: 3 }, 3), ['2025-11-10', '2025-08-10', '2025-05-10']); assert.deepEqual(back('2024-02-29', { every: 'year' }, 2), ['2023-02-28', '2022-02-28']); assert.deepEqual(back('2026-03-02', { every: 'day', interval: 2 }, 2), ['2026-02-28', '2026-02-26']);
  assert.deepEqual(back('2026-12-23', { every: 'week', interval: 2, on: [1, 3, 5] }, 5), ['2026-12-21', '2026-12-11', '2026-12-09', '2026-12-07', '2026-11-27']); assert.deepEqual(back('2026-12-21', { every: 'week' }, 2), ['2026-12-14', '2026-12-07']);
  // (going back from where it has got to meets every day it went through)
  for (const [first, rule] of [['2025-01-06', { every: 'week', interval: 2, on: [1, 4] }], ['2025-01-31', { every: 'month', interval: 1, day: 31 }], ['2025-01-15', { every: 'month', interval: 2 }], ['2025-01-01', { every: 'day', interval: 3 }]] as [string, Repeat][]) { const on = take(repeatDays(rule, first), 12); assert.deepEqual(take(daysBefore(rule, on[11]!), 11).reverse(), on.slice(0, 11), first); }
});
test('which of its days are over with: a bill’s from the one it’s waiting for, a subscription’s from today', () => {
  assert.deepEqual([daysOf(bill('2027-01-01'), today).now, daysOf(bill('2027-01-01'), today).days[0], daysOf(bill('2027-01-01'), today).days.length], ['2027-01-01', '2026-12-01', 60]); assert.equal(daysOf(bill('2026-10-01'), today).now, '2026-10-01', 'one that’s late is still waiting');
  const sub = daysOf(bill('2026-08-31', undefined, { kind: 'subscription' }), today); assert.equal(sub.now, '2026-12-31'); assert.deepEqual(sub.days.slice(0, 6), ['2026-11-30', '2026-10-31', '2026-09-30', '2026-08-31', '2026-07-31', '2026-06-30']);
  assert.deepEqual(daysOf(bill('2026-10-01', undefined, {}, { paidOn: '2026-11-02' }), today).days.slice(0, 2), ['2026-11-01', '2026-10-01']); assert.deepEqual(daysOf(bill('2026-10-01', { every: 'month', until: '2026-10-20' }, {}, { paidOn: '2026-10-01' }), today).days.slice(0, 2), ['2026-10-01', '2026-09-01'], 'one that’s over has only days gone by'); assert.deepEqual(daysOf({ ...bill('2026-10-01'), data: { ...bill('2026-10-01').data, repeat: undefined } }, today), { now: null, days: [] });
});
test('a bill added after a year of statements finds twelve', () => {
  const all = monthly(12).map((d, i) => paid(addDays(d, i % 3))), found = pastOf(bill('2027-01-01'), all, today); assert.equal(found.length, 12); assert.deepEqual(found.map((m) => m.on), monthly(12)); assert.ok(found.every((m, i) => m.why === '' && m.payment === all[i]));
});
test('one payment is never for two days, and one day never has two', () => {
  const one = paid('2026-12-04'), weekly = pastOf(bill('2026-12-14', { every: 'week' }), [one], today); assert.deepEqual(weekly.map((m) => m.on), ['2026-12-07']); assert.equal(pastOf(bill('2027-01-01'), [paid('2026-12-01'), paid('2026-12-02')], today).length, 1);
  assert.equal(pastOf(bill('2027-01-01'), [paid('2026-12-03'), paid('2026-12-01')], today)[0]!.payment.on, '2026-12-01', 'the nearer one'); assert.deepEqual(pastOf(bill('2027-01-01'), [paid('2026-12-01')], today, new Set(['2026-12-01'])), [], 'nor one that has its own already');
  // (nearer the day it's waiting for, it's for that)
  assert.deepEqual(pastOf(bill('2026-12-22'), [paid('2026-12-19')], today), []); assert.deepEqual(pastOf(bill('2026-12-14', { every: 'week' }), [paid('2026-12-12')], today), []);
});
test('£4 more is offered and says so; another payee, currency or way isn’t', () => {
  const b = bill('2027-01-01'), why = (p: Paid) => pastOf(b, [p], today).map((m) => m.why)[0]; assert.equal(why(paid('2026-12-01', undefined, -4610)), '£4 more than now'); assert.equal(why(paid('2026-12-01', undefined, -3810)), '£4 less than now'); assert.equal(why(paid('2026-12-01', undefined, -5262)), '£10.52 more than now'); assert.equal(why(paid('2026-12-01', undefined, -5263)), undefined, 'more than a quarter');
  for (const p of [paid('2026-12-01', 'Bakery'), paid('2026-12-01', undefined, -4210, { currency: 'EUR' }), paid('2026-12-01', undefined, 4210), paid('2026-12-01', undefined, -4210, { pays: { bill: 'itm_x', on: '2026-12-01' } }), paid('2026-12-24')]) assert.equal(why(p), undefined, JSON.stringify(p)); assert.equal(why(paid('2026-12-15')), ''); assert.equal(why(paid('2026-12-19')), undefined, 'that’s nearer the one it’s waiting for');
  assert.deepEqual(pastOf(b, [paid('2026-12-01', undefined, -4300), paid('2026-12-08')], today).map((m) => [m.payment.on, m.why]), [['2026-12-08', '']], 'the same amount counts before a nearer one that isn’t'); assert.deepEqual(pastOf(bill('2027-01-01', undefined, { amount: 0 }), [paid('2026-12-01')], today), []);
  assert.equal(pastOf(bill('2027-01-01', undefined, { amount: 90000, payee: 'Tom Reyes' }, { title: 'Rent from Tom' }), [paid('2026-12-01', 'T REYES', 90000)], today).length, 1, 'money that comes in'); assert.ok(alike('READING COUNCIL 4471', 'Reading Council')); assert.ok(!alike('Card payment', 'Payment'));
});

const found = (all: Paid[], bills: Parameters<typeof regular>[1] = [], on = today) => regular(all, bills, on).map((f) => [f.payee, f.amount, f.repeat, f.next, f.payments.length]);
test('payments that come round and aren’t written down', () => {
  assert.deepEqual(found(monthly(6, '05').map((d) => paid(d, 'Film club', -899))), [['Film club', -899, { every: 'month', interval: 1 }, '2027-01-05', 6]]); assert.deepEqual(found(['2026-11-26', '2026-12-03', '2026-12-10', '2026-12-17'].map((d) => paid(d, 'Piano lessons', -2000))), [['Piano lessons', -2000, { every: 'week', interval: 1 }, '2026-12-24', 4]]);
  assert.deepEqual(found(['2026-03-15', '2026-06-15', '2026-09-14', '2026-12-15'].map((d) => paid(d, 'Water', -6100))), [['Water', -6100, { every: 'month', interval: 3 }, '2027-03-15', 4]]); assert.deepEqual(found(['2024-12-10', '2025-12-12', '2026-12-10'].map((d) => paid(d, 'Road tax', -19000))), [['Road tax', -19000, { every: 'year', interval: 1 }, '2027-12-10', 3]]);
  assert.deepEqual(found(['2026-09-24', '2026-10-22', '2026-11-19', '2026-12-17'].map((d) => paid(d, 'Gym', -2500)))[0]![2], { every: 'week', interval: 4 }); assert.deepEqual(found(['2026-11-05', '2026-11-19', '2026-12-03', '2026-12-17'].map((d) => paid(d, 'Cleaner', -4000)))[0]![2], { every: 'week', interval: 2 });
});
test('it’s said by the day it mostly goes, whatever weekends and short months did to it', () => {
  assert.deepEqual(rhythmOf(['2026-08-31', '2026-09-30', '2026-10-31', '2026-11-30'], paceOf(['2026-08-31', '2026-09-30', '2026-10-31', '2026-11-30'])!.pace, today), { repeat: { every: 'month', interval: 1 }, next: '2026-12-31' });
  const early = ['2026-09-01', '2026-10-01', '2026-10-30', '2026-12-01']; assert.deepEqual(rhythmOf(early, paceOf(early)!.pace, today), { repeat: { every: 'month', interval: 1 }, next: '2027-01-01' }); const last = ['2026-10-01', '2026-11-02', '2026-12-01', '2026-12-31']; assert.equal(rhythmOf(last, paceOf(last)!.pace, '2027-01-02')!.next, '2027-02-01', 'the one paid a day early was January’s');
  const feb = rhythmOf(['2026-11-30', '2026-12-30', '2027-01-30'], paceOf(['2026-11-30', '2026-12-30', '2027-01-30'])!.pace, '2027-02-10'); assert.deepEqual(feb, { repeat: { every: 'month', interval: 1, day: 30 }, next: '2027-02-28' });
});
test('weekly shopping at one shop isn’t a bill, nor what has stopped, nor what’s come only twice', () => {
  const shop = Array.from({ length: 30 }, (_, i) => paid(addDays('2026-12-19', -7 * i), 'TESCO STORES 3214', -(6000 + (i * 977) % 1400))); assert.deepEqual(found(shop), []); const daily = Array.from({ length: 90 }, (_, i) => paid(addDays('2026-12-20', -Math.floor(i * 1.7)), 'Coffee', -340 - (i % 4) * 30)); assert.deepEqual(found(daily), []);
  assert.deepEqual(found(monthly(6, '05', 9).map((d) => paid(d, 'Film club', -899))), [], 'over one and a half gaps ago'); assert.deepEqual(found(monthly(2, '05').map((d) => paid(d, 'Film club', -899))), []); assert.deepEqual(found(monthly(6, '05').map((d) => paid(d, 'Salary', 180000))), []); assert.deepEqual(found(monthly(4, '05').map((d) => paid(d, 'Film club', -899, { pays: { bill: 'itm_b', on: d } }))), []);
  assert.deepEqual(found([]), []);
});
test('one that went up is still one, and one’s found among everything else from the same people', () => {
  assert.deepEqual(found(monthly(6, '05').map((d, i) => paid(d, 'Film club', i < 2 ? -999 : -899))), [['Film club', -999, { every: 'month', interval: 1 }, '2027-01-05', 6]]);
  const acme = [...monthly(5, '12').map((d) => paid(d, 'ACME PRIME', -899)), ...Array.from({ length: 40 }, (_, i) => paid(addDays('2026-12-18', -9 * i - i % 4), `ACME MARKET ${1000 + i}`, -(500 + (i * 613) % 5000)))]; assert.deepEqual(found(acme), [['ACME PRIME', -899, { every: 'month', interval: 1 }, '2027-01-12', 5]]);
  assert.deepEqual(found(monthly(4, '05').map((d, i) => paid(d, `INSURE CO ${7000 + i}`, -2200)))[0]!.slice(1), [-2200, { every: 'month', interval: 1 }, '2027-01-05', 4], 'a number the bank puts after it is no other payee'); assert.equal(found(monthly(6, '05').flatMap((d) => [paid(d, 'Film club', -899), paid(addDays(d, 9), 'Phone', -1400)])).length, 2);
});
test('what’s written down already isn’t offered', () => {
  const all = monthly(6, '05').map((d) => paid(d, 'FILM CLUB LTD', -899)), sub = (data: object) => [{ title: 'Films', data: { kind: 'subscription', amount: -899, currency: 'GBP', payee: 'Film Club', ...data } }] as Parameters<typeof regular>[1]; assert.deepEqual(found(all, sub({})), []); assert.deepEqual(found(all, sub({ amount: -400, repeat: { every: 'month', interval: 1 } })), [], 'the same pace, at what it used to be');
  assert.equal(found(all, sub({ amount: -400, repeat: { every: 'year', interval: 1 } })).length, 1); assert.equal(found(all, sub({ payee: 'Somebody else' })).length, 1); assert.equal(found(all, sub({ currency: 'EUR' })).length, 1); assert.equal(found(all, sub({ payee: 'Film store', amount: -400, repeat: { every: 'month', interval: 1 } })).length, 1, 'a word in common isn’t the same payee');
});
test('never more than twenty, the largest, soonest first; and years of payments are read quickly', () => {
  const names = Array.from({ length: 30 }, (_, i) => `${'abcdefghijklmnopqrstuvwxyzABCD'[i]!.repeat(5)}${i}`), all = names.flatMap((n, i) => monthly(5, String(1 + i % 20).padStart(2, '0')).map((d) => paid(d, n, -1000 - i * 10))), got = regular(all, [], today); assert.equal(got.length, 20); assert.ok(got.every((f) => f.amount <= -1100)); assert.deepEqual(got.map((f) => f.next), got.map((f) => f.next).toSorted());
  const lots = Array.from({ length: 6000 }, (_, i) => paid(addDays(today, -(i % 800)), `SHOP ${'abcdefghijklmnopqrst'[i % 20]!.repeat(4)} ${i % 700}`, -(100 + (i * 7919) % 9000))), t = process.cpuUsage().user; regular(lots, [], today); const ms = (process.cpuUsage().user - t) / 1000; assert.ok(ms < 2500, `${ms} ms`);
});
