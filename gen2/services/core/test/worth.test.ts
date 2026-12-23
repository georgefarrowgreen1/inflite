// What investments are worth, now and on days gone by. Every figure here is worked out by hand beside it.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import type { ItemData } from '@inflite/contract';
import type { Chart, History, Kept, Quote, Rates } from '../src/prices/index.ts';
import type { Trade } from '../src/views/pool.ts';
import { against, closes, daysOf, minorOf, symbolOf, through, valued, type Past, type Thing } from '../src/views/worth.ts';

type Money = ItemData['money'];
/** Wednesday 23 December 2026, 14:20 in London. Its market is open, and closed at 16:30 the day before. */
const NOW = Date.parse('2026-12-23T14:20:00Z'), at = (s: string) => Date.parse(s), HOURS = { from: at('2026-12-23T08:00:00Z'), to: at('2026-12-23T16:30:00Z') };
const kept = <T>(value: T, stale = false): Kept<T> => ({ value, at: NOW, stale });
const quote = (symbol: string, price: number | null, before: number | null, o: Partial<Quote> = {}): Quote => ({ symbol, name: symbol, kind: 'share', currency: 'GBP', where: 'London', zone: 'Europe/London', price, before, time: at('2026-12-23T14:18:00Z'), day: null, year: null, hours: HOURS, ...o });
const quotes = (...all: Quote[]) => new Map(all.map((q) => [q.symbol, kept(q)]));
const RATES = kept<Rates>({ on: '2026-12-22', per: { USD: .8, EUR: .85, JPY: .005 } });
const T = (id: string, on: string, units: number, price?: number): Trade => ({ id, on, units, ...(price === undefined ? {} : { price }) }), split = (on: string, times: number): Trade => ({ id: `split-${on}`, on, times });
/** A holding as core keeps it: how many there are is what its buys and sales come to. */
const thing = (title: string, d: Partial<Money>, o: Partial<Thing> = {}): Thing => ({ title, said: NOW, data: { kind: 'holding', amount: 0, currency: 'GBP', ...d }, ...o });
const one = (t: Thing, q: Quote, now = NOW) => valued([t], quotes(q), RATES, now);

/* ---- now ---- */
test('what they come to is each at its price, to the penny, with today’s change on what was held at the last close', () => {
  const w = valued([thing('Rolls-Royce', { symbol: 'RR.L', units: 120, each: 4.5, quoted: 'GBP' }), thing('Vodafone', { symbol: 'VOD.L', units: 1000, cost: 80000 })], quotes(quote('RR.L', 9.14, 9), quote('VOD.L', .7215, .7301)), RATES, NOW);
  // 120 × 9.14 = 1096.80; 1000 × 0.7215 = 721.50. 120 × 0.14 = 16.80; 1000 × −0.0086 = −8.60. Cost 540 and 800
  assert.deepEqual([w.value, w.change, w.cost, w.currency, w.left, w.rates, w.stale], [181830, 820, 134000, 'GBP', [], null, false]); assert.deepEqual(w.lines.map((l) => [l.value, l.change]), [[109680, 1.56], [72150, -1.18]]);
});
test('what was bought today counts from what was paid, and what was sold today up to what it went for', () => {
  const q = quote('RR.L', 9.14, 9), go = (...trades: Trade[]) => { const units = trades.reduce((n, t) => n + (t.units ?? 0), 0), w = one(thing('Rolls-Royce', { symbol: 'RR.L', units, trades }), q); return [w.change, w.lines[0]!.change]; };
  assert.deepEqual(go(T('a', '2026-03-02', 100, 4), T('b', '2026-12-23', 40, 9.1)), [1560, 1.23], '100 × 0.14 and 40 × 0.04, on 900 and 364');
  assert.deepEqual(go(T('b', '2026-12-23', 40, 9.2)), [-240, -.65], 'the first of them, dearer than it is now'); assert.deepEqual(go(T('b', '2026-12-23', 40)), [0, 0], 'nobody’s said what it cost, so it adds nothing');
  assert.deepEqual(go(T('a', '2026-03-02', 100, 4), T('b', '2026-12-23', -40, 9.1)), [1240, 1.38], '60 × 0.14, and 40 × 0.10 for what went');
  assert.deepEqual(go(T('start', '2026-12-23', 120, 4), T('b', '2026-12-23', 40, 9.1)), [1840, 1.27], 'what was there before the first buy was there yesterday, whatever day it was written down');
  const typed = one(thing('Rolls-Royce', { symbol: 'RR.L', units: 40, each: 9.1, quoted: 'GBP', since: '2026-12-23' }), q); assert.equal(typed.change, 160, 'said to have been bought today, with no buys and sales');
  const all = one(thing('Rolls-Royce', { symbol: 'RR.L', units: 40, cost: 36400, since: '2026-12-23' }), q); assert.deepEqual([all.change, all.lines[0]!.change], [160, .44], 'the same, when what they said is what all of it cost'); assert.equal(one(thing('Rolls-Royce', { symbol: 'RR.L', units: 40, cost: 36400, currency: 'EUR', since: '2026-12-23' }), q).change, 0, 'but not in other money');
});
test('a price paid in another currency than it’s sold in now isn’t set against today’s', () => {
  const w = one(thing('Vodafone', { symbol: 'VOD', units: 10, quoted: 'GBP', trades: [T('a', '2026-12-23', 10, .7)] }), quote('VOD', 11, 10, { currency: 'USD' })); assert.deepEqual([w.change, w.lines[0]!.change, w.value], [0, 0, 8800], '70p isn’t 70 cents');
});
test('a split today changes how many there are and not what they did', () => {
  const w = one(thing('Rolls-Royce', { symbol: 'RR.L', units: 120, trades: [T('a', '2026-03-02', 12, 40), split('2026-12-23', 10)] }), quote('RR.L', 9.14, 9)); assert.deepEqual([w.value, w.change, w.cost], [109680, 1680, null], '(each comes from its buys, which core writes)');
});
test('something with no price is left out of the total and named, and is never worth nothing', () => {
  const acme = thing('Acme', { symbol: 'ACME', units: 10, each: 2, quoted: 'GBP' }), rr = thing('Rolls-Royce', { symbol: 'RR.L', units: 1, each: 5, quoted: 'GBP' });
  for (const more of [[], [quote('ACME', null, null)]]) { const w = valued([acme, rr], quotes(quote('RR.L', 9.14, 9), ...more), RATES, NOW); assert.deepEqual([w.value, w.left, w.lines.map((l) => l.value), w.cost], [914, ['Acme'], [null, 914], 500], 'and what it cost isn’t in the cost of the rest'); }
  const none = valued([acme], new Map(), RATES, NOW); assert.deepEqual([none.value, none.left, none.cost, none.change], [0, ['Acme'], null, 0]);
});
test('something there’s no such thing as is worth what they last said, if they said', () => {
  const by = new Map([['MYFUND', null]]), said = valued([thing('My fund', { symbol: 'MYFUND', units: 3, amount: 45000 })], by, RATES, NOW); assert.deepEqual([said.value, said.lines[0]!.written, said.left], [45000, true, []]);
  assert.deepEqual(valued([thing('My fund', { symbol: 'MYFUND', units: 3 })], by, RATES, NOW).left, ['My fund'], 'and never £0 when they didn’t');
});
test('something with a symbol that nobody’s said the worth of is named, not nought', () => {
  // (the first InFlite brings one it has had no price for as nought, and one written down without how many can't be worked out)
  for (const d of [{ symbol: 'RR.L' }, { symbol: 'my fund', units: 4 }]) { const w = valued([thing('Quiet', d)], quotes(quote('RR.L', 9.14, 9)), RATES, NOW); assert.deepEqual([w.value, w.left, w.lines[0]!.value], [0, ['Quiet'], null]); }
  assert.deepEqual(valued([thing('Gone bust', { units: 5 }), thing('Closed', { symbol: 'X', units: 5 }, { given: true })], new Map(), RATES, NOW).left, [], 'one by hand, or that a connection keeps, may well be worth nothing');
});
test('what it cost before it had buys says nothing of what it cost now', () => { const w = one(thing('Rolls-Royce', { symbol: 'RR.L', units: 15, cost: 4000, trades: [T('a', '2026-01-05', 10, 4), T('b', '2026-02-05', 5)] }), quote('RR.L', 9.14, 9)); assert.deepEqual([w.value, w.cost], [13710, null]); });
test('half a penny is rounded up, however the sum comes out inside', () => { for (const [price, value] of [[1.145, 115], [1.005, 101], [.725, 73]] as const) assert.equal(one(thing('One', { symbol: 'RR.L', units: 1, each: price, quoted: 'GBP' }), quote('RR.L', price, price)).value, value); });
test('a figure nobody could have is a slip, and never stops the rest from being added up', () => {
  const rr = thing('Rolls-Royce', { symbol: 'RR.L', units: 1, each: 5, quoted: 'GBP' }), q = quotes(quote('RR.L', 9.14, 9), quote('VOD.L', .72, .73)), slips: Partial<Money>[] = [{ units: 1e300 }, { units: 4e14 }, { units: 10, each: 1e200, quoted: 'GBP' }, { units: 1, trades: [T('a', '2026-12-23', 1e300, 1e9), T('b', '2026-12-23', -1e300, 1e9), T('c', '2026-12-23', 1, 1)] }, { units: 10, trades: [T('a', '2026-12-23', 10, 1e300)] }];
  for (const d of slips) { const w = valued([rr, thing('Slip', { symbol: 'VOD.L', ...d })], q, RATES, NOW); for (const n of [w.value, w.change, w.cost ?? 0, ...w.lines.map((l) => l.value ?? 0)]) assert.ok(Number.isSafeInteger(n), JSON.stringify([d, w.value, w.change, w.cost])); assert.ok(w.lines.every((l) => l.change === null || Number.isFinite(l.change))); }
  assert.deepEqual(valued([rr, thing('Slip', { amount: Number.MAX_SAFE_INTEGER })], q, RATES, NOW).left, ['Slip']);
  const past2 = past([flat('RR.L', [8, 8, 8, 8, 8, 8]), flat('VOD.L', [1, 1, 1, 1, 1, 1])]), r = through([{ ...rr, data: { ...rr.data, since: '2026-01-02' } }, thing('Slip', { symbol: 'VOD.L', units: 1e200, since: '2026-01-02' })], past2, WEEK); assert.deepEqual([r.points.at(-1)!.value, r.left], [800, [{ name: 'Slip', why: 'It comes to more than InFlite can add up' }]]);
});
test('what a connection says something’s worth is what it’s worth, whatever else goes by its symbol', () => {
  const w = valued([thing('Vodafone', { symbol: 'VOD', units: 10, amount: 720 }, { given: true })], quotes(quote('VOD', 11, 10, { currency: 'USD' })), RATES, NOW); assert.deepEqual([w.value, w.change, w.lines[0]!.change], [720, 0, null]);
});
test('dollars are told in pounds at the rate of the day, which is said; with no rate it’s left out and named', () => {
  const apple = thing('Apple', { symbol: 'AAPL', units: 2, each: 150, quoted: 'USD' }), q = quotes(quote('AAPL', 200, 202, { currency: 'USD', zone: 'America/New_York', time: at('2026-12-23T14:19:00Z') }), quote('RR.L', 9.14, 9));
  // 2 × 200 × 0.8 = 320; 2 × −2 × 0.8 = −3.20; 2 × 150 × 0.8 = 240
  const w = valued([apple], q, RATES, NOW); assert.deepEqual([w.value, w.change, w.cost, w.rates, w.lines[0]!.change, w.currency], [32000, -320, 24000, '2026-12-22', -.99, 'GBP']);
  const none = valued([apple, thing('Rolls-Royce', { symbol: 'RR.L', units: 1 })], q, kept<Rates>({ on: '', per: {} }, true), NOW); assert.deepEqual([none.value, none.left, none.rates, none.stale], [914, ['Apple'], null, false]);
});
test('a rate or a price that’s old says so', () => {
  const apple = thing('Apple', { symbol: 'AAPL', units: 2 }), q = quote('AAPL', 200, 202, { currency: 'USD' }); assert.equal(valued([apple], new Map([['AAPL', kept(q, true)]]), RATES, NOW).stale, true); assert.equal(valued([apple], quotes(q), kept(RATES.value, true), NOW).stale, true); assert.equal(valued([apple], quotes(q), RATES, NOW).stale, false);
});
test('what’s only written down is added up in its own currency, and with others in pounds', () => {
  const bond = thing('Bond', { amount: 90000, currency: 'EUR', cost: 80000 }), w = valued([bond], new Map(), kept<Rates>({ on: '', per: {} }, true), NOW); assert.deepEqual([w.value, w.currency, w.cost, w.rates], [90000, 'EUR', 80000, null], 'no rate’s needed');
  const both = valued([bond, thing('World fund', { amount: 120000 })], new Map(), RATES, NOW); assert.deepEqual([both.value, both.currency, both.cost, both.rates], [196500, 'GBP', null, '2026-12-22'], '900 × 0.85 and 1200; what the fund cost isn’t known');
  assert.equal(valued([thing('World fund', { amount: 120000 }), thing('Rolls-Royce', { symbol: 'RR.L', units: 1 })], quotes(quote('RR.L', 9.14, 9)), RATES, NOW).rates, null, 'pounds beside pounds need no rate, so none’s said'); assert.equal(minorOf('JPY'), 1); assert.equal(valued([thing('Yen', { amount: 10000, currency: 'JPY' }), thing('World fund', { amount: 100 })], new Map(), RATES, NOW).value, 5100, '10,000 yen, which has nothing smaller, is £50');
});
test('something all sold isn’t held, and nothing held comes to nothing', () => {
  const w = valued([thing('Gone', { symbol: 'RR.L', units: 0, trades: [T('a', '2026-01-05', 5, 1), T('b', '2026-02-05', -5, 2)] })], quotes(quote('RR.L', 9.14, 9)), RATES, NOW); assert.deepEqual([w.lines, w.value, w.left], [[], 0, []]);
});
test('the market shut, not yet open, half open or on a bank holiday: only what’s traded today has changed today', () => {
  const rr = thing('Rolls-Royce', { symbol: 'RR.L', units: 100 }), us = thing('Apple', { symbol: 'AAPL', units: 1 }), q = (time: string) => quote('RR.L', 9.14, 9, { time: at(time) }), change = (t: Quote, now: string) => { const w = one(rr, t, at(now)); return [w.change, w.lines[0]!.change]; };
  assert.deepEqual(change(q('2026-12-23T16:35:00Z'), '2026-12-23T22:00:00Z'), [1400, 1.56], 'that evening, shut: still today’s'); assert.deepEqual(change(q('2026-12-23T16:35:00Z'), '2026-12-24T07:30:00Z'), [0, 0], 'the next morning, before it opens');
  assert.deepEqual(change(q('2026-12-24T12:35:00Z'), '2026-12-25T11:00:00Z'), [0, 0], 'Christmas Day'); assert.deepEqual(change(q('2026-12-18T16:35:00Z'), '2026-12-19T11:00:00Z'), [0, 0], 'a Saturday');
  const w = valued([rr, us], quotes(q('2026-12-22T16:35:00Z'), quote('AAPL', 210, 200, { currency: 'USD', zone: 'America/New_York', time: at('2026-12-23T14:19:00Z') })), RATES, NOW); assert.equal(w.change, 800, 'New York’s day alone, 10 × 0.8, when London’s is a holiday');
  assert.equal(one(us, quote('AAPL', 210, 200, { zone: 'America/New_York', time: at('2026-12-23T20:59:00Z') }), at('2026-12-24T02:00:00Z')).change, 1000, 'two in the morning in London is still the same day in New York');
  assert.deepEqual([one(rr, quote('RR.L', 9.14, null)).change, one(rr, quote('RR.L', 9.14, null)).lines[0]!.change], [0, null], 'with no last close there’s no change to tell');
});
test('a symbol however it was typed, and nothing else', () => { assert.equal(symbolOf({ symbol: ' rr.l ' }), 'RR.L'); for (const symbol of ['', 'A B', '../x', 'x'.repeat(21), undefined]) assert.equal(symbolOf({ symbol }), null); });

/* ---- days gone by ---- */
const chart = (symbol: string, points: [string, number][], o: Partial<Chart> = {}): Chart => ({ ...quote(symbol, points.at(-1)![1], null), range: 'month', points: points.map(([d, price]) => ({ at: at(`${d}T16:30:00Z`), price })), ...o });
const past = (charts: (Chart | [string, null])[], o: { quotes?: Quote[]; pairs?: [string, Chart][]; rates?: Kept<Rates> } = {}): Past => ({ charts: new Map(charts.map((c) => Array.isArray(c) ? c : [c.symbol, kept(c)])), pairs: new Map((o.pairs ?? []).map(([k, c]) => [k, kept(c)])), quotes: quotes(...o.quotes ?? []), rates: o.rates ?? RATES });
const WEEK = ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23'], flat = (symbol: string, prices: number[], o: Partial<Chart> = {}) => chart(symbol, WEEK.map((d, i) => [d, prices[i]!]), o);
test('the days of a line are London’s weekdays, and for five years its Fridays, up to the last there’s been', () => {
  assert.deepEqual(daysOf('week', '2026-12-23'), WEEK); assert.deepEqual(daysOf('week', '2026-12-26').at(-1), '2026-12-25', 'a Saturday has Friday’s'); assert.equal(daysOf('month', '2026-03-31')[0], '2026-03-02', 'the last of February was a Saturday, so it starts on the Monday'); assert.deepEqual([daysOf('month', '2026-01-15')[0], daysOf('year', '2026-12-23')[0]], ['2025-12-15', '2025-12-23']);
  const five = daysOf('five', '2026-12-23'); assert.deepEqual([five[0], five.at(-2), five.at(-1)], ['2021-12-24', '2026-12-18', '2026-12-23']); assert.ok(five.length < 270);
});
test('a past day uses what was held then, across a split', () => {
  // 12 bought, 10 for 1 on the 18th, 20 sold on the 22nd. The source's old prices are as today's shares
  const t = thing('Rolls-Royce', { symbol: 'RR.L', units: 100, quoted: 'GBP', trades: [T('a', '2026-12-17', 12, 80), split('2026-12-18', 10), T('b', '2026-12-22', -20, 9)] }), r = through([t], past([flat('RR.L', [8, 8.1, 8.2, 8.5, 9, 9.1])], { quotes: [quote('RR.L', 9.14, 9)] }), WEEK);
  assert.deepEqual(r.points, [{ on: '2026-12-17', value: 97200, cost: 96000 }, { on: '2026-12-18', value: 98400, cost: 96000 }, { on: '2026-12-21', value: 102000, cost: 96000 }, { on: '2026-12-22', value: 90000, cost: 80000 }, { on: '2026-12-23', value: 91400, cost: 80000 }], 'it starts when there was something, and ends at the price now'); assert.deepEqual([r.left, r.stale], [[], false]);
});
test('what’s held is there from the end of the day it was bought, and what’s sold gone from the end of the day it went', () => {
  const p = past([flat('RR.L', [8, 8, 8, 8, 8, 8])]), of = (d: Partial<Money>) => through([thing('Rolls-Royce', { symbol: 'RR.L', ...d })], p, WEEK).points.map((x) => [x.on.slice(8), x.value]); assert.deepEqual(of({ units: 1, since: '2026-12-22' }), [['22', 800], ['23', 800]]); assert.deepEqual(of({ units: 0, trades: [T('a', '2026-12-18', 1, 8), T('b', '2026-12-22', -1, 8)] }), [['18', 800], ['21', 800], ['22', 0], ['23', 0]]);
});
test('a split nobody’s said happened leaves how many there were as it is now, as the total has it', () => {
  const t = thing('Rolls-Royce', { symbol: 'RR.L', units: 12, trades: [T('a', '2026-12-01', 12, 80)] }); assert.deepEqual(through([t], past([flat('RR.L', [8, 8, 8, 8, 8, 8])]), WEEK).points.map((p) => p.value), Array(6).fill(9600));
});
test('a price is carried over a day its market’s shut, for a week at most', () => {
  const on = closes(chart('RR.L', [['2026-12-10', 8], ['2026-12-18', 9]], { before: 7.5 }), { at: NOW, price: 9.14 }); assert.deepEqual(['2026-12-02', '2026-12-05', '2026-12-10', '2026-12-17', '2026-12-18', '2026-12-22', '2026-12-23'].map(on), [null, 7.5, 8, 8, 9, 9, 9.14]);
  const t = thing('Stopped', { symbol: 'RR.L', units: 1, since: '2026-01-02', each: 1, quoted: 'GBP' }), r = through([t], past([chart('RR.L', [['2026-12-01', 8], ['2026-12-11', 9]])]), WEEK); assert.deepEqual([r.points, r.left], [[], [{ name: 'Stopped', why: 'Its prices don’t cover all the days it’s been held' }]]);
  assert.equal(through([{ ...t, data: { ...t.data, units: 0, trades: [T('a', '2026-11-02', 1, 1), T('b', '2026-11-30', -1, 2)] } }], past([]), WEEK).left.length, 0, 'sold before it starts, so it needn’t be said');
  assert.equal(through([thing('Gone', { symbol: 'my fund', units: 0, trades: [T('a', '2026-11-02', 1, 1), T('b', '2026-11-30', -1, 2)] })], past([]), WEEK).left.length, 0, 'nor something sold that never had a price');
});
test('what can’t be drawn back is left off and named, with why', () => {
  const r = through([thing('No day', { symbol: 'RR.L', units: 5 }), thing('By hand', { amount: 500 }), thing('Broker’s', { symbol: 'X', units: 1, amount: 9 }, { given: true }), thing('Quiet', { symbol: 'Q', units: 1, since: '2026-01-02' }), thing('Unknown', { symbol: 'U', units: 1, since: '2026-01-02' }), thing('Dollars', { symbol: 'D', units: 1, since: '2026-01-02' }), thing('Fine', { symbol: 'RR.L', units: 1, since: '2026-01-02' })], past([flat('RR.L', [8, 8, 8, 8, 8, 8]), ['U', null], flat('D', [1, 1, 1, 1, 1, 1], { currency: 'USD' })]), WEEK);
  assert.deepEqual(r.left, [{ name: 'No day', why: 'Nothing says when it was bought' }, { name: 'By hand', why: 'There’s only what you last wrote down for it' }, { name: 'Broker’s', why: 'Your connection only says what it’s worth now' }, { name: 'Quiet', why: 'There are no prices for it just now' }, { name: 'Unknown', why: 'InFlite has no prices for it' }, { name: 'Dollars', why: 'There’s no exchange rate for some of those days' }]);
  assert.deepEqual([r.points.length, r.points[0]], [6, { on: WEEK[0], value: 800, cost: null }], 'what the rest cost isn’t known, so no day says');
});
test('dollars go by each day’s rate, today by today’s, and what they cost by today’s all along', () => {
  const t = thing('Apple', { symbol: 'AAPL', units: 2, each: 150, quoted: 'USD', since: '2026-12-01' }), dollar = flat('USDGBP=X', [.7, .7, .7, .75, .75, .79], { currency: 'GBP', kind: 'currency' }), r = through([t], past([flat('AAPL', [200, 200, 200, 200, 200, 200], { currency: 'USD', zone: 'America/New_York' })], { pairs: [['USD', dollar]] }), WEEK);
  assert.deepEqual(r.points.map((p) => p.value), [28000, 28000, 28000, 30000, 30000, 32000]); assert.ok(r.points.every((p) => p.cost === 24000)); assert.equal(r.stale, false);
  const old = (pair: boolean, rates: boolean) => through([t], { ...past([flat('AAPL', Array<number>(6).fill(200), { currency: 'USD' })], { rates: kept(RATES.value, rates) }), pairs: new Map([['USD', kept(dollar, pair)]]) }, WEEK).stale; assert.deepEqual([old(true, false), old(false, true)], [true, true], 'and says so when either is old');
});

/* ---- beside a market ---- */
const none = (...all: string[]) => new Map(all.map((s) => [s, kept<History>({ divs: [], splits: [] })])), FTSE = { symbol: 'ISF.L', name: 'FTSE 100' };
test('putting in £1,000 isn’t a rise, nor taking it out a fall', () => {
  // up 10% on the 18th and 5% on the 22nd: 15.5% in all, however much was in
  const prices = [10, 10, 11, 11, 11.55, 11.55], p = past([flat('RR.L', prices), flat('ISF.L', [5, 5, 5, 5, 5, 5.5])]), of = (...trades: Trade[]) => { const t = through([thing('Rolls-Royce', { symbol: 'RR.L', units: 1, trades })], p, WEEK); return against(t, FTSE, p, none('RR.L', 'ISF.L'))!; };
  for (const trades of [[T('a', '2026-12-01', 100, 9)], [T('a', '2026-12-01', 100, 9), T('b', '2026-12-21', 1000, 11)], [T('a', '2026-12-01', 100, 9), T('b', '2026-12-21', 1000), T('c', '2026-12-22', -900, 11.55)], [T('a', '2026-12-01', 100, 9), T('b', '2026-12-21', 1000, 1100)]]) assert.deepEqual(of(...trades), { name: 'FTSE 100', yours: [0, 0, 10, 10, 15.5, 15.5], theirs: [0, 0, 0, 0, 0, 10] });
});
test('a sale of more than there was, which two devices can make between them, isn’t a rise', () => {
  const p = past([flat('RR.L', [10, 10, 10, 10, 11, 11]), flat('ISF.L', [5, 5, 5, 5, 5, 5])]), t = through([thing('Rolls-Royce', { symbol: 'RR.L', units: 5, trades: [T('a', '2026-12-01', 10, 9), T('b', '2026-12-17', -40, 10), T('c', '2026-12-18', 5, 10)] })], p, WEEK); assert.deepEqual(against(t, FTSE, p, none('RR.L', 'ISF.L'))!.yours, [0, 0, 0, 0, 10, 10]);
});
test('a split is no money put in, and what a sale made is counted, whichever was first', () => {
  const p = past([flat('RR.L', [10, 10, 11, 11, 11, 11]), flat('ISF.L', [5, 5, 5, 5, 5, 5])]), t = through([thing('Rolls-Royce', { symbol: 'RR.L', units: 50, trades: [T('a', '2026-12-01', 10, 90), T('b', '2026-12-18', -5, 110), split('2026-12-21', 10)] })], p, WEEK); assert.deepEqual([t.points.map((x) => x.value), against(t, FTSE, p, none('RR.L', 'ISF.L'))!.yours], [[100000, 100000, 55000, 55000, 55000, 55000], [0, 0, 10, 10, 10, 10]]);
});
test('both count their dividends, on what was held the day before', () => {
  const p = past([flat('RR.L', [10, 10, 10, 10, 10, 10]), flat('ISF.L', [5, 5, 5, 5, 5, 5])]), t = through([thing('Rolls-Royce', { symbol: 'RR.L', units: 200, trades: [T('a', '2026-12-01', 100, 9), T('b', '2026-12-18', 100, 10)] })], p, WEEK), divs = (on: string, amount: number) => kept<History>({ divs: [{ on, amount }], splits: [] });
  // 100 × 0.50 on 100 × 10 and the 100 × 10 put in that day; then 200 × 0.50 on 2,000
  assert.deepEqual(against(t, FTSE, p, new Map([['RR.L', divs('2026-12-18', .5)], ['ISF.L', divs('2026-12-22', .1)]])), { name: 'FTSE 100', yours: [0, 0, 2.5, 2.5, 2.5, 2.5], theirs: [0, 0, 0, 0, 2, 2] }); assert.deepEqual(against(t, FTSE, p, new Map([['RR.L', divs('2026-12-22', .5)], ['ISF.L', null]]))!.yours.at(-1), 5);
  assert.equal(against(t, FTSE, p, none('ISF.L')), null, 'without the dividends of one of them, it can’t be said'); assert.equal(against(t, FTSE, past([flat('RR.L', [1, 1, 1, 1, 1, 1])]), none('RR.L', 'ISF.L')), null, 'nor without the market’s prices');
});
test('a dividend in dollars is counted in pounds, as what it’s on is', () => {
  const dollar = flat('USDGBP=X', [.8, .8, .8, .8, .8, .8], { currency: 'GBP', kind: 'currency' }), p = past([flat('AAPL', [10, 10, 10, 10, 10, 10], { currency: 'USD' }), flat('ISF.L', [5, 5, 5, 5, 5, 5])], { pairs: [['USD', dollar]] }), t = through([thing('Apple', { symbol: 'AAPL', units: 3, since: '2026-12-01' })], p, WEEK);
  assert.equal(against(t, FTSE, p, new Map([['AAPL', kept<History>({ divs: [{ on: '2026-12-18', amount: .5 }], splits: [] })], ['ISF.L', null]]))!.yours.at(-1), 5);
});
test('sold, waited, and bought again: the days with nothing in change nothing', () => {
  const p = past([flat('RR.L', [10, 11, 20, 20, 22, 22]), flat('ISF.L', [5, 5, 5, 5, 5, 5])]), t = through([thing('Rolls-Royce', { symbol: 'RR.L', units: 5, trades: [T('a', '2026-12-01', 10, 9), T('b', '2026-12-17', -10, 11), T('c', '2026-12-21', 5, 20)] })], p, WEEK); assert.deepEqual(t.points.map((x) => x.value), [10000, 0, 0, 10000, 11000, 11000]); assert.deepEqual(against(t, FTSE, p, none('RR.L', 'ISF.L'))!.yours, [0, 10, 10, 10, 21, 21]);
});
test('with nothing to draw there’s nothing to set beside anything', () => { const p = past([flat('ISF.L', [5, 5, 5, 5, 5, 5])]); assert.equal(against(through([], p, WEEK), FTSE, p, none('ISF.L')), null); });
