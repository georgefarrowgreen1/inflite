// What's said of Money, held to what its sums are: in hundreds of made-up lives, and in those somebody thought of to catch it out.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { purseOf, stripOf, tried, costsFor } from '@inflite/purse'; import { life } from '../../packages/purse/test/some-life.ts'; import { paid } from '../../packages/purse/test/life.ts'; import { payersOf } from '../src/screens/money/payers.ts'; import * as MADE from '../../packages/purse/test/made.ts'; import * as S from '../src/screens/money/said.ts';

const TODAY = '2026-12-22';
test('six hundred lives: nothing said of them is half a sentence, and the day’s figure is what’s left once all that’s said to be off it is', () => {
  const sound = (s: string) => assert.ok(s && !/undefined|null|NaN|Infinity|Invalid|−|--|  |, ,|\bafter,|\.\./.test(s), s); let days = 0;
  for (let seed = 1; seed <= 600; seed++) { const o = life(seed), p = purseOf(o), t = o.today; try {
    const h = S.headSaid(p, t); sound(h.value); sound(h.says); if (p.also.length) sound(S.alsoSaid(p, t)); for (const d of p.due) sound(S.dueSaid(d, t)); for (const s of [...p.sorts ?? [], ...stripOf(p.sorts ?? [])]) { const x = S.sortSaid(p, s, t); sound(x.says); } for (const a of p.ahead) sound(S.aheadSaid(a, t)); for (const u of Object.values(p.up)) sound(S.upSaid(u, p.currency)); if (p.by) sound(S.bySaid(p.by, p.currency)); if (p.payday) { sound(S.paydaySaid(p.payday, t)); sound(S.ruleSaid(p.payday)); }
    if (p.year) { sound(S.yearSaid(p, p.year).says); for (const m of p.year.months) sound(S.monthKept(p, p.year, m)); } const f = p.offer && S.offerSaid(p, p.offer, t); if (f) { sound(f.text); if (f.then) sound(f.then); }
    if (p.rate) { days++; assert.equal(S.endOf(p), p.rate.free); for (const c of [0, ...costsFor(p)]) { const x = S.triedSaid(p, tried(p, c)!, t); sound(x.title); sound(x.says); sound(x.value); if (x.then) sound(x.then); } } else if (p.span.is === 'pay' && !S.asAt(p) && !p.have?.under && p.left >= 0) assert.ok(S.endOf(p) < 0, `${h.says}: and there’s no day’s figure`);
  } catch (e) { (e as Error).message = `life ${seed}, ${t}: ${(e as Error).message}`; throw e; } } assert.ok(days > 25, `${days}`);
});
test('what was put by before is said to be, and not to come off', () => {
  const p = { ...MADE.EXAMPLE, aside: -23000, have: null, rate: { ...MADE.EXAMPLE.rate!, free: 59200, day: 6578 } }; assert.equal(S.headSaid(p, TODAY).says, 'about £66 a day after bills, with £230 already put by'); assert.equal(S.endOf(p), 59200);
  const short = { ...p, rate: null, due: [{ ...p.due[0]!, amount: 90000 }] }; assert.equal(S.headSaid(short, TODAY).says, 'left, with £900 of bills before the 31st');
});
test('a cost that’s more than there is, for somebody with no bills', () => { const p = { ...MADE.EXAMPLE, due: [], bills: undefined }; assert.equal(S.triedSaid(p, { cost: 46200, day: 0, is: 'over', wait: false }, TODAY).title, 'That’s £100 more than there is.'); });
test('how often it goes, and a day that’s for two bills', () => {
  const moved = (every: 'week' | 'month' | 'year', interval?: number) => S.offerSaid(MADE.EXAMPLE, { key: 'moved:a', is: 'moved', payee: 'A Lind', amount: 6000, payment: 'itm_a', every, ...(interval ? { interval } : {}) }, TODAY)!.text.split('.')[0]; assert.deepEqual([moved('week'), moved('week', 2), moved('week', 4), moved('month'), moved('month', 3), moved('year')], ['£60 goes to A Lind each week', '£60 goes to A Lind every two weeks', '£60 goes to A Lind every four weeks', '£60 goes to A Lind each month', '£60 goes to A Lind every three months', '£60 goes to A Lind each year']);
  assert.equal(S.offerSaid(MADE.EXAMPLE, { key: 'today:x', is: 'today', by: { title: 'Bike insurance', each: 11500 }, more: [{ title: 'Boiler cover', each: 4000 }], tasks: ['a'] }, TODAY)!.text, 'Put £155 by today for Bike insurance and Boiler cover.');
  assert.deepEqual((['last', 25, 'last 5', '2 3', 'four'] as const).map((rule) => S.ruleSaid({ rule })), ['the last working day', 'the 25th', 'the last Friday', 'the second Wednesday', 'every four weeks']);
});
test('a year with a month missing says so, and isn’t “this year so far” when it began in September', () => {
  const y = MADE.EXAMPLE.year!, of = (n: number[], from = y.from) => S.yearSaid(MADE.EXAMPLE, { ...y, from, months: y.months.map((m, i) => n.includes(i) ? { ...m, kept: null } : m) }).says; assert.deepEqual([of([]), of([7]), of([6, 7]), of([], '2026-09')], ['kept this year so far', 'kept this year so far, but for August', 'kept this year so far, but for two months', 'kept since September']);
});
test('one who pays them is one, however the bank writes the name, as the sums have it', () => {
  const all = [paid('2026-11-30', 'ALDER DENTAL 4417', 148000), paid('2026-12-21', 'Alder Dental', 148000), paid('2026-12-01', 'FASTER PAYMENTS RECEIPT FROM ALDER DENTAL', 2000)]; assert.deepEqual(payersOf(all, TODAY, 'Europe/London').map((p) => [p.title, p.times, p.item]), [['Alder Dental', 3, all[1]!.id]]);
});
test('a bill put by for from one payday, once that’s done', () => { const b = { id: 'a', title: 'Bike insurance', each: 34000, on: ['2026-11-30'], tasks: ['t'], done: 1 }; assert.deepEqual([S.bySaid(b, 'GBP'), S.bySaid({ ...b, done: 0 }, 'GBP')], ['£340 for Bike insurance. Done.', '£340 from the next payday for Bike insurance.']); });
