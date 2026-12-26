// Dividends, as someone's asked for: whose, in what money, in which tax year, and what's said when prices can't say.
import test from 'node:test'; import assert from 'node:assert/strict';
import { routes, type Actor, type NewItem } from '@inflite/contract';
import { tester, testActor } from '@inflite/server/testing.ts';
import { market } from '../../../tools/older/prices.mjs';
import type { Env } from '../src/env.ts';
import type { History, Kept, Prices, Quote } from '../src/prices/index.ts';
import { handlers } from '../src/handlers.ts';
import { incomeOf } from '../src/views/income-view.ts';
import { ada, add, ctx, envWith, maya, online, shared, tom } from './scene.ts';

const NOW = '2026-12-23T10:00:00Z', kept = <T>(value: T, stale = false): Kept<T> => ({ value, at: Date.parse(NOW), stale });
/** What one pays: [day, a share], and what it's sold for, in what. */
interface Pays { divs?: [string, number][]; splits?: History['splits']; price?: number | null; currency?: string; /** its history isn't answering */ silent?: boolean; /** nor its price */ unpriced?: boolean; old?: boolean; oldPrice?: boolean }
/** Stands where prices do: whatever isn't here is no such thing. */
function pretend(all: Record<string, Pays | null>, per: Record<string, number> = {}, old = false): Prices & { asked: string[][] } {
  const asked: string[][] = [], many = <T>(symbols: readonly string[], one: (p: Pays, s: string) => Kept<T> | undefined) => { asked.push([...symbols]); return Promise.resolve(new Map(symbols.flatMap((s): [string, Kept<T> | null][] => { const p = all[s]; if (!p) return [[s, null]]; const v = one(p, s); return v ? [[s, v]] : []; }))); }, never = () => { throw new Error('not asked for'); };
  return { asked, credit: 'Pretend', news: false, chart: never, history: never, find: never, stories: never, named: never, charts: never,
    lately: async () => new Map(),
    histories: (s) => many(s, (p) => p.silent ? undefined : kept<History>({ divs: (p.divs ?? []).map(([on, amount]) => ({ on, amount })), splits: p.splits ?? [] }, p.old)),
    quotes: (s) => many(s, (p, symbol) => p.unpriced ? undefined : kept<Quote>({ symbol, name: symbol, kind: 'share', currency: p.currency ?? 'GBP', where: 'London', zone: 'Europe/London', price: p.price === undefined ? 10 : p.price, before: 10, time: Date.parse(NOW), day: null, year: null, hours: null }, p.oldPrice)),
    rates: (which) => { asked.push(['rates', ...which ?? []]); return Promise.resolve(kept({ on: '2026-12-22', per: { GBP: 1, ...per } }, old)); } };
}
/** Asks as the front door does: what comes back is checked against the contract. */
async function income(env: Env, who: Actor, prices: Prices, year?: number, now: string = NOW) { const r = await incomeOf(ctx(env, who, now), () => prices, year); routes['money.income'].output.parse(JSON.parse(JSON.stringify(r))); return r; }
const holding = (title: string, data: object, more: object = {}): NewItem => ({ type: 'money', title, data: { kind: 'holding', amount: 0, currency: 'GBP', ...data }, ...more } as NewItem), buy = (on: string, units: number, price = 5) => ({ id: `t-${on}`, on, units, price });
const HALVES: [string, number][] = [['2024-03-10', .1], ['2024-09-10', .1], ['2025-03-10', .1], ['2025-09-10', .2], ['2026-03-10', .1], ['2026-09-10', .2]];

test('nobody with nothing is asked about, and nothing is an answer', async () => {
  const env = envWith(); await add(env, ada, holding('Something followed', { kind: 'watch', symbol: 'ACME.L' })); const r = await incomeOf(ctx(env, ada, NOW), () => { throw new Error('asked'); });
  assert.deepEqual(r, { got: [], coming: [], payers: [], year: { name: '2026–27', from: '2026-04-06', to: '2027-04-05', inside: 0, outside: 0, allowance: 50000 }, years: [], growth: null, stale: false, left: [], undated: [] });
});
test('what’s been paid, what’s coming, and what each pays on what it’s worth and on what it cost', async () => {
  const env = envWith(), { id } = await add(env, ada, holding('Acme', { symbol: 'acme.l ', trades: [buy('2025-06-01', 100)] })), r = await income(env, ada, pretend({ 'ACME.L': { divs: HALVES } }));
  assert.deepEqual(r.got.map((g) => [g.on, g.each, g.units, g.amount, g.special]), [['2026-09-10', .2, 100, 2000, false], ['2026-03-10', .1, 100, 1000, false], ['2025-09-10', .2, 100, 2000, false]], 'the newest first, and none from before it was theirs');
  assert.deepEqual(r.coming, [{ item: id, title: 'Acme', own: true, on: '2027-03-10', each: .1, units: 100, amount: 1000, special: false, sure: false }, { item: id, title: 'Acme', own: true, on: '2027-09-10', each: .2, units: 100, amount: 2000, special: false, sure: false }]);
  assert.deepEqual(r.payers.map((p) => [p.item, p.year, p.yield, p.onCost]), [[id, 3000, 3, 6]]); assert.deepEqual([r.years, r.stale, r.left], [[2026, 2025], false, []]); assert.equal(r.year.outside, 2000, '10 March was last year’s');
});
test('inside an ISA or a pension is one thing, and outside is another; nothing said is outside', async () => {
  const env = envWith(); for (const [i, held] of ['isa', 'sipp', 'gia', undefined].entries()) await add(env, ada, holding(`H${i}`, { symbol: 'ACME.L', since: '2026-05-01', units: 10 * 2 ** i, ...(held ? { held } : {}) }));
  const p = pretend({ 'ACME.L': { divs: HALVES } }), r = await income(env, ada, p); assert.deepEqual([r.year.inside, r.year.outside], [600, 2400]); assert.deepEqual(r.got.map((g) => g.held).sort(), ['gia', 'isa', 'sipp', undefined]); assert.deepEqual(p.asked, [['ACME.L'], ['ACME.L']], 'four of one thing are one question');
});
test('5 and 6 April are London’s, from a phone in Auckland too', async () => {
  const env = envWith(), far = { ...ada, zone: 'Pacific/Auckland' }, p = pretend({ 'ACME.L': { divs: [['2026-04-05', 1], ['2026-04-06', 2]] } }); await add(env, ada, holding('Acme', { symbol: 'ACME.L', since: '2020-01-01', units: 1 }));
  const at = async (now: string, y?: number) => { const { year } = await income(env, far, p, y, now); return [year.name, year.outside]; };
  assert.deepEqual(await at('2026-04-05T22:59:00Z'), ['2025–26', 100], 'a minute to midnight in London, and 11 in the morning of the 6th there'); assert.deepEqual(await at('2026-04-05T23:00:00Z'), ['2026–27', 200]); assert.deepEqual(await at(NOW, 2025), ['2025–26', 100]);
});
test('a tax year asked for by itself gives only what’s in it, and its own allowance', async () => {
  const env = envWith(); await add(env, ada, holding('Acme', { symbol: 'ACME.L', since: '2020-01-01', units: 100 })); const p = pretend({ 'ACME.L': { divs: HALVES } });
  const last = await income(env, ada, p, 2023), now = await income(env, ada, p, 2026), next = await income(env, ada, p, 2027);
  assert.deepEqual([last.got.map((g) => g.on), last.coming, last.year.allowance, last.years], [['2024-03-10'], [], 100000, [2026, 2025, 2024, 2023]]); assert.deepEqual([now.got.map((g) => g.on), now.coming.map((g) => g.on)], [['2026-09-10'], ['2027-03-10']], 'and what may still come before 5 April');
  assert.deepEqual([next.got, next.coming.map((g) => g.on), next.year.allowance, next.payers.length], [[], ['2027-09-10'], null, 1], 'a year whose allowance isn’t known here has none, and not last year’s');
});
test('dollars are pounds at today’s rate, in what’s paid and in what it cost', async () => {
  const env = envWith(); await add(env, ada, holding('Acme Inc', { symbol: 'ACME', trades: [buy('2026-01-01', 10, 40)] })); await add(env, ada, holding('Bolt Inc', { symbol: 'BOLT', units: 10, since: '2026-01-01', cost: 16000 })); const divs: [string, number][] = [['2026-06-01', 1]];
  const p = pretend({ ACME: { divs, currency: 'USD', price: 50 }, BOLT: { divs, currency: 'USD', price: 50 } }, { USD: .8 }), r = await income(env, ada, p); assert.deepEqual(r.got.map((g) => [g.each, g.amount]), [[1, 800], [1, 800]]); assert.deepEqual(r.payers.map((x) => [x.yield, x.onCost]), [[2, 2.5], [2, 5]], '£160 for ten of them is $20 each'); assert.deepEqual(p.asked[2], ['rates', 'USD']);
});
test('a currency nobody knows the worth of, and one with no such symbol or none, are left out and named; the rest is right', async () => {
  const env = envWith(), one = { since: '2026-01-01', units: 10 }; await add(env, ada, holding('Acme', { symbol: 'ACME.L', ...one })); await add(env, ada, holding('Bolt', { symbol: 'BOLT', ...one })); await add(env, ada, holding('Cog', { symbol: 'NOSUCH', ...one })); await add(env, ada, holding('Dell Farm', one)); await add(env, ada, holding('Elm', { symbol: 'not a symbol', ...one })); await add(env, ada, holding('Fen', { symbol: 'FEN.L', ...one }));
  const p = pretend({ 'ACME.L': { divs: HALVES }, BOLT: { divs: HALVES, currency: 'XYZ' }, 'FEN.L': {} }), r = await income(env, ada, p); assert.deepEqual(r.left, ['Bolt', 'Cog', 'Dell Farm', 'Elm']); assert.deepEqual([...new Set(r.got.map((g) => g.title))], ['Acme']); assert.equal(r.stale, false); assert.deepEqual(p.asked[0], ['ACME.L', 'BOLT', 'NOSUCH', 'FEN.L'], 'what can’t be a symbol is never sent');
  const quiet = await income(env, ada, pretend({ 'ACME.L': { divs: HALVES }, BOLT: { divs: HALVES, currency: 'USD' } }, {}, true)); assert.ok(quiet.left.includes('Bolt') && quiet.stale, 'nor does it look settled when it’s the rates that aren’t answering');
});
test('one that isn’t answering is named and the rest is given; none of them answering is said, and never nought', async () => {
  const env = envWith(), one = { since: '2026-01-01', units: 10 }; await add(env, ada, holding('Acme', { symbol: 'ACME.L', ...one })); await add(env, ada, holding('Bolt', { symbol: 'BOLT.L', ...one }));
  const r = await income(env, ada, pretend({ 'ACME.L': { divs: HALVES }, 'BOLT.L': { silent: true } })); assert.deepEqual([r.left, r.stale, r.payers.length], [['Bolt'], true, 1]);
  await assert.rejects(income(env, ada, pretend({ 'ACME.L': { silent: true }, 'BOLT.L': { silent: true } })), (e: { code?: string; message?: string }) => e.code === 'source_down' && e.message === 'Prices aren’t answering. Try again in a few minutes.');
  assert.equal((await income(env, ada, pretend({ 'ACME.L': { divs: HALVES, old: true }, 'BOLT.L': {} }))).stale, true, 'an old answer says it is'); assert.equal((await income(env, ada, pretend({ 'ACME.L': { divs: HALVES, oldPrice: true }, 'BOLT.L': {} }))).stale, true, 'and so does what one pays on an old price');
});
test('with no price just now, what it pays is still known if someone’s said what it’s sold in, and its yield isn’t', async () => {
  const env = envWith(), one = { since: '2026-01-01', units: 10 }; await add(env, ada, holding('Acme', { symbol: 'ACME.L', quoted: 'GBP', each: 2, ...one })); await add(env, ada, holding('Bolt', { symbol: 'BOLT', ...one }));
  const r = await income(env, ada, pretend({ 'ACME.L': { divs: HALVES, unpriced: true }, BOLT: { divs: HALVES, unpriced: true } })); assert.deepEqual(r.payers.map((p) => [p.title, p.year, p.yield, p.onCost]), [['Acme', 300, null, 15]]); assert.deepEqual([r.left, r.stale], [['Bolt'], true], 'and nobody guesses which currency');
  assert.equal((await income(env, ada, pretend({ 'ACME.L': { divs: HALVES, price: null }, BOLT: {} }))).payers[0]!.yield, null);
});
test('sold ones are in what was paid, and not in what’s coming; a one-off isn’t to come again', async () => {
  const env = envWith(); await add(env, ada, holding('Acme', { symbol: 'ACME.L', trades: [buy('2026-01-01', 100), buy('2026-06-01', -100)] })); await add(env, ada, holding('Bolt', { symbol: 'BOLT.L', since: '2025-01-01', units: 10 })); await add(env, ada, holding('Nothing', { symbol: 'GONE.L', units: 0 }));
  const p = pretend({ 'ACME.L': { divs: HALVES }, 'BOLT.L': { divs: [...HALVES, ['2026-05-14', 3]] } }), r = await income(env, ada, p); assert.deepEqual(r.got.filter((g) => g.title === 'Acme').map((g) => g.on), ['2026-03-10']); assert.deepEqual([...new Set(r.coming.map((x) => x.title))], ['Bolt']); assert.deepEqual(r.got.filter((g) => g.special).map((g) => [g.on, g.amount]), [['2026-05-14', 3000]]);
  assert.equal(r.payers[0]!.year, 300); assert.deepEqual(p.asked[0], ['BOLT.L', 'ACME.L'], 'what’s held is asked about before what’s sold, and what was never anything isn’t');
});
test('one that’s been removed isn’t counted, or asked about', async () => {
  const env = envWith(), { id } = await add(env, ada, holding('Acme', { symbol: 'ACME.L', units: 10, since: '2020-01-01' })); await env.DB.prepare('UPDATE items SET deleted = 1 WHERE id = ?1').bind(id).run(); const p = pretend({ 'ACME.L': { divs: HALVES } }), r = await income(env, ada, p); assert.deepEqual([r.got, r.payers, r.left, p.asked], [[], [], [], []]);
});
test('something held with no day has nothing paid that anyone can count, which is said, and still has what’s coming', async () => {
  const env = envWith(); await add(env, ada, holding('Acme', { symbol: 'ACME.L', units: 10 })); const r = await income(env, ada, pretend({ 'ACME.L': { divs: HALVES } })); assert.deepEqual([r.got, r.years, r.coming.length, r.left, r.undated], [[], [], 2, [], ['Acme']]);
  await add(env, ada, holding('Bolt', { symbol: 'BOLT.L', units: 10, since: '2026-05-01' })); await add(env, ada, holding('Cog', { symbol: 'COG.L', units: 10 })); assert.deepEqual((await income(env, ada, pretend({ 'ACME.L': { divs: HALVES }, 'BOLT.L': { divs: HALVES }, 'COG.L': {} }))).undated, ['Acme'], 'one that has paid nothing isn’t missing anything');
});
test('everyone sees what they may, their own first, and nobody’s tax is anyone else’s', async () => {
  const env = envWith(), one = { since: '2026-05-01', units: 10 }, guest = testActor({ account: 'acc_maya', name: 'Maya', role: 'guest' }); await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [tom, 'edit'], [maya, 'view']]);
  await add(env, tom, holding('A shared one', { symbol: 'SHARED.L', ...one }, { space: 'spc_home' })); await add(env, tom, holding('Tom’s own', { symbol: 'TOMS.L', ...one })); await add(env, ada, holding('Mine', { symbol: 'MINE.L', ...one }));
  const all = { 'SHARED.L': { divs: HALVES }, 'TOMS.L': { divs: HALVES }, 'MINE.L': { divs: HALVES } }, p = pretend(all), r = await income(env, ada, p); assert.deepEqual(r.got.map((g) => g.title).sort(), ['A shared one', 'Mine']); assert.deepEqual(p.asked[0], ['MINE.L', 'SHARED.L']); assert.deepEqual([r.year.outside, r.payers.length], [200, 2]);
  await add(env, ada, holding('In hers', { symbol: 'MINE.L', held: 'isa', ...one })); const of = await income(env, ada, pretend(all)), inYear = of.got.filter((g) => g.own && g.on >= of.year.from && g.on <= of.year.to); assert.deepEqual([of.year.inside, of.year.outside], [200, 200]); assert.equal(inYear.reduce((n, g) => n + g.amount, 0), of.year.inside + of.year.outside, 'which are hers is said, so that what’s listed can be added up');
  for (const rows of [of.got, of.coming, of.payers]) assert.deepEqual([...new Set(rows.map((x) => `${x.title}: ${x.own}`))].sort(), ['A shared one: false', 'In hers: true', 'Mine: true']);
  assert.equal((await income(env, tom, pretend(all))).year.outside, 400); assert.deepEqual((await income(env, guest, pretend(all))).got.map((g) => g.title), ['A shared one']); assert.deepEqual((await income(env, testActor({ account: 'acc_zed' }), pretend(all))).got, []);
});
test('what it cost comes from the buys when there are any, and from nothing older: a buy with no price is a cost nobody knows', async () => {
  const env = envWith(), day = '2026-01-01'; await add(env, ada, holding('Acme', { symbol: 'ACME.L', cost: 5000, trades: [{ id: 'a', on: day, units: 100 }] })); await add(env, ada, holding('Bolt', { symbol: 'BOLT', quoted: 'GBP', units: 10, since: day, each: 40 })); const r = await income(env, ada, pretend({ 'ACME.L': { divs: HALVES }, BOLT: { divs: HALVES, currency: 'USD' } }, { USD: .5 }));
  assert.deepEqual(r.payers.map((p) => [p.title, p.onCost]), [['Acme', null], ['Bolt', .38]], 'and what each cost is in the currency it was said in, whatever it’s sold in now');
  const other = envWith(), p = pretend({ 'ACME.L': { divs: HALVES } }, { USD: .5, EUR: .8 }); await add(other, ada, holding('Acme', { symbol: 'ACME.L', quoted: 'USD', units: 10, since: day, each: 40 })); await add(other, ada, holding('Acme again', { symbol: 'ACME.L', currency: 'EUR', units: 10, since: day, cost: 1000 })); assert.deepEqual((await income(other, ada, p)).payers.map((x) => x.onCost), [1.5, 37.5]); assert.deepEqual(p.asked[2]!.sort(), ['EUR', 'USD', 'rates'], 'so its rate is asked for too');
});
test('something held that doesn’t say how many is named, and so is a number nobody could have; the rest is right', async () => {
  const env = envWith(); await add(env, ada, holding('Acme', { symbol: 'ACME.L', units: 10, since: '2026-01-01' })); await add(env, ada, holding('Bolt', { symbol: 'BOLT.L', amount: 90000 })); await add(env, ada, holding('Premium Bonds', { units: 0, amount: 500000 })); await add(env, ada, holding('Vast', { symbol: 'ACME.L', units: 1e17, since: '2026-01-01' }));
  const r = await income(env, ada, pretend({ 'ACME.L': { divs: HALVES }, 'BOLT.L': { divs: HALVES } })); assert.deepEqual([r.left.sort(), r.payers.map((p) => p.title), r.year.outside], [['Bolt', 'Premium Bonds', 'Vast'], ['Acme'], 200]);
});
test('the biggest payer is first, and what’s paid on one day is by name; yen have no hundredths, half a penny goes up, and pounds by an old rate say so', async () => {
  const env = envWith(), one = { since: '2026-01-01' }, day: [string, number][] = [['2026-06-01', .145]]; await add(env, ada, holding('Bolt', { symbol: 'B.L', units: 1, ...one })); await add(env, ada, holding('Acme', { symbol: 'A.L', units: 2, ...one })); await add(env, ada, holding('Cog', { symbol: 'C.T', units: 10, cost: 2000, currency: 'JPY', ...one }));
  const all = { 'A.L': { divs: day }, 'B.L': { divs: day }, 'C.T': { divs: [['2026-06-01', 20]] as [string, number][], currency: 'JPY' } }, r = await income(env, ada, pretend(all, { JPY: .005 })); assert.deepEqual(r.payers.map((p) => [p.title, p.year, p.onCost]), [['Cog', 100, 10], ['Acme', 29, null], ['Bolt', 15, null]]); assert.deepEqual([r.got.map((g) => g.title), r.coming.map((g) => g.title), r.stale], [['Acme', 'Bolt', 'Cog'], ['Acme', 'Bolt', 'Cog'], false]);
  assert.equal((await income(env, ada, pretend(all, { JPY: .005 }, true))).stale, true);
});
test('nothing to show because prices aren’t answering is said, whatever else is held that never pays; and no price is an old answer', async () => {
  const env = envWith(), one = { since: '2026-01-01', units: 10 }; await add(env, ada, holding('Acme', { symbol: 'ACME.L', quoted: 'GBP', ...one })); await add(env, ada, holding('Bitcoin', { symbol: 'BTC-USD', ...one }));
  await assert.rejects(income(env, ada, pretend({ 'ACME.L': { silent: true }, 'BTC-USD': {} })), { code: 'source_down' }); const r = await income(env, ada, pretend({ 'ACME.L': { divs: HALVES, unpriced: true }, 'BTC-USD': {} })); assert.deepEqual([r.payers[0]!.yield, r.stale, r.left], [null, true, []]);
  const other = envWith(); await add(other, ada, holding('Acme Inc', { symbol: 'ACME', ...one })); for (const p of [pretend({ ACME: { divs: HALVES, currency: 'USD' } }, {}, true), pretend({ ACME: { divs: HALVES, unpriced: true } })]) await assert.rejects(income(other, ada, p), { code: 'source_down' }, 'nor is it nought a year when it’s only the rate, or the price, that isn’t answering');
  const odd = await income(other, ada, pretend({ ACME: { divs: HALVES, currency: 'XYZ' } })); assert.deepEqual([odd.payers, odd.left], [[], ['Acme Inc']], 'a currency nobody will ever know is no reason to say try again');
});
test('all of it waits six seconds and no more: rates have what’s left of them', async () => {
  const env = envWith(); await add(env, ada, holding('Acme', { symbol: 'ACME', units: 10, since: '2026-01-01' })); const p = pretend({ ACME: { divs: HALVES, currency: 'USD' } }, { USD: .8 }), slow = p.histories, waits: (number | undefined)[] = [];
  await income(env, ada, { ...p, histories: async (s, why, within) => { waits.push(within); await new Promise((r) => setTimeout(r, 60)); return slow(s, why, within); }, rates: (which, within) => { waits.push(within); return p.rates(which); } }); assert.equal(waits[0], 6000); assert.ok(waits[1]! >= 0 && waits[1]! <= 5950, String(waits[1]));
});
test('growth is what theirs have grown by, from those that have paid long enough to say', async () => {
  const env = envWith(); await add(env, ada, holding('Acme', { symbol: 'ACME.L', units: 10 })); await add(env, ada, holding('Bolt', { symbol: 'BOLT.L', units: 10 })); const r = await income(env, ada, pretend({ 'ACME.L': { divs: Array.from({ length: 10 }, (_, i): [string, number] => [`${2017 + i}-05-01`, 1.05 ** i]) }, 'BOLT.L': { divs: HALVES } }));
  assert.equal(r.growth, 5); assert.deepEqual(r.payers[0]!.health, { raised: 7, held: 7, cut: null, growth: 5, years: 8, paid: 8 }); assert.equal(r.payers[1]!.health!.growth, null);
  // (what somebody else has shared is no part of how theirs have grown)
  await shared(env, 'spc_home', 'Home', [[ada, 'owner'], [tom, 'edit']]); await add(env, tom, holding('Tom’s', { symbol: 'TOMS.L', units: 9000 }, { space: 'spc_home' })); const steep = Array.from({ length: 10 }, (_, i): [string, number] => [`${2017 + i}-05-01`, 1.05 ** i]);
  assert.equal((await income(env, ada, pretend({ 'ACME.L': { divs: steep }, 'BOLT.L': { divs: HALVES }, 'TOMS.L': { divs: steep.map(([on]) => [on, 1]) } }))).growth, 5);
});
test('asked for as the front door does, of whoever really gives the prices: pence are pounds, and it’s asked once', async () => {
  const env = envWith(), core = tester('core', handlers, env), m = market({ open: true }), web = (u: URL) => { const a = m.answer(u); return a ? new Response(a.text, { status: a.status, headers: { 'content-type': a.type } }) : undefined; }, one = { units: 100, since: '2015-01-01' }, year = new Date().getUTCFullYear();
  for (const symbol of ['HVL.L', 'MPLW', 'KSTL', 'HUSH.L', 'ZZ1.L']) await add(env, ada, holding(symbol, { symbol, ...one }));
  await online(web, async (asked) => {
    const r = await core.ok(ada, 'money.income'), hvl = r.payers.find((p) => p.title === 'HVL.L')!, mplw = r.payers.find((p) => p.title === 'MPLW')!; assert.deepEqual(r.payers.map((p) => p.title).sort(), ['HVL.L', 'MPLW'], 'what pays nothing isn’t a payer');
    assert.ok(hvl.year > 1300 && hvl.year < 1550, `about 15p a share on a hundred, and not £15: ${hvl.year}`); assert.ok(hvl.yield! > 1.5 && hvl.yield! < 1.8, String(hvl.yield)); assert.ok(mplw.year > 11000 && mplw.year < 14200, `$1.78 a share, in pounds: ${mplw.year}`); assert.ok(r.got.length > 20); assert.equal(r.stale, false);
    assert.equal(r.coming.reduce((n, p) => n + p.amount, 0), r.payers.reduce((n, p) => n + p.year, 0), 'what’s coming is what a year comes to'); assert.ok(r.years.every((y, i) => y <= year && (!i || y < r.years[i - 1]!)));
    const n = asked.length; assert.deepEqual(await core.ok(ada, 'money.income', { query: {} }), r); assert.equal(asked.length, n, 'all of it was kept'); assert.ok(asked.every((u) => !/acc_|Ada|100/.test(u.replace(/https:\/\/[^/]*/, ''))), 'and nobody’s told who asked, or how many they have');
    assert.ok((await core.ok(ada, 'money.income', { query: { year: String(year - 2) } })).got.every((g) => g.on >= `${year - 2}-04-06` && g.on <= `${year - 1}-04-05`));
    m.goes(503); await add(env, tom, holding('Tide', { symbol: 'TIDE.L', ...one })); const no = await core.call(tom, 'money.income'); assert.ok(!no.ok && no.error.code === 'source_down', JSON.stringify(no));
  }); await core.settled();
});
