// What money earns, in the app: the same sums as core's, and what's said of them.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import cases from '../../tools/test/cases/income.json' with { type: 'json' };
import * as core from '../../services/core/src/views/income.ts'; import * as savings from '../../services/core/src/views/savings.ts'; import { isaOf } from '../../services/core/src/views/isa.ts';
import { aheadFrom, allowanceSaid, comingMonths, csv, earning, growing, hasItCome, healthSaid, heldSaid, interestOf, interestSaid, isaKind, isaLeft, isaYears, lastPaid, monthAt, monthSaid, nextPaid, paidMonths, project, reachSaid, roughly, rowsOf, sharesSaid, startOf, taxMonths, taxYear, taxYearOf, taxed, undatedOf, yearly, yieldSaid, type Dividends, type Interest, type Payer, type Payout } from '../src/screens/money/earn.ts';
import { overlay } from '../../packages/client/src/overlay.ts'; import { blank, draftOf, itemFrom, patchFrom, wrongWith } from '../src/screens/money/forms.ts'; import type { Cash } from '../src/screens/money/sums.ts';
const Z = 'Europe/London', T = '2026-12-21', ME = 'acc_maya'; let n = 0;
const cash = (title: string, amount: number, data: object, more: object = {}) => ({ id: `itm_${++n}`, type: 'money', title, space: 'me', owner: ME, source: 'inflite', links: [], sealed: false, version: 1, created: '2026-12-01T10:00:00Z', updated: '2026-12-01T10:00:00Z', data: { kind: 'account', amount, currency: 'GBP', ...data }, ...more }) as unknown as Cash;
const pay = (on: string, amount: number, o: Partial<Payout> = {}): Payout => ({ item: 'itm_rr', title: 'Rolls-Royce', own: true, on, each: .06, units: 200, amount, special: false, ...o }), next = (on: string, amount: number, o: Partial<Payout> = {}) => ({ ...pay(on, amount, o), sure: false as const });
const payer = (o: Partial<Payer> = {}): Payer => ({ item: 'itm_rr', title: 'Rolls-Royce', own: true, year: 40000, yield: 4, onCost: 5, health: null, ...o });

for (const c of cases.taxYears) test(`the tax year: ${c.it}`, () => { const { it: _, day, ...is } = c; assert.deepEqual(taxYearOf(day), is); });
for (const c of cases.interest) test(`interest: ${c.it}`, () => { assert.equal(interestOf({ amount: c.amount, interest: c.interest as Interest | undefined }), c.year); });
for (const c of cases.paid) test(`when it’s paid: ${c.it}`, () => { assert.equal(nextPaid(c.paid as Interest['paid'], c.today), c.next); });
for (const c of cases.csv) test(`a spreadsheet: ${c.it}`, () => { assert.equal(csv(c.rows as (string | number | null)[][]), c.text); });
for (const c of cases.ahead) test(`looking ahead: ${c.it}`, () => { const { income, reach, taken } = project(c), to = (x: number) => Math.round(x * 100) / 100; assert.deepEqual([income.length, to(income[0]!), to(income[1]!), to(income[20]!), reach, to(taken)], [21, c.first, c.next, c.last, c.reach, c.taken]); });
test('the app and core never differ about interest, or about where dividends could get to', () => {
  let seed = 7; const roll = (k: number) => (seed = seed * 48271 % 2147483647) % k, day = () => new Date(Date.UTC(2024, 0, 1) + roll(1500) * 864e5).toISOString().slice(0, 10);
  for (let i = 0; i < 4000; i++) {
    const paid = { on: day(), every: (['month', 'quarter', 'year', 'once'] as const)[roll(4)]!, ...(roll(2) ? { end: true } : {}) }, today = day(), of = { amount: roll(4000000) - 50000, interest: { rate: roll(900) / 100, ...(roll(2) ? { above: { limit: 1 + roll(900000), rate: roll(900) / 100 } } : {}) } };
    assert.equal(nextPaid(paid, today), savings.nextPaid(paid, today), JSON.stringify([paid, today])); assert.equal(interestOf(of), savings.interestOf(of));
    // (and the last is the one before the next: nothing's due between them, and neither is on the wrong side of today)
    const last = lastPaid(paid, today), after = nextPaid(paid, today); if (last) { assert.ok(last <= today); if (last < today && after) assert.equal(savings.nextPaid(paid, new Date(Date.parse(last) + 864e5).toISOString().slice(0, 10)), after); } else assert.ok(after! >= today);
    const sums = { worth: roll(9000000), yield: roll(900) / 100, growth: roll(31) / 2 - 5, adding: roll(2) * roll(90000), reinvest: !roll(2), goal: roll(2) * roll(5000000) }; assert.deepEqual(project(sums), core.project(sums));
  }
});

test('interest is said as an estimate, with when it’s next paid', () => {
  const said = (amount: number, interest?: object, currency = 'GBP') => interestSaid(cash('', amount, { interest, currency }).data, T);
  assert.equal(said(100000, { rate: 4.1, paid: { on: '2026-01-31', every: 'month' } }), 'About £41 a year at today’s balance. Next on 31 December.'); assert.equal(said(100000), ''); assert.equal(said(-5000, { rate: 4 }), 'No interest at today’s balance.');
  assert.equal(said(500000, { rate: 5, paid: { on: '2027-10-01', every: 'once' } }), 'About £250 a year at today’s balance. Paid once, on 1 October 2027.'); assert.equal(said(500000, { rate: 5, paid: { on: '2026-10-01', every: 'once' } }), 'About £250 a year at today’s balance.');
  assert.equal(roughly(41234), '£412'); assert.equal(roughly(950), '£9.50'); assert.equal(roughly(41250, 'EUR'), '€413');
  assert.deepEqual(earning([cash('a', 100000, { interest: { rate: 4 } }), cash('b', 5000, {}), cash('c', 200000, { interest: { rate: 1 }, currency: 'EUR' })]), [{ currency: 'GBP', amount: 4000 }, { currency: 'EUR', amount: 2000 }]);
});
test('a day interest was due is asked about once the balance is older than it, for three weeks', () => {
  const i = cash('Rainy day', 100000, { interest: { rate: 4, paid: { on: '2026-01-31', every: 'month', end: true } } }), ask = (balance: string, today: string, of = i) => hasItCome(of, balance, today);
  assert.equal(ask('2027-01-04', '2027-01-31'), 'It’s 31 January. Has the interest come?'); assert.equal(ask('2027-01-04', '2027-02-03'), 'Interest was due on 31 January. Has it come?'); assert.equal(ask('2027-01-31', '2027-01-31'), ''); assert.equal(ask('2027-02-01', '2027-02-03'), ''); assert.equal(ask('2027-01-04', '2027-02-22'), ''); assert.equal(ask('2026-12-31', '2027-01-30'), '');
  assert.equal(ask('2027-01-04', '2027-01-31', cash('No rate', 100000, {})), ''); assert.equal(ask('2027-01-04', '2027-01-31', cash('Nothing in it', 0, i.data.interest ? { interest: i.data.interest } : {})), '');
});

test('what’s expected is counted by month, theirs alone, for a year from now', () => {
  const r = { coming: [next(T, 2000), next('2027-03-14', 1240, { title: 'Acme' }), next('2027-03-20', 3000), next('2027-12-02', 700), next('2027-03-21', 99900, { own: false })] }, all = comingMonths(r, T);
  assert.deepEqual([all.length, all[0]!.on, all[12]!.on, all[3]!.due, all[3]!.who], [13, '2026-12-01', '2027-12-01', 4240, ['Rolls-Royce', 'Acme']]); assert.equal(comingMonths({ coming: r.coming.slice(0, 3) }, T).length, 12);
  assert.equal(monthSaid(all[3]!, 'Nothing expected'), 'About £42 expected: Rolls-Royce and Acme'); assert.equal(monthSaid(all[1]!, 'Nothing expected'), 'Nothing expected'); assert.equal(monthAt(all[3]!, T), 'March 2027');
  assert.equal(monthSaid({ on: '', paid: 2000, due: 1240, who: ['A', 'B', 'C', 'D'] }, ''), '£20 paid, and about £12 expected: A, B and 2 more');
});
test('a month that’s mostly still to come is where what’s drawn turns hollow', () => {
  const m = (paid: number, due: number) => ({ on: '', paid, due, who: [] }); assert.equal(aheadFrom([m(5, 0), m(0, 0), m(5, 1), m(0, 3), m(0, 0)]), 3); assert.equal(aheadFrom([m(5, 0), m(1, 9)]), 1); assert.equal(aheadFrom([m(5, 0), m(0, 0)]), undefined); assert.deepEqual([heldSaid('isa'), heldSaid('gia'), heldSaid(undefined)], ['ISA', false, undefined]);
});
test('what’s been paid is the last twelve months, and a tax year’s twelve start on the 6th', () => {
  const got = [pay('2026-12-03', 500), pay('2026-04-06', 300), pay('2026-04-05', 200), pay('2025-12-31', 100)], all = paidMonths({ got }, T), tax = taxMonths({ got, coming: [next('2027-04-05', 400), next('2027-04-06', 900)] }, 2026);
  assert.deepEqual([all.length, all[0]!.on, all[3]!.paid, all[11]!.paid, all.reduce((x, m) => x + m.paid, 0)], [12, '2026-01-01', 500, 500, 1000]); assert.deepEqual([tax[0]!.on, tax[0]!.paid, tax[11]!.on, tax[11]!.due], ['2026-04-06', 300, '2027-03-06', 400]); assert.equal(monthAt(tax[11]!, T), '6 March to 5 April'); assert.equal(monthAt(tax[8]!, T), '6 December to 5 January');
});
test('a tax year counts what was paid in it, inside and outside, and never what’s only shared', () => {
  const r = { got: [pay('2027-01-03', 5000), pay('2026-12-03', 18000, { held: 'gia' }), pay('2026-06-03', 7000, { held: 'isa' }), pay('2026-06-04', 300, { held: 'sipp' }), pay('2026-06-05', 90000, { own: false }), pay('2026-04-05', 800)], coming: [next('2027-04-05', 1000), next('2027-04-06', 4000), next('2027-02-01', 600, { held: 'isa' })] }, y = taxed(r, 2026);
  assert.deepEqual([y.name, y.inside, y.outside, y.due, y.unsaid, y.got.length], ['2026–27', 7300, 23000, 1000, ['Rolls-Royce'], 4]); assert.deepEqual([taxed(r, 2025).outside, taxed(r, 2025).due], [800, 0]);
  // (the same as core's own, for the year it was asked for)
  assert.deepEqual(taxYear(2026), core.taxYear(2026));
});
test('the allowance is said beside what was paid, and what’s over it is no more than a fact', () => {
  assert.deepEqual(allowanceSaid(18000, 50000, '2026–27'), { of: 'of the £500 dividend allowance for 2026–27', more: '' }); assert.equal(allowanceSaid(62000, 50000, '2026–27').more, 'That’s £120 over it. There may be tax to pay on what’s over.'); assert.equal(allowanceSaid(50000, 50000, '2026–27').more, 'That’s all of it.');
  assert.deepEqual(allowanceSaid(18000, null, '2027–28'), { of: 'outside an ISA or a pension in 2027–28', more: 'The dividend allowance for 2027–28 isn’t known here yet.' }); assert.equal(allowanceSaid(18000, 0, '2030–31').more, 'There was no dividend allowance in 2030–31.');
  // (there wasn't one at all before April 2016, which isn't the same as not knowing it)
  assert.equal(allowanceSaid(18000, null, '2015–16').more, 'There was no dividend allowance before April 2016.');
});
test('the spreadsheet has a row for each, oldest first, with what each is sold in', () => {
  const rows = rowsOf([pay('2026-12-03', 1850, { held: 'isa' }), pay('2026-06-03', 700, { title: '=Acme' })], (id) => id === 'itm_rr' ? 'GBP' : undefined); assert.deepEqual(rows[1], ['2026-06-03', '=Acme', 200, .06, 'GBP', 7, 'Not said']); assert.deepEqual(rows[2], ['2026-12-03', 'Rolls-Royce', 200, .06, 'GBP', 18.5, 'ISA']); assert.match(csv(rows), /\r\n2026-06-03,'=Acme,200,0\.06,GBP,7,Not said\r\n/);
});
test('how dependable a payer’s been is said plainly', () => {
  const h = (o: object) => healthSaid({ raised: 0, held: 0, cut: null, growth: null, years: 9, paid: 9, ...o }); assert.equal(h({ raised: 4, cut: 2020 }), 'Paid in 9 of the last 9 years. Raised it in 4 running. Paid less in 2020.'); assert.equal(h({ raised: 1, paid: 8 }), 'Paid in 8 of the last 9 years. Raised it last year.'); assert.equal(h({ years: 0, paid: 0 }), ''); assert.equal(h({ years: 1, paid: 1 }), 'Paid last year too.'); assert.equal(healthSaid(null), '');
  assert.equal(yieldSaid({ yield: 4.21, onCost: 5.1 }), '4.2% of what it’s worth, 5.1% of what you paid'); assert.equal(yieldSaid({ yield: null, onCost: 5 }), '5% of what you paid'); assert.equal(yieldSaid({ yield: null, onCost: null }), ''); assert.equal(sharesSaid(1), '1 share'); assert.equal(sharesSaid(1200.5), '1,200.5 shares');
});

test('looking ahead starts from what’s theirs, as it’s priced, and what that pays', () => {
  const theirs = cash('Tom’s', 0, { kind: 'holding', units: 1 }, { id: 'itm_tom', owner: 'acc_tom' }), holding = (id: string | undefined, value: number | null) => ({ id, name: '', symbol: '', units: 1, value }), m = (all: object[] | null) => ({ kept: [theirs], investments: all && { currency: 'GBP', holdings: all } }) as unknown as Parameters<typeof startOf>[0];
  const payers = [payer(), payer({ item: 'itm_tom', own: false, year: 900000 })]; assert.equal(yearly(payers), 40000);
  assert.deepEqual(startOf(m([holding('itm_rr', 1000000), holding('itm_x', 600000), holding('itm_tom', 5000000)]), { payers, left: [] }, ME), { worth: 1600000, yield: 2.5, year: 40000 });
  // (with no price for one, or for anything, what it pays says what it's worth)
  assert.deepEqual(startOf(m([holding('itm_rr', null), holding('itm_x', 600000)]), { payers, left: [] }, ME), { worth: 1600000, yield: 2.5, year: 40000 }); assert.deepEqual(startOf(m(null), { payers, left: [] }, ME), { worth: 1000000, yield: 4, year: 40000 });
  assert.equal(startOf(m([holding('itm_x', 600000)]), { payers: [], left: [] }, ME), null); assert.equal(startOf(m(null), { payers: [payer({ yield: null })], left: [] }, ME), null);
  // (what nobody could say pays is said not to be in any of this, so what it's worth isn't taken for something that pays nothing)
  assert.deepEqual(startOf(m([holding('itm_rr', 1000000), { ...holding('itm_g', 900000), name: 'Green energy fund' }]), { payers, left: ['Green energy fund'] }, ME), { worth: 1000000, yield: 4, year: 40000 });
  assert.deepEqual([growing({ growth: null }, 3.1), growing({ growth: -2 }, 3.1), growing({ growth: null }, null), growing({ growth: 0 }, 3.1)], [3.1, -2, 0, 0]);
});
test('when a goal’s reached is said as arithmetic', () => { assert.deepEqual(reachSaid(10000, 11), ['About 11 years', 'until £100 a month, on these sums']); assert.equal(reachSaid(10000, 1)[0], 'About a year'); assert.deepEqual(reachSaid(10000, 0), ['Already there', 'what you hold pays £100 a month']); assert.deepEqual(reachSaid(10000, null), ['Not reached', '£100 a month, on these sums']); });

test('ISA payments are counted a tax year at a time, by whose they are, as core counts them', () => {
  const isa = (day: string, amount: number, category?: string, more: object = {}) => cash('Paid into your ISA', amount, { kind: 'isa', category }, { allDay: day, ...more }), kept = [isa('2026-04-06', 1000000, 'cash'), isa('2026-12-01', 350000, 'shares'), isa('2026-05-01', 10000), isa('2026-04-05', 200000, 'cash'), isa('2023-05-01', 5000, 'cash'), isa('2026-06-01', 99900, 'cash', { owner: 'acc_tom' }), cash('Savings', 5, {})];
  const [now, last, old] = isaYears(kept, ME, T); assert.deepEqual([now!.name, now!.paid, now!.cash, now!.shares, now!.unsaid, now!.all.map((i) => i.allDay)], ['2026–27', 1360000, 1000000, 350000, 10000, ['2026-12-01', '2026-05-01', '2026-04-06']]); assert.deepEqual([last!.name, last!.paid, old!.name, isaYears(kept, ME, T).length], ['2025–26', 200000, '2023–24', 3]);
  const is = isaOf(kept, ME, T)!; assert.deepEqual([is.name, is.from, is.to, is.paid, is.cash, is.shares], [now!.name, now!.from, now!.to, now!.paid, now!.cash, now!.shares]); assert.deepEqual(isaYears([], ME, T).map((y) => [y.name, y.paid, y.all.length]), [['2026–27', 0, 0]]);
  assert.deepEqual(isaLeft(1360000, 2000000, '2027-04-05', T), { figure: '£6,400', of: 'left to pay in until 5 April' }); assert.deepEqual(isaLeft(2000000, 2000000, '2027-04-05', T), { figure: 'All of it', of: 'this tax year’s allowance is used', more: 'The next starts on 6 April.' }); assert.deepEqual(isaLeft(2100000, 2000000, '2027-04-05', T), { figure: '£1,000', of: 'more than the allowance', more: 'Check with your providers what to do.' }); assert.deepEqual(isaLeft(1360000, null, '2027-04-05', T), { figure: '£13,600', of: 'paid in so far', more: 'This year’s allowance isn’t known here yet.' });
  assert.deepEqual([isaKind(kept[0]!), isaKind(kept[1]!), isaKind(kept[2]!)], ['Cash ISA', 'Stocks and shares ISA', 'Paid into your ISA']);
});

test('what’s been paid but can’t be counted is only what’s theirs to say more of', () => {
  const held = (title: string, data: object = {}, more: object = {}) => cash(title, 0, { kind: 'holding', units: 1, ...data }, more), kept = [held('Oakmere'), held('Dated', { since: '2025-01-01' }), held('Tom’s', {}, { owner: 'acc_tom' }), held('Never paid')];
  assert.deepEqual(undatedOf({ kept }, { undated: ['Oakmere', 'Dated', 'Tom’s'] }, ME).map((i) => i.title), ['Oakmere']); assert.deepEqual(undatedOf({ kept }, { undated: ['Tom’s'] }, ME), []);
});

test('an ISA payment made here is among what’s kept before core’s heard of it', () => {
  const i = cash('Paid into your ISA', 5000, { kind: 'isa' }, { allDay: T }), is = overlay('money.get', {}, { due: [], subscriptions: [], kept: [] as Cash[], payments: [] }, new Map([[i.id, { item: i, made: true }]])); assert.deepEqual(is.kept, [i]); assert.equal(isaYears(is.kept, ME, T)[0]!.paid, 5000);
});

/* ---- what an account’s form holds ---- */
const form = (o: object) => ({ ...blank('account', T), name: 'Rainy day', amount: '1,200', ...o });
test('an account can say what it earns, and what it’s held in', () => {
  assert.deepEqual(itemFrom(form({ rate: '4.25' })).data, { kind: 'account', amount: 120000, currency: 'GBP', interest: { rate: 4.25 } }); assert.deepEqual(itemFrom(form({})).data, { kind: 'account', amount: 120000, currency: 'GBP' });
  assert.deepEqual(itemFrom(form({ rate: '4.25%', over: true, limit: '1,000', rest: '1.1', every: 'month', from: '2027-01-31', end: true, held: 'isa' })).data, { kind: 'account', amount: 120000, currency: 'GBP', interest: { rate: 4.25, above: { limit: 100000, rate: 1.1 }, paid: { on: '2027-01-31', every: 'month', end: true } }, held: 'isa' });
  // (what's owed on earns nothing, whatever was typed before it was said to be)
  assert.deepEqual(itemFrom(form({ rate: '4.25', held: 'isa', other: true })).data, { kind: 'account', amount: -120000, currency: 'GBP' });
});
test('what’s wrong with it is said beside it, and only once a rate’s been said', () => {
  const wrong = (o: object) => wrongWith(form(o), T); assert.deepEqual(wrong({}), {}); assert.deepEqual(Object.keys(wrong({ rate: 'lots' })), ['rate']); assert.deepEqual(Object.keys(wrong({ rate: '101' })), ['rate']); assert.deepEqual(wrong({ rate: '0' }), {});
  assert.deepEqual(Object.keys(wrong({ rate: '4', over: true })), ['limit', 'rest']); assert.deepEqual(Object.keys(wrong({ rate: '4', over: true, limit: '0', rest: '1' })), ['limit']); assert.deepEqual(Object.keys(wrong({ rate: '4', every: 'month', from: '' })), ['from']); assert.deepEqual(wrong({ rate: '4', every: 'month', from: '2030-01-01' }), {}); assert.deepEqual(Object.keys(wrong({ over: true, limit: '1000', rest: '1' })), ['rate']); assert.deepEqual(Object.keys(wrong({ every: 'month', from: T })), ['rate']); assert.deepEqual(wrong({ rate: 'lots', other: true }), {});
});
test('a change to an account sends only what’s different, and takes off what was rubbed out', () => {
  const interest = { rate: 4.25, above: { limit: 100000, rate: 1.1 }, paid: { on: '2027-01-31', every: 'month', end: true } }, i = cash('Rainy day', 120000, { interest, held: 'isa', account: 'ISA' }, { allDay: '2026-12-01' }), d = draftOf(i, Z), change = (o: object) => patchFrom({ ...d, ...o }, i, Z);
  assert.equal(change({}), null); assert.deepEqual(change({ rate: '4.5' }), { data: { interest: { ...interest, rate: 4.5 } } }); assert.deepEqual(change({ over: false, every: '' }), { data: { interest: { rate: 4.25 } } }); assert.deepEqual(change({ rate: '', over: false, every: '' }), { data: { interest: null } }); assert.deepEqual(change({ held: '' }), { data: { held: null } }); assert.deepEqual(change({ held: 'sipp' }), { data: { held: 'sipp' } });
  // (overdrawn for a day, it has the same rate when it isn't)
  assert.deepEqual(change({ other: true }), { data: { amount: -120000 } }); assert.deepEqual(change({ amount: '1,250', day: T }), { allDay: T, data: { amount: 125000 } });
  // (a limit is in the account's own currency, so it goes too when that's put right: a thousand yen isn't a hundred thousand)
  assert.deepEqual(change({ currency: 'JPY' }), { data: { amount: 1200, currency: 'JPY', interest: { ...interest, above: { limit: 1000, rate: 1.1 } } } });
  const owed = cash('Card', -120000, { interest: { rate: 4 } }, { allDay: '2026-12-01' }); assert.deepEqual(patchFrom({ ...draftOf(owed, Z), other: false }, owed, Z), { data: { amount: 120000 } });
  const plain = cash('Joint', 5000, { held: 'gia' }, { allDay: '2026-12-01' }); assert.equal(patchFrom(draftOf(plain, Z), plain, Z), null); assert.deepEqual(patchFrom({ ...draftOf(plain, Z), rate: '0' }, plain, Z), { data: { interest: { rate: 0 } } });
});
