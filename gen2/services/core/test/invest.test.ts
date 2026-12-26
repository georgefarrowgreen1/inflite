// Money's totals, a company's page, charts and the line through time, through the routes, with someone made up to give the prices.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, ItemOf, NewItem } from '@inflite/contract'; import { Refused } from '@inflite/contract'; import { background } from '@inflite/server';
import { tester } from '@inflite/server/testing.ts';
import type { Env } from '../src/env.ts'; import { handlers } from '../src/handlers.ts';
import type { Chart, History, Kept, Kind, Prices, Quote, Range } from '../src/prices/index.ts';
import { incomeOf } from '../src/views/income-view.ts'; import { investWith } from '../src/views/invest.ts'; import { moneyWith } from '../src/views/money.ts';
import { addDays, dayAt, weekday } from '../src/views/when.ts';
import { ada, add as addAt, addAll as allAt, ctx, envWith, gen1, maya, online, shared, tom } from './scene.ts'; import { EURO, market } from '../../../tools/older/prices.mjs';

const NOW = Date.now(), today = dayAt('Europe/London', NOW), D = (n: number) => addDays(today, n);
/** Added now: what's held says the days it was bought, and those are counted back from today. */
const add = (env: Env, who: Actor, item: NewItem, x?: object) => addAt(env, who, item, x, NOW), addAll = (env: Env, who: Actor, all: NewItem[], x?: object) => allAt(env, who, all, x, NOW);
/** What one sells for: its price now and at its last close, and what it paid. A chart of it is every day at the last close, and now. */
interface Sells { /** when that was its price, if it isn't now */ time?: number; price?: number | null; before?: number | null; currency?: string; name?: string; kind?: Kind; divs?: History['divs']; splits?: History['splits']; stale?: boolean }
interface Made { prices: () => Prices; asked: string[] }
/** Prices, made up. A symbol that isn't here isn't answering; null is no such thing. */
function made(all: Record<string, Sells | null>, o: { /** what's kept of the month */ lately?: Record<string, number[]>; per?: Record<string, number>; ratesStale?: boolean; spent?: boolean; /** kinds of question that don't come back in time */ late?: string[] } = {}): Made {
  const asked: string[] = [], quote = (symbol: string, s: Sells): Quote => ({ symbol, name: s.name ?? symbol, kind: s.kind ?? 'share', currency: s.currency ?? 'GBP', where: 'London', zone: 'Europe/London', price: s.price === undefined ? 1 : s.price, before: s.before ?? null, time: s.time ?? NOW, day: { low: 1, high: 2 }, year: null, hours: { from: NOW - 36e5, to: NOW + 36e5 } });
  const kept = <T>(value: T, s?: Sells | null): Kept<T> => ({ value, at: NOW, stale: !!s?.stale }), chart = (symbol: string, s: Sells, range: Range): Chart => ({ ...quote(symbol, s), range, points: Array.from({ length: 40 }, (_, i) => ({ at: NOW - (39 - i) * 864e5, price: i === 39 ? s.price ?? 1 : s.before ?? s.price ?? 1 })) });
  const one = <T>(what: string, symbol: string, make: (s: Sells) => T): Kept<T | null> => { asked.push(`${what} ${symbol}`); if (!(symbol in all)) throw new Refused('source_down'); const s = all[symbol]; return s ? kept(make(s), s) : kept(null); };
  const many = <T>(what: string, symbols: readonly string[], make: (symbol: string, s: Sells) => T) => { asked.push(...symbols.map((s) => `${what} ${s}`)); return new Map(symbols.flatMap((s) => s in all && !o.late?.includes(`${what} ${s}`) ? [[s, all[s] ? kept(make(s, all[s]), all[s]) : null] as const] : [])); }, history = (s: Sells): History => ({ divs: s.divs ?? [], splits: s.splits ?? [] });
  const prices: Prices = {
    credit: 'Prices made up.', news: false, find: async () => kept([]), stories: async () => kept([]), named: async () => null,
    chart: async (symbol, range, why) => { if (o.spent && why !== 'held') throw new Refused('slow_down', 'As many as a day has.'); return one(`${why} ${range}`, symbol, (s) => chart(symbol, s, range)); }, history: async (symbol) => one('history', symbol, history),
    quotes: async (symbols) => many('quote', symbols, quote), charts: async (symbols, range) => many(range, symbols, (s, x) => chart(s, x, range)), histories: async (symbols) => many('history', symbols, (_, s) => history(s)),
    lately: async (symbols) => new Map(symbols.flatMap((s) => o.lately?.[s] ? [[s, o.lately[s]!] as const] : [])),
    rates: async () => ({ value: { on: '2026-12-22', per: o.per ?? { USD: .8, EUR: .85 } }, at: NOW, stale: !!o.ratesStale }),
  };
  return { prices: () => prices, asked };
}
const core = (env: Env, m: Made) => tester('core', { ...handlers, ...moneyWith(m.prices), ...investWith(m.prices) }, env);
const share = (title: string, data: Partial<ItemOf<'money'>['data']>, more: object = {}): NewItem => ({ type: 'money', title, data: { kind: 'holding', amount: 0, currency: 'GBP', ...data }, ...more }) as NewItem;
const RR = share('Rolls-Royce', { symbol: 'RR.L', quoted: 'GBP', held: 'isa', trades: [{ id: 'start', on: D(-400), units: 80, price: 3.5 }, { id: 'trd_1', on: D(-200), units: 40, price: 5 }] });

test('Money says what investments are worth now, what changed today, what they cost and what they’ve paid', async () => {
  const env = envWith(), m = made({ 'RR.L': { price: 9.14, before: 9, divs: [{ on: D(-500), amount: 1 }, { on: D(-300), amount: .05 }, { on: D(-100), amount: .1 }] }, AAPL: { price: 200, before: 202, currency: 'USD' }, 'TSCO.L': { price: 4, before: 3.9 } }), c = core(env, m);
  const [rr, apple, tesco] = await addAll(env, ada, [RR, share('Apple', { symbol: 'aapl', units: 2, each: 150, quoted: 'USD', amount: 9 }), { type: 'money', title: 'Tesco', data: { kind: 'watch', amount: 0, currency: 'GBP', symbol: 'TSCO.L' } }]), a = await c.ok(ada, 'money.get'), v = a.investments!;
  // 120 × 9.14 = 1096.80, and 2 × 200 × 0.8 = 320. Today 120 × 0.14 = 16.80, less 2 × 2 × 0.8 = 3.20. Cost 80 × 3.50 + 40 × 5 = 480, and 240
  assert.deepEqual([v.value, v.change, v.cost, v.currency, v.rates, v.left, v.stale, v.credit], [141680, 1360, 72000, 'GBP', '2026-12-22', [], false, 'Prices made up. Exchange rates from the European Central Bank.']);
  assert.deepEqual(v.holdings.map((h) => [h.id, h.symbol, h.units, h.value, h.change, h.price, h.quoted, h.session, h.stale, h.back]), [[rr!.id, 'RR.L', 120, 109680, 1.56, 9.14, 'GBP', 'open', false, 1600], [apple!.id, 'AAPL', 2, 32000, -.99, 200, 'USD', 'open', false, null]], '80 × 0.05 and 120 × 0.10; nobody’s said when the other was bought');
  assert.deepEqual(a.watching.map((h) => [h.id, h.name, h.value, h.change, h.price, h.units]), [[tesco!.id, 'Tesco', null, 2.56, 4, 0]]); assert.deepEqual(a.kept.map((i) => i.title), ['Apple', 'Rolls-Royce', 'Tesco'], 'and what’s followed is there to be changed'); assert.ok(!m.asked.includes('history AAPL') && !m.asked.includes('history TSCO.L'), 'dividends are only asked for where they can be counted'); assert.equal(v.priced?.slice(0, 16), new Date(NOW).toISOString().slice(0, 16));
});
test('each that’s owned has its month beside it when that’s to hand, and says nothing of it when it isn’t', async () => {
  const env = envWith(); await addAll(env, ada, [RR, share('Apple', { symbol: 'AAPL', units: 2, quoted: 'USD' })]); const v = (await core(env, made({ 'RR.L': { price: 9.14 }, AAPL: { price: 200, currency: 'USD' } }, { lately: { 'RR.L': [8.7, 9, 9.14] } })).ok(ada, 'money.get')).investments!; assert.deepEqual(v.holdings.map((h) => h.line), [[8.7, 9, 9.14], undefined]);
});
test('what has no price is named and left out; when nothing answers there are names, how many, and no total; bills are there all the same', async () => {
  const env = envWith(), all = [RR, share('Acme', { symbol: 'ACME', units: 3, each: 1, quoted: 'GBP' })]; await addAll(env, ada, [...all, { type: 'money', title: 'Gas', data: { kind: 'bill', amount: -4210, currency: 'GBP', due: D(3) } }]);
  const some = (await core(env, made({ 'RR.L': { price: 9.14, before: 9 } })).ok(ada, 'money.get')).investments!; assert.deepEqual([some.value, some.left, some.cost], [109680, ['Acme'], 48000]); assert.deepEqual(some.holdings.at(-1), { name: 'Acme', symbol: 'ACME', units: 3, value: null, change: null, id: some.holdings.at(-1)!.id, price: null, quoted: null, at: null, session: null, stale: false, back: null });
  const none = await core(env, made({})).ok(ada, 'money.get'); assert.deepEqual([none.investments!.value, none.investments!.left.length, none.investments!.priced, none.due.length], [0, 2, null, 1]);
  const real = console.error; console.error = () => {}; try { const broken = await core(env, { asked: [], prices: () => { throw new TypeError('no'); } }).ok(ada, 'money.get'); assert.deepEqual([broken.due.length, broken.investments!.left.length], [1, 2], 'nor does a fault in prices take the bills with it'); } finally { console.error = real; }
});
test('a currency nobody could make out is never said, and what’s sold in it is named', async () => {
  const env = envWith(); await add(env, ada, share('Odd', { symbol: 'ODD', units: 1 })); const v = (await core(env, made({ ODD: { price: 5, currency: 'XXX' } })).ok(ada, 'money.get')).investments!; assert.deepEqual([v.left, v.holdings[0]!.quoted], [['Odd'], null]);
});
test('what dollars have paid is told in pounds', async () => {
  const env = envWith(); await add(env, ada, share('Apple', { symbol: 'AAPL', units: 2, quoted: 'USD', since: D(-300) })); assert.equal((await core(env, made({ AAPL: { price: 200, before: 200, currency: 'USD', divs: [{ on: D(-10), amount: .5 }] } })).ok(ada, 'money.get')).investments!.holdings[0]!.back, 80);
});
test('an old price says so, with when it was', async () => {
  const env = envWith(); await add(env, ada, RR); const v = (await core(env, made({ 'RR.L': { price: 9.14, before: 9, stale: true } })).ok(ada, 'money.get')).investments!; assert.deepEqual([v.stale, v.holdings[0]!.stale, v.holdings[0]!.session, v.value], [true, true, 'delayed', 109680]); assert.ok(v.holdings[0]!.at);
});
test('something followed has moved today only if it’s been sold today, as something held has', async () => {
  const env = envWith(); await addAll(env, ada, [RR, { type: 'money', title: 'Tesco', data: { kind: 'watch', amount: 0, currency: 'GBP', symbol: 'TSCO.L' } }]);
  const a = await core(env, made({ 'RR.L': { price: 9.14, before: 9, time: NOW - 3 * 864e5 }, 'TSCO.L': { price: 4, before: 3.9, time: NOW - 3 * 864e5 } })).ok(ada, 'money.get'); assert.deepEqual([a.investments!.change, a.investments!.holdings[0]!.change, a.watching[0]!.change], [0, 0, 0]);
});
test('a slip of a holding never stops Money from opening', async () => {
  const env = envWith(); await addAll(env, ada, [RR, share('Slip', { symbol: 'TSCO.L', quoted: 'GBP', trades: [{ id: 'a', on: D(-20), units: 1e15, price: 1e9 }] })]);
  const m = made({ 'RR.L': { price: 9.14, before: 9 }, 'TSCO.L': { price: 4, before: 3.9, divs: [{ on: D(-10), amount: 5 }] } }), c = core(env, m), v = (await c.ok(ada, 'money.get')).investments!; assert.deepEqual([v.value, v.change, v.cost, v.left], [109680, 1680, 48000, ['Slip']]); assert.deepEqual((await c.ok(ada, 'money.worth', { query: { range: 'week' } })).left.map((x) => x.name), ['Slip']);
});
test('prices that didn’t come in time are worth asking for again, and ones that never will aren’t', async () => {
  const env = envWith(), all: Record<string, Sells | null> = { 'RR.L': { price: 9 }, AAPL: { price: 200, currency: 'USD' }, NOPE: null }, ask = async (m: Made) => (await core(env, m).ok(ada, 'money.get')).investments!.stale; await addAll(env, ada, [RR, share('Apple', { symbol: 'AAPL', units: 2 }), share('No such thing', { symbol: 'NOPE', units: 1 })]);
  assert.equal(await ask(made(all)), false); assert.equal(await ask(made(all, { late: ['quote AAPL'] })), true); assert.equal(await ask(made(all, { per: {}, ratesStale: true })), true, 'nor did what a dollar is'); assert.equal(await ask(made(all, { per: {} })), false, 'a currency the bank never gives isn’t late');
});
test('a split nobody has said yes to changes nothing: what’s been paid, and the line, go by as many as they typed', async () => {
  const env = envWith(), m = made({ 'RR.L': { price: 9, before: 9, divs: [{ on: D(-200), amount: .1 }, { on: D(-20), amount: .1 }], splits: [{ on: D(-3), times: 10 }] } }), c = core(env, m); await add(env, ada, share('Rolls-Royce', { symbol: 'RR.L', quoted: 'GBP', trades: [{ id: 'a', on: D(-400), units: 100, price: 5 }] }));
  assert.equal((await c.ok(ada, 'money.get')).investments!.holdings[0]!.back, 2000); assert.deepEqual((await incomeOf(ctx(env, ada, NOW), m.prices)).got.map((g) => g.units), [100, 100]); assert.deepEqual([...new Set((await c.ok(ada, 'money.worth', { query: { range: 'week' } })).points.map((p) => p.value))], [90000]);
});
test('with nothing held or followed that has a price, no one’s asked for one', async () => {
  const env = envWith(), m = made({}); await addAll(env, ada, [{ type: 'money', title: 'Jar', data: { kind: 'account', amount: 5000, currency: 'GBP' } }, share('Fund', { amount: 120000, units: 3 })]); const a = await core(env, m).ok(ada, 'money.get'); assert.deepEqual([a.investments!.value, a.investments!.credit, m.asked], [120000, 'As you last wrote it down.', []]); assert.equal((await core(env, m).ok(tom, 'money.get')).investments, null);
});
test('this tax year’s ISA and what they’ve chosen are theirs', async () => {
  const env = envWith(), c = core(env, made({})); await add(env, ada, { type: 'money', title: 'Paid into your ISA', allDay: today, data: { kind: 'isa', amount: 500000, currency: 'GBP', category: 'cash' } }); await c.ok(ada, 'money.plan', { body: { goal: 10000, evening: true } });
  const a = await c.ok(ada, 'money.get'); assert.deepEqual([a.isa?.paid, a.isa?.cash, a.plan.goal, a.plan.evening, a.kept.map((i) => i.title)], [500000, 500000, 10000, true, ['Paid into your ISA']]); const b = await c.ok(tom, 'money.get'); assert.deepEqual([b.isa, b.plan.goal], [null, null]);
});
const MARKETS = { signedIn: true, at: NOW, holdings: [{ symbol: 'RR.L', name: 'Rolls-Royce', qty: 120, cost: 4, since: Date.parse(`${D(-400)}T12:00:00Z`), buys: 0 }, { symbol: 'AAPL', qty: 2 }, { symbol: 'VOD.L', name: 'Vodafone', qty: 0 }, { symbol: 'GONE.L', name: 'Gone', qty: 0, buys: 2 }],
  quotes: { 'RR.L': { price: 9, prev: 8.9, cur: 'GBP', time: NOW / 1000, tz: 'Europe/London', kind: 'share', open: { start: NOW / 1000 - 60, end: NOW / 1000 + 60 } }, AAPL: { name: 'Apple', price: 200, prev: 202, cur: 'USD', time: NOW / 1000, stale: true }, 'VOD.L': { name: 'Vodafone', price: .72, prev: .75, cur: 'GBP', time: NOW / 1000 } }, rates: { GBP: 1, USD: .75 } }, me: Actor = { ...ada, gen1: { id: 'g', cookie: 'c' } };
test('until someone’s investments move, the first InFlite says what they’re worth, by its own prices, in the same words', async () => {
  const older = gen1({ '/api/markets/me': MARKETS }), env = envWith({ GEN1: older }), m = made({ 'RR.L': { price: 5000, divs: [{ on: D(-100), amount: .1 }] }, 'TSCO.L': { price: 4, before: 4 } }), c = core(env, m); await add(env, ada, share('Rolls-Royce', { symbol: 'RR.L', units: 119, amount: 1 }), { source: 'gen1-markets', ref: 'holding:RR.L' }); await add(env, ada, share('Tesco', { symbol: 'TSCO.L', units: 10, each: 3, quoted: 'GBP' }));
  const a = await c.ok(me, 'money.get'), v = a.investments!; // 1080 and 300 there, and 40 written here
  assert.deepEqual(v.holdings.map((h) => [h.name, h.units, h.value, h.price, h.change, !!h.id, h.stale, h.session, h.back]), [['Rolls-Royce', 120, 108000, 9, 1.12, false, false, 'open', 1200], ['Apple', 2, 30000, 200, -.99, false, true, 'delayed', null], ['Tesco', 10, 4000, 4, 0, true, false, 'open', null]]); assert.deepEqual([v.value, v.change, v.cost, v.stale, v.credit], [142000, 900, null, true, 'Prices from Yahoo Finance, which may be delayed. Prices made up.']);
  assert.deepEqual(a.watching.map((h) => [h.name, h.change, h.id]), [['Vodafone', -4, undefined]], 'what was sold there isn’t followed'); assert.ok(!m.asked.includes('quote RR.L') && !m.asked.includes('quote AAPL'), 'nobody else is asked for a price it gave');
  await env.DB.prepare("INSERT INTO homes (account, part, at, was) VALUES ('acc_ada', 'gen1-markets', 1, '{}')").run(); older.asked.length = 0; const b = (await c.ok(me, 'money.get')).investments!; assert.deepEqual([older.asked, b.holdings.map((h) => [h.name, h.units, h.price, !!h.id])], [[], [['Rolls-Royce', 119, 5000, true], ['Tesco', 10, 4, true]]], 'and once they have, it isn’t asked again');
  await env.DB.prepare('UPDATE homes SET back = 2').run(); assert.equal((await c.ok(me, 'money.get')).investments!.value, 142000, 'gone back, it’s the first InFlite’s to say again');
});
test('disconnected and kept, it’s priced here and counted once, though the first InFlite would still say; connected again, that says', async () => {
  const older = gen1({ '/api/markets/me': { ...MARKETS, holdings: MARKETS.holdings.slice(0, 1) } }), env = envWith({ GEN1: older }), c = core(env, made({ 'RR.L': { price: 10 } })), live = background(ada, 'connector'), say = { connector: 'gen1-markets' }, now = async () => { const v = (await c.ok(me, 'money.get')).investments!; return [v.holdings.map((h) => [h.name, h.units, !!h.id]), v.value]; };
  const { id } = await add(env, ada, share('Rolls-Royce', { symbol: 'RR.L', units: 119 }), { source: 'gen1-markets', ref: 'holding:RR.L' }); assert.deepEqual(await now(), [[['Rolls-Royce', 120, false]], 108000]);
  await c.ok(live, 'source.end', { body: { ...say, keep: true } }); older.asked.length = 0; assert.deepEqual(await now(), [[['Rolls-Royce', 119, true]], 119000]); assert.deepEqual(older.asked, [], 'nor is it asked');
  const { version } = (await c.ok(me, 'items.get', { params: { id } })).item, { journal } = await c.ok(me, 'items.remove', { params: { id }, query: { version } }); assert.equal((await c.ok(me, 'money.get')).investments, null, 'nor does it come back when what was kept is removed'); await c.ok(me, 'journal.undo', { params: { id: journal } });
  await c.ok(live, 'item.apply', { body: { ...say, items: [{ ref: 'holding:RR.L', type: 'money', title: 'Rolls-Royce', updated: '2', data: { kind: 'holding', amount: 108000, currency: 'GBP', symbol: 'RR.L', units: 120 } }], gone: [], whole: false } }); assert.deepEqual(await now(), [[['Rolls-Royce', 120, false]], 108000]);
});
test('one added here before the first InFlite has been told of it is counted, and once', async () => {
  const env = envWith({ GEN1: gen1({ '/api/markets/me': { ...MARKETS, holdings: MARKETS.holdings.slice(0, 1) } }) }), c = core(env, made({ 'TSCO.L': { price: 4 } })), make = async (title: string, data: object) => (await c.ok(me, 'items.make', { body: share(title, data) })).item, tesco = await make('Tesco', { symbol: 'TSCO.L', units: 10 }), now = async () => { const v = (await c.ok(me, 'money.get')).investments!; return [v.value, v.holdings.map((h) => h.name)]; };
  assert.deepEqual([tesco.source, tesco.ref], ['gen1-markets', undefined]); assert.deepEqual(await now(), [112000, ['Rolls-Royce', 'Tesco']]);
  await make('Rolls', { symbol: 'rr.l', units: 120 }); assert.deepEqual(await now(), [112000, ['Rolls-Royce', 'Tesco']], 'one it has already is there once'); await env.DB.prepare("UPDATE items SET ref = 'holding:TSCO.L' WHERE id = ?1").bind(tesco.id).run(); assert.deepEqual(await now(), [108000, ['Rolls-Royce']], 'and one it knew of and hasn’t now was sold there');
});
test('until theirs move, what somebody else has shared from their own first InFlite is still seen, and never taken for theirs', async () => {
  const env = envWith({ GEN1: gen1({ '/api/markets/me': MARKETS }) }), c = core(env, made({ 'RR.L': { price: 5000 }, 'TSCO.L': { price: 4, before: 4 } })); await shared(env, 'spc_home', 'Home', [[maya, 'owner'], [ada, 'view']]);
  const from = (title: string, symbol: string, data: object) => add(env, maya, share(title, { symbol, ...data }, { space: 'spc_home' }), { source: 'gen1-markets', ref: `holding:${symbol}` }); await from('Maya’s Tesco', 'TSCO.L', { units: 10, amount: 1 }); await from('Maya’s Rolls-Royce', 'RR.L', { units: 120, trades: [{ id: 'a', on: D(-9), units: 120, price: 1 }] }); await from('Maya’s Vodafone', 'VOD.L', { units: 1 });
  const a = await c.ok(me, 'money.get'), v = a.investments!; assert.deepEqual(v.holdings.map((h) => [h.name, h.value]).sort(), [['Apple', 30000], ['Maya’s Rolls-Royce', 108000], ['Maya’s Tesco', 4000], ['Maya’s Vodafone', 72], ['Rolls-Royce', 108000]]); assert.equal(v.value, 250072); assert.deepEqual(a.watching.map((h) => h.name), ['Vodafone'], 'one she holds is still followed');
  assert.equal(v.cost, null); await env.DB.prepare("DELETE FROM items WHERE title <> 'Maya’s Rolls-Royce'").run(); const own = { ...MARKETS, holdings: MARKETS.holdings.slice(0, 1) }, b = (await tester('core', { ...handlers, ...moneyWith(made({}).prices) }, { ...env, GEN1: gen1({ '/api/markets/me': own }) }).ok(me, 'money.get')).investments!; assert.equal(b.cost, 48000 + 12000, 'nor are her buys');
});
test('what they bought there is counted buy by buy, once what’s been brought from there comes to as many', async () => {
  const own = { ...MARKETS, holdings: MARKETS.holdings.slice(0, 1) }, ask = async (units: number) => {
    const env = envWith({ GEN1: gen1({ '/api/markets/me': own }) }); await add(env, ada, share('Rolls-Royce', { symbol: 'RR.L', quoted: 'GBP', trades: [{ id: 'g1-1', on: D(-20), units: units - 40, price: 2 }, { id: 'g1-2', on: today, units: 40, price: 8.5 }] }), { source: 'gen1-markets', ref: 'holding:RR.L' });
    const v = (await core(env, made({ 'RR.L': { divs: [{ on: D(-200), amount: .1 }, { on: D(-10), amount: .1 }] } })).ok(me, 'money.get')).investments!, h = v.holdings[0]!; return [v.holdings.length, v.value, v.cost, v.change, h.back];
  };
  // 80 × 2 + 40 × 8.50 = 500; 80 × 0.10 + 40 × 0.50 = 28; 80 × 0.10. Else 120 × 4, 120 × 0.10, and 120 × 0.20
  assert.deepEqual(await ask(120), [1, 108000, 50000, 2800, 800]); assert.deepEqual(await ask(119), [1, 108000, 48000, 1200, 2400], 'a buy there that hasn’t come across yet');
});
test('Money waits two and a half seconds for prices, all told, and no more', async () => {
  const env = envWith(), m = made({ 'RR.L': { price: 9 } }), p = m.prices(), waits: (number | undefined)[] = [], noting = <T extends unknown[], R>(of: (...a: T) => R, at: number) => (...a: T) => { waits.push(a[at] as number | undefined); return of(...a); }; await add(env, ada, RR);
  await core(env, { ...m, prices: () => ({ ...p, quotes: noting(p.quotes, 2), rates: noting(p.rates, 1), histories: noting(p.histories, 2) }) }).ok(ada, 'money.get'); assert.equal(waits.length, 3); assert.ok(waits.every((n) => n !== undefined && n <= 2500 && n > 0) && waits[2]! <= waits[0]!, JSON.stringify(waits));
});
test('something followed here and in the first InFlite too is there once', async () => {
  const env = envWith({ GEN1: gen1({ '/api/markets/me': MARKETS }) }); const i = await add(env, ada, { type: 'money', title: 'Vodafone', data: { kind: 'watch', amount: 0, currency: 'GBP', symbol: 'vod.l' } }); assert.deepEqual((await core(env, made({})).ok(me, 'money.get')).watching.map((h) => [h.id, h.price]), [[i.id, .72]]);
});
test('when the first InFlite isn’t answering, what it last brought is priced here, or is worth what it last said', async () => {
  const env = envWith({ GEN1: gen1({}) }); await add(env, ada, share('Rolls-Royce', { symbol: 'RR.L', units: 100, amount: 80000 }), { source: 'gen1-markets', ref: 'holding:RR.L' });
  assert.equal((await core(env, made({ 'RR.L': { price: 9 } })).ok(me, 'money.get')).investments!.value, 90000); const last = (await core(env, made({})).ok(me, 'money.get')).investments!; assert.deepEqual([last.value, last.credit, last.holdings[0]!.price], [80000, 'As your connections last gave it.', null]);
});
test('something shared is valued for whoever can see it, and nobody else', async () => {
  const env = envWith(), m = made({ 'RR.L': { price: 9, before: 9 } }), c = core(env, m); await shared(env, 'spc_home', 'Home', [[maya, 'owner'], [ada, 'view']]); const i = await add(env, maya, { ...RR, space: 'spc_home' } as NewItem); assert.deepEqual((await c.ok(ada, 'money.get')).investments!.holdings.map((h) => [h.id, h.value]), [[i.id, 108000]]); assert.equal((await c.ok(tom, 'money.get')).investments, null); assert.equal((await c.ok(tom, 'money.company', { query: { symbol: 'RR.L' } })).item, null); assert.equal((await c.ok(ada, 'money.company', { query: { symbol: 'RR.L' } })).item, i.id);
});

test('a company: its price, its year, what it pays and when it split', async () => {
  const env = envWith(), m = made({ 'RR.L': { name: 'Rolls-Royce', price: 9.14, before: 9, divs: [{ on: D(-700), amount: .04 }, { on: D(-330), amount: .05 }, { on: D(-150), amount: .06 }, { on: D(20), amount: .07 }], splits: [{ on: '2026-06-03', times: 10 }] }, '^FTSE': { kind: 'index', price: 9000 }, NOPE: null }), c = core(env, m);
  const a = await c.ok(ada, 'money.company', { query: { symbol: 'rr.l' } }); assert.deepEqual([a.symbol, a.name, a.kind, a.quoted, a.where, a.price, a.change, a.percent, a.session, a.stale, a.credit, a.item, a.splits], ['RR.L', 'Rolls-Royce', 'share', 'GBP', 'London', 9.14, .14, 1.56, 'open', false, 'Prices made up.', null, [{ on: '2026-06-03', times: 10 }]]); assert.deepEqual([a.dividend?.each, a.dividend?.last], [.06, D(-150)], 'the last there’s been, and not one that’s to come'); assert.ok(m.asked.includes('looking day RR.L'));
  const f = await c.ok(ada, 'money.company', { query: { symbol: '^FTSE' } }); assert.deepEqual([f.dividend, f.change, f.percent], [null, null, null]); for (const symbol of ['NOPE', 'QUIET']) { const r = await c.call(ada, 'money.company', { query: { symbol } }); assert.ok(!r.ok); assert.equal(r.error.code, symbol === 'NOPE' ? 'not_found' : 'source_down'); }
  await add(env, ada, RR); await c.ok(ada, 'money.company', { query: { symbol: 'RR.L' } }); assert.ok(m.asked.includes('held day RR.L'), 'one of theirs doesn’t count against a day’s looking');
});
test('a one-off isn’t part of what a company pays in a year, there as in what each of theirs pays', async () => {
  const env = envWith(), m = made({ 'RR.L': { price: 10, divs: [...[-690, -510, -325, -145].map((n) => ({ on: D(n), amount: .05 })), { on: D(-60), amount: 1 }] } }), a = await core(env, m).ok(ada, 'money.company', { query: { symbol: 'RR.L' } }); await add(env, ada, RR);
  assert.deepEqual(a.dividend, { year: .1, each: 1, last: D(-60) }); const { payers } = await incomeOf(ctx(env, ada, NOW), m.prices); assert.deepEqual(payers.map((p) => p.yield), [1]); assert.equal(a.dividend!.year / a.price! * 100, payers[0]!.yield);
});
test('a day’s looking used up is said for what isn’t theirs, and never for what is', async () => {
  const env = envWith(), c = core(env, made({ 'RR.L': { price: 9 }, 'VOD.L': { price: 1 } }, { spent: true })); await add(env, ada, RR); for (const n of ['money.company', 'money.chart'] as const) { const r = await c.call(ada, n, { query: { symbol: 'VOD.L' } }); assert.ok(!r.ok && r.error.code === 'slow_down'); assert.ok((await c.call(ada, n, { query: { symbol: 'RR.L' } })).ok); }
});
test('a chart is what it sold for, and what it was before', async () => {
  const c = core(envWith(), made({ 'RR.L': { price: 9.14, before: 9 }, NOPE: null })), a = await c.ok(ada, 'money.chart', { query: { symbol: 'RR.L', range: 'year' } }); assert.deepEqual([a.quoted, a.points.length, a.points.at(-1)!.price, a.before, a.stale], ['GBP', 40, 9.14, 9, false]); const r = await c.call(ada, 'money.chart', { query: { symbol: 'NOPE' } }); assert.ok(!r.ok && r.error.code === 'not_found');
});
test('the line through time: what was held each day, what’s left off it and why, and a market beside it', async () => {
  const env = envWith(), m = made({ 'RR.L': { price: 9, before: 9 }, AAPL: { price: 200, before: 200, currency: 'USD' }, 'USDGBP=X': { price: .7, kind: 'currency' }, 'ISF.L': { name: 'iShares Core FTSE 100', price: 8, before: 8 } }), c = core(env, m); assert.deepEqual(await c.ok(ada, 'money.worth', {}), { points: [], left: [], against: null, stale: false });
  await addAll(env, ada, [RR, share('Apple', { symbol: 'AAPL', units: 2, each: 150, quoted: 'USD', since: D(-300) }), share('No day', { symbol: 'VOD.L', units: 1 })]); const w = await c.ok(ada, 'money.worth', { query: { range: 'week', with: 'ISF.L' } }), last = w.points.at(-1)!;
  assert.ok(w.points.length >= 5 && w.points.length <= 6); assert.ok(w.points.every((p) => weekday(p.on) <= 5)); assert.equal(w.points[0]!.value, 108000 + 28000, '2 × 200 × 0.7 that day'); assert.equal(last.cost, 72000); if (weekday(today) <= 5) assert.equal(last.value, (await c.ok(ada, 'money.get')).investments!.value, 'today’s is what Money says');
  assert.deepEqual(w.left, [{ name: 'No day', why: 'Nothing says when it was bought' }]); assert.equal(w.against?.name, 'FTSE 100'); assert.ok(w.against!.theirs.length === w.points.length && w.against!.yours[0] === 0 && w.against!.theirs.every((n) => n === 0)); assert.ok(m.asked.includes('held month ISF.L') && !m.asked.some((x) => x.includes('VOD.L') && !x.startsWith('quote')), 'one offered to everyone isn’t someone looking about');
  const other = await c.call(ada, 'money.worth', { query: { range: 'week', with: 'NOPE' } }); assert.ok(other.ok); assert.deepEqual([(other.body as { against: unknown }).against, (other.body as { stale: boolean }).stale], [null, true], 'a market that isn’t answering leaves theirs to be seen');
});
test('when only part of what a line needs has come, it says it’s worth asking again', async () => {
  const env = envWith(), all = { 'RR.L': { price: 9, before: 9 }, AAPL: { price: 200, before: 200, currency: 'USD' }, 'USDGBP=X': { price: .7, kind: 'currency' as const }, 'ISF.L': { price: 8, before: 8 } }; await addAll(env, ada, [RR, share('Apple', { symbol: 'AAPL', units: 2, quoted: 'USD', since: D(-300) })]);
  const ask = async (late: string[]) => { const w = await core(env, made(all, { late })).ok(ada, 'money.worth', { query: { range: 'week', with: 'ISF.L' } }); return [w.points.length > 0, w.left.map((x) => x.name), !!w.against, w.stale]; };
  assert.deepEqual(await ask([]), [true, [], true, false]); assert.deepEqual(await ask(['history RR.L']), [true, [], false, true], 'what one paid'); assert.deepEqual(await ask(['month USDGBP=X']), [true, ['Apple'], true, true], 'what a dollar was');
});
test('something all sold before a line starts isn’t asked about, nor is the line behind for want of it', async () => {
  const env = envWith(), m = made({ 'RR.L': { price: 9, before: 9 } }), c = core(env, m); await addAll(env, ada, [RR, share('Gone', { symbol: 'GONE.L', trades: [{ id: 'a', on: D(-300), units: 5, price: 1 }, { id: 'b', on: D(-100), units: -5, price: 2 }] })]);
  const w = await c.ok(ada, 'money.worth', { query: { range: 'month' } }); assert.deepEqual([w.left, w.stale, m.asked.filter((x) => x.includes('GONE.L'))], [[], false, []]); const y = await c.ok(ada, 'money.worth', { query: { range: 'year' } }); assert.ok(y.stale && y.left.some((x) => x.name === 'Gone'), 'but it is in the year they had it in');
});
test('prices that aren’t answering leave a line with nothing on it, and say it’s worth asking again', async () => { const env = envWith(); await add(env, ada, RR); const w = await core(env, made({})).ok(ada, 'money.worth', {}); assert.deepEqual([w.points, w.left, w.stale], [[], [{ name: 'Rolls-Royce', why: 'There are no prices for it just now' }], true]); });
test('nothing that’s someone’s own is asked of whoever gives the prices', async () => {
  const env = envWith(), m = made({ 'RR.L': { price: 9 } }), c = core(env, m); await addAll(env, ada, [RR, share('Ada’s secret fund', { symbol: 'my fund', units: 4, amount: 100 })]); await c.ok(ada, 'money.get'); await c.ok(ada, 'money.worth', {}); assert.deepEqual([...new Set(m.asked.map((x) => x.split(' ').at(-1)))], ['RR.L']);
});
test('through the real reader of prices: pence are pounds, dollars are at the bank’s rate, and when it stops answering the last there was is told as old', async () => {
  const m = market({ open: true }), env = envWith(), c = tester('core', handlers, env), sky = (u: URL) => { const a = m.answer(u); return a ? new Response(a.text, { status: a.status, headers: { 'content-type': a.type } }) : undefined; }, usd = EURO.GBP! / EURO.USD!;
  await addAll(env, ada, [share('Harbour', { symbol: 'HVL.L', units: 100, each: 5, quoted: 'GBP', since: D(-800) }), share('Kestrel', { symbol: 'KSTL', units: 10, each: 100, quoted: 'USD', since: D(-20) })]);
  await online(sky, async () => {
    m.sells('HVL.L', 1000); const a = (await c.ok(ada, 'money.get')).investments!, k = Math.round(10 * 188.92 * usd * 100); assert.equal(a.value, 100000 + k); assert.equal(a.cost, 50000 + Math.round(100000 * usd)); assert.equal(a.holdings.find((h) => h.symbol === 'HVL.L')!.price, 10); assert.equal(a.holdings.find((h) => h.symbol === 'HVL.L')!.change, 13.97); assert.ok(a.holdings.find((h) => h.symbol === 'HVL.L')!.back! > 0); assert.deepEqual([a.left, a.stale], [[], false]);
    const co = await c.ok(ada, 'money.company', { query: { symbol: 'HVL.L' } }); assert.deepEqual([co.name, co.quoted, co.price, co.stale], ['Harbour & Vale', 'GBP', 10, false]); assert.ok(co.dividend!.year > .1 && co.dividend!.year < .2, 'its dividends are in pounds too');
    for (const range of ['week', 'month', 'year', 'five'] as const) { const w = await c.ok(ada, 'money.worth', { query: { range, with: 'ISF.L' } }); assert.ok(w.points.length > 3 && w.points.length < 400, range); assert.deepEqual([w.left, w.stale, w.against?.name, w.against?.yours.length], [[], false, 'FTSE 100', w.points.length], range); if (weekday(today) <= 5) assert.equal(w.points.at(-1)!.value, a.value, `${range} ends at what Money says`); }
    assert.ok(m.asked.every((x) => !/ada|harbour|acc_/i.test(x)), 'nothing but symbols is sent');
    m.goes(503); await env.DB.prepare('UPDATE prices SET until = 1').run(); const old = (await c.ok(ada, 'money.get')).investments!; assert.deepEqual([old.value, old.stale, old.holdings.every((h) => h.stale && h.at)], [a.value, true, true]);
  });
});
