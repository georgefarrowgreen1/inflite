// Prices: read right, kept, told apart when they're old, and asked for so that nobody's looking about costs anyone else theirs. The source is a stand-in
// (tools/older/prices.mjs) that stands where the internet is.
import test from 'node:test'; import assert from 'node:assert/strict';
import { Refused, type Actor } from '@inflite/contract'; import { background } from '@inflite/server';
import { market, type Market } from '../../../tools/older/prices.mjs';
import type { Env } from '../src/env.ts';
import { kindOf, nameOf, plainName, readChart, readHistory } from '../src/prices/chart.ts'; import { pricesFor, type Prices, type Quote } from '../src/prices/index.ts';
import { Line, turnedAway, type Place } from '../src/prices/queue.ts'; import { isPair, pairOf, readRates } from '../src/prices/rates.ts'; import { goodUntil, nextOpen, sessionOf } from '../src/prices/session.ts'; import { sourceOf } from '../src/prices/source.ts';
import { tidy } from '../src/leave.ts';
import { ada, add, addAll, envWith, maya, shared, tom } from './scene.ts';

const MIN = 60e3, HOUR = 36e5, DAY = 864e5, NOON = Date.parse('2026-12-23T12:00:00Z');
interface World { env: Env; m: Market; /** what was sent, headers and all */ sent: { url: string; init?: RequestInit }[]; as: (a: Actor, at?: number) => Prices; settled: () => Promise<unknown>; /** each answer waits for this */ hold: { until: Promise<unknown> | null }; most: () => number }
/** Someone's prices, with the stand-in where the internet is. */
async function world(run: (w: World) => Promise<void>, o: Partial<Env> & Record<string, unknown> = {}): Promise<void> {
  let clock = NOON; const env = envWith(o), m = market({ now: () => clock }), real = globalThis.fetch, sent: World['sent'] = [], late: Promise<unknown>[] = [], hold: World['hold'] = { until: null }; let now = 0, most = 0;
  globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => { sent.push({ url: String(u), init }); now++; most = Math.max(most, now); const a = m.answer(String(u)); await hold.until; await new Promise((ok) => setImmediate(ok)); now--; return a ? new Response(a.text, { status: a.status, headers: { 'content-type': a.type } }) : new Response('no', { status: 503 }); }) as typeof fetch;
  try { await run({ env, m, sent, hold, most: () => most, as: (actor, at = NOON) => { clock = at; return pricesFor({ env, actor, now: new Date(at), later: (p) => { late.push(p.catch(() => {})); } }); }, settled: () => Promise.all(late) }); await Promise.all(late); } finally { globalThis.fetch = real; }
}
const code = (c: string) => (e: unknown) => e instanceof Refused && e.code === c;
const holding = (symbol: string, units = 10) => ({ type: 'money' as const, title: symbol, data: { kind: 'holding' as const, amount: 0, currency: 'GBP', symbol, units } }), watching = (symbol: string) => ({ type: 'money' as const, title: symbol, data: { kind: 'watch' as const, amount: 0, currency: 'GBP', symbol } });
const made = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `ZZ${from + i}.L`);
async function many(env: Env, who: Actor, symbols: string[]) { for (let i = 0; i < symbols.length; i += 100) await addAll(env, who, symbols.slice(i, i + 100).map((s) => holding(s))); }
const symbolsIn = (w: World) => w.m.asked.map((u) => /chart\/([^?]+)/.exec(decodeURIComponent(u))?.[1] ?? 'other');

/* ---- reading it ---- */
const answer = (meta: object, x: { t?: unknown[]; c?: unknown[]; events?: object } = {}) => ({ chart: { result: [{ meta, timestamp: x.t ?? [], events: x.events, indicators: { quote: [{ close: x.c ?? [] }] } }], error: null } }), S = NOON / 1000;
test('names, as people say them', () => {
  for (const [a, b] of [['Rolls-Royce Holdings plc', 'Rolls-Royce'], ['Vodafone Group Public Limited Company', 'Vodafone'], ['VODAFONE GROUP PUBLIC LIMITED COMPANY ORD', 'Vodafone'], ['Siam Cement Public Company Limited', 'Siam Cement'], ['Publicis Groupe SA', 'Publicis Groupe'], ['Public Storage', 'Public Storage'], ['ROLLS-ROYCE HOLDINGS PLC ORD SH', 'Rolls-Royce'], ['Arm Holdings plc American Depositary Shares', 'Arm'], ['Alphabet Inc. Class A', 'Alphabet'], ['BP p.l.c.', 'BP'], ['Vanguard S&P 500 UCITS ETF', 'Vanguard S&P 500 UCITS ETF'], ['JPMorgan Chase &amp; Co.', 'JPMorgan Chase'], ['Procter &amp; Gamble Company', 'Procter & Gamble'], ['AT&amp;T Inc.', 'AT&T'], ['Marks &#38; Spencer Group plc', 'Marks & Spencer'], ['Marks &#x26; Spencer Group plc', 'Marks & Spencer'], ['The City of London Investment Trust plc', 'City of London'], ['Polar Capital Technology Trust PLC', 'Polar Capital Technology Trust']]) assert.equal(plainName(a), b);
  for (const [n, k, s, is] of [['FTSE 100', 'index', '^FTSE', 'FTSE 100'], ['FTSE 250', 'index', '^FTMC', 'FTSE 250'], ['S&P 500', 'index', '^GSPC', 'S&P 500'], ['USD/GBP', 'currency', 'USDGBP=X', 'USD/GBP'], ['', 'index', '^FTSE', '^FTSE'], ['ROLLS-ROYCE HOLDINGS PLC', 'share', 'RR.L', 'Rolls-Royce']] as const) assert.equal(nameOf(n, k, s), is);
  assert.equal(plainName('', 'AAPL'), 'AAPL'); assert.equal(plainName(null, 'AAPL'), 'AAPL'); assert.equal(plainName('&constructor; plc'), '&constructor;');
});
test('trusts, told from shares and funds', () => {
  for (const [t, n, s, k] of [['EQUITY', 'Scottish Mortgage Investment Trust PLC', 'SMT.L', 'trust'], ['EQUITY', 'Lowland Investment Company plc', 'LWI.L', 'trust'], ['EQUITY', 'Bluefield Solar Income Fund Limited', 'BSIF.L', 'trust'], ['EQUITY', 'Alliance Witan PLC', 'ALW.L', 'trust'], ['EQUITY', 'Secure Trust Bank PLC', 'STB.L', 'share'], ['EQUITY', 'Trustpilot Group plc', 'TRST.L', 'share'], ['EQUITY', 'Northern Trust Corporation', 'NTRS', 'share'], ['ETF', 'Vanguard S&P 500 UCITS ETF', 'VUSA.L', 'fund'], ['MUTUALFUND', 'A fund', '0P0000TKZO.L', 'fund'], ['INDEX', 'FTSE 100', '^FTSE', 'index'], ['CURRENCY', 'USD/GBP', 'USDGBP=X', 'currency']] as const) assert.equal(kindOf(t, n, s), k, n);
});
test('pence become pounds once, and not twice for one already in pounds', () => {
  const said = { symbol: 'HVL.L', exchangeName: 'LSE', instrumentType: 'EQUITY', regularMarketPrice: 894, previousClose: 877.4, chartPreviousClose: 870, fiftyTwoWeekHigh: 912, fiftyTwoWeekLow: 502, regularMarketDayHigh: 898, regularMarketDayLow: 874, longName: 'Harbour &amp; Vale plc', regularMarketTime: S, exchangeTimezoneName: 'Europe/London', currentTradingPeriod: { regular: { start: S - 3600, end: S + 3600 } } };
  const c = readChart(answer({ ...said, currency: 'GBp' }, { t: [S - 600, S - 300, S - 1], c: [880, null, 893] }), 'HVL.L', 'day')!;
  assert.deepEqual(c, { symbol: 'HVL.L', name: 'Harbour & Vale', kind: 'share', currency: 'GBP', where: 'London', zone: 'Europe/London', price: 8.94, before: 8.774, time: NOON, day: { low: 8.74, high: 8.98 }, year: { low: 5.02, high: 9.12 }, hours: { from: NOON - HOUR, to: NOON + HOUR }, range: 'day', points: [{ at: NOON - 600e3, price: 8.8 }, { at: NOON - 1000, price: 8.93 }] });
  const p = readChart(answer({ ...said, currency: 'GBP' }), 'HVL.L', 'day')!; assert.deepEqual([p.price, p.before, p.currency], [894, 877.4, 'GBP']);
  const x = readChart(answer({ ...said, currency: 'GBX' }), 'HVL.L', 'month')!; assert.deepEqual([x.price, x.before], [8.94, 8.7], 'the last close before a longer chart begins'); assert.equal(readChart(answer({ ...said, currency: 'ZAc' }), 'X', 'day')!.currency, 'ZAR');
});
test('what can’t be made out is not known, never nought', () => {
  const read = (m: object, x = {}) => readChart(answer({ symbol: 'X', currency: 'GBP', ...m }, x), 'X', 'day')!;
  for (const price of ['894', NaN, Infinity, 0, -4, null, {}, [894]]) assert.equal(read({ regularMarketPrice: price }).price, null, JSON.stringify(price));
  assert.deepEqual(read({ regularMarketPrice: 5 }, { t: [S, 'x', S - 5, S + 1, S + 1, NaN], c: [1, 2, 3, 0, 4, 5] }).points, [{ at: NOON, price: 1 }, { at: NOON + 1000, price: 4 }], 'in order, and only what’s whole');
  assert.equal(read({ regularMarketPrice: null }, { t: [S], c: [3] }).price, 3, 'with no price of its own, its last one'); assert.equal(read({ regularMarketPrice: 5, currency: 'constructor' }).currency, 'XXX'); assert.equal(read({ regularMarketPrice: 5, exchangeName: 'constructor' }).where, 'constructor'); assert.deepEqual(['CXE', 'OQX', 'OID'].map((x) => read({ regularMarketPrice: 5, exchangeName: x }).where), ['Cboe', 'OTC', 'OTC'], 'never a bare code'); assert.equal(read({ regularMarketPrice: 5, exchangeTimezoneName: 'Mars/Base' }).zone, 'UTC');
  assert.deepEqual([read({ regularMarketPrice: 5, currentTradingPeriod: { regular: { start: S, end: S } } }).hours, read({ regularMarketDayHigh: 1, regularMarketDayLow: 2 }).day], [null, null]);
  for (const j of [null, 4, 'x', [], {}, { chart: null }, { chart: { result: {} } }, { chart: { result: [null] } }, { chart: { result: null, error: { code: 'Not Found' } } }]) { assert.equal(readChart(j, 'X', 'day'), null); assert.equal(readHistory(j), null); }
  const n = 1440, long = readChart(answer({ currency: 'USD', regularMarketPrice: 2 }, { t: Array.from({ length: n }, (_, i) => S + i * 60), c: Array.from({ length: n }, (_, i) => i + 1) }), 'BTC-USD', 'day')!; assert.equal(long.points.length, 400); assert.deepEqual([long.points[0]!.price, long.points.at(-1)!.price], [1, n]);
});
test('a dividend a hundred times out is put right, and a real one’s kept; splits, each way', () => {
  const read = (amount: number) => readHistory(answer({ currency: 'GBp', symbol: 'ISF.L', regularMarketPrice: 850, exchangeTimezoneName: 'Europe/London' }, { t: [S - 200 * 86400, S - 100 * 86400, S], c: [800, 820, 850], events: { dividends: { a: { amount, date: S - 150 * 86400 }, b: { amount: 'lots', date: S }, c: { amount: 4 } }, splits: { a: { date: S - 20 * 86400, numerator: 1, denominator: 10 }, b: { date: S - 90 * 86400, numerator: 10, denominator: 1 }, c: { date: S, numerator: 1, denominator: 0 }, d: { date: S, numerator: 1, denominator: 1 } } } }))!;
  assert.deepEqual(read(980).divs, [{ on: '2026-07-26', amount: .098 }], '980p on a price of 800p is 9.8p'); assert.deepEqual(read(9.8).divs, [{ on: '2026-07-26', amount: .098 }]);
  assert.deepEqual(read(9.8).splits, [{ on: '2026-09-24', times: 10 }, { on: '2026-12-03', times: .1 }]);
  const far = readHistory(answer({ currency: 'USD', exchangeTimezoneName: 'Asia/Tokyo' }, { events: { dividends: { a: { amount: 1, date: Date.parse('2026-06-01T23:00:00Z') / 1000 } } } }))!; assert.equal(far.divs[0]!.on, '2026-06-02', 'by the day it is at its market');
});
test('only what’s sold in hundredths is ever a hundred times out: a great payment by anyone else is what it was', () => {
  const read = (currency: string) => readHistory(answer({ currency, exchangeTimezoneName: 'America/New_York' }, { t: [S - 100 * 86400], c: [40], events: { dividends: { a: { amount: 30, date: S - 50 * 86400 } } } }))!.divs[0]!.amount; assert.deepEqual([read('USD'), read('GBP'), read('GBp')], [30, .3, .003]);
});
test('open, shut or late, by its own market’s clock; and how long that will do', () => {
  const q: Quote = { symbol: 'X', name: 'X', kind: 'share', currency: 'GBP', where: 'London', zone: 'Europe/London', price: 1, before: 1, day: null, year: null, hours: { from: Date.parse('2026-12-23T08:00:00Z'), to: Date.parse('2026-12-23T16:30:00Z') }, time: NOON - MIN };
  assert.equal(sessionOf(q, NOON), 'open'); assert.equal(sessionOf(q, NOON + 20 * MIN), 'delayed'); assert.equal(sessionOf(q, NOON, true), 'delayed'); assert.equal(sessionOf(q, NOON + 6 * HOUR), 'shut'); assert.equal(sessionOf({ ...q, time: null }, NOON), 'open'); assert.equal(sessionOf({ ...q, kind: 'crypto', hours: null }, NOON), 'open'); assert.equal(sessionOf({ ...q, hours: null }, NOON + DAY), 'shut');
  assert.equal(goodUntil(q, NOON), NOON + MIN); assert.equal(goodUntil({ ...q, kind: 'crypto', hours: null }, NOON), NOON + MIN); assert.equal(goodUntil({ ...q, hours: null }, NOON), NOON + 30 * MIN);
  const shut = q.hours!.to; assert.equal(goodUntil(q, shut + MIN), shut + 4 * MIN, 'its closing price is still to come'); assert.equal(goodUntil(q, shut + HOUR), shut + 7 * HOUR); assert.equal(goodUntil(q, q.hours!.from - HOUR), q.hours!.from, 'never past when it opens');
  assert.equal(nextOpen(q, NOON), q.hours!.from + DAY); assert.equal(nextOpen(q, NOON + 2 * DAY), q.hours!.from + 5 * DAY, 'over a weekend'); assert.equal(nextOpen({ ...q, hours: null }, NOON), null);
  assert.equal(goodUntil(q, q.hours!.from + DAY + MIN), q.hours!.from + DAY + 6 * MIN, 'it should be open, and the source still says yesterday’s hours: asked again soon, not in six hours'); assert.equal(goodUntil({ ...q, hours: { from: q.hours!.from + DAY, to: q.hours!.to + DAY } }, NOON), NOON + 6 * HOUR, 'a holiday it knows of');
  const friday = { ...q, hours: { from: Date.parse('2026-10-23T07:00:00Z'), to: Date.parse('2026-10-23T15:30:00Z') } }, monday = Date.parse('2026-10-26T08:00:00Z'); for (const at of [monday - 14 * HOUR, monday - 30 * MIN]) assert.equal(nextOpen(friday, at), monday, 'by its own clocks, over a night they change'); assert.equal(goodUntil(friday, monday - 30 * MIN), monday);
});

/* ---- rates ---- */
test('today’s rate has a day, a weekend uses Friday’s, and an unknown currency has none', () => world(async (w) => {
  const r = await w.as(ada, Date.parse('2026-12-27T12:00:00Z')).rates(['USD', 'GBP', 'XYZ']); assert.equal(r.value.on, '2026-12-25'); assert.equal(r.stale, false); assert.equal(r.value.per.GBP, 1); assert.equal(r.value.per.EUR, .8436); assert.equal(r.value.per.USD, +(.8436 / 1.0912).toPrecision(10)); assert.equal(r.value.per.XYZ, undefined);
  await w.as(tom, Date.parse('2026-12-27T17:00:00Z')).rates(); assert.equal(w.m.asked.length, 1, 'one list, for everyone'); await w.as(tom, Date.parse('2026-12-27T19:00:00Z')).rates(); assert.equal(w.m.asked.length, 2);
}));
test('without its rates a pound’s still a pound, and it says it’s all there is', () => world(async (w) => {
  assert.deepEqual((await w.as(ada).rates(['GBP'])).value, { on: '2026-12-23', per: { GBP: 1 } }); assert.equal(w.m.asked.length, 0, 'nobody’s asked what a pound is worth');
  w.m.goes(503); const r = await w.as(ada).rates(['USD']); assert.deepEqual([r.value.per, r.stale], [{ GBP: 1 }, true]);
  w.m.goes(); await w.as(ada, NOON + HOUR).rates(['USD']); w.m.goes('half'); const old = await w.as(ada, NOON + 9 * HOUR).rates(['USD']); assert.equal(old.stale, true); assert.equal(old.value.on, '2026-12-22'); assert.ok(old.value.per.USD);
  for (const x of ['', '<Cube time="2026-12-22"><Cube currency="USD" rate="1.1"/>', '<Cube time="2026-13-40"><Cube currency="GBP" rate="0.8"/>', '<Cube><Cube currency="GBP" rate="0.8"/>', '<Cube time="2026-12-22"><Cube currency="GBP" rate="0"/>']) assert.throws(() => readRates(x), x);
}));
test('a day gone by is the pair’s own chart, asked for as something held', () => world(async (w) => {
  assert.equal(pairOf('USD'), 'USDGBP=X'); assert.ok(isPair('USDGBP=X')); assert.ok(!isPair('ZZZGBP=X')); assert.ok(!isPair('GBPUSD=X'));
  const c = await w.as(ada).chart(pairOf('USD'), 'year', 'held'); assert.equal(c.value!.currency, 'GBP'); assert.ok(c.value!.points.length > 200); assert.equal(await spent(w, ada), 0);
}));

/* ---- keeping ---- */
const spent = async (w: World, a: Actor, day = '2026-12-23', what = 'asked') => Number(await w.env.DB.prepare('SELECT value FROM cache WHERE key = ?1').bind(`${what}:${day}:${a.account}`).first<string>('value') ?? 0);
const usedUp = (w: World, a: Actor, n = 200) => w.env.DB.prepare('INSERT INTO cache (key, value, until) VALUES (?1, ?2, ?3) ON CONFLICT (key) DO UPDATE SET value = ?2').bind(`asked:2026-12-23:${a.account}`, String(n), NOON + DAY).run();
const asked = (w: World, s: string) => symbolsIn(w).filter((x) => x === s).length;
test('it’s asked once, kept for a minute while its market’s open, and then asked again', () => world(async (w) => {
  await add(w.env, ada, holding('HVL.L')); const q = await w.as(ada).quotes(['HVL.L']); assert.deepEqual([q.get('HVL.L')!.value.price, q.get('HVL.L')!.at >= NOON, q.get('HVL.L')!.stale], [8.94, true, false]); assert.ok(!('points' in q.get('HVL.L')!.value) && !('range' in q.get('HVL.L')!.value));
  w.m.sells('HVL.L', 900); assert.equal((await w.as(ada, NOON + 50e3).chart('HVL.L', 'day')).value!.price, 8.94); assert.equal(asked(w, 'HVL.L'), 1); const c = await w.as(ada, NOON + 90e3).chart('HVL.L', 'day'); assert.equal(c.value!.price, 9); assert.ok(c.value!.points.length > 40); assert.equal(asked(w, 'HVL.L'), 2);
  await w.as(ada, NOON + 9 * HOUR).quotes(['HVL.L']); await w.as(ada, NOON + 14 * HOUR).quotes(['HVL.L']); assert.equal(asked(w, 'HVL.L'), 3, 'nothing changes overnight');
}));
test('two at once ask once, and a chart and a quote are one question', () => world(async (w) => {
  await add(w.env, ada, holding('HVL.L')); await add(w.env, tom, holding('HVL.L')); const [a, b, c] = await Promise.all([w.as(ada).quotes(['HVL.L']), w.as(tom).quotes(['HVL.L']), w.as(ada).chart('HVL.L', 'day')]);
  assert.equal(w.m.asked.length, 1); assert.deepEqual(a.get('HVL.L')!.value, b.get('HVL.L')!.value); assert.ok(c.value!.points.length);
}));
test('whoever only waits for what’s being asked goes on being there until it’s settled', () => world(async (w) => {
  await addAll(w.env, ada, [holding('HVL.L')]); await add(w.env, tom, holding('HVL.L')); let go!: (x?: unknown) => void; w.hold.until = new Promise((ok) => { go = ok; }); const first = w.as(ada).quotes(['HVL.L']); while (!w.m.asked.length) await new Promise((ok) => setImmediate(ok));
  const kept: Promise<unknown>[] = [], his = pricesFor({ env: w.env, actor: tom, now: new Date(NOON), later: (p) => { kept.push(p); } }); assert.equal((await his.quotes(['HVL.L'], undefined, 30)).size, 0); let over = false; void Promise.all(kept).then(() => { over = true; }); await new Promise((ok) => setTimeout(ok, 5)); assert.equal(over, false); go(); await first; await Promise.all(kept); assert.ok((await w.as(tom).quotes(['HVL.L'])).get('HVL.L')); assert.equal(w.m.asked.length, 1);
}));
test('an old answer says it’s old, and since when; and after a week it’s no answer', () => world(async (w) => {
  await add(w.env, ada, holding('HVL.L')); await w.as(ada).quotes(['HVL.L']); w.m.goes(503);
  const old = (await w.as(ada, NOON + 2 * DAY).quotes(['HVL.L'])).get('HVL.L')!; assert.equal(old.stale, true); assert.ok(old.at >= NOON && old.at < NOON + MIN); assert.equal(old.value.price, 8.94); assert.equal((await w.as(ada, NOON + 2 * DAY).chart('HVL.L', 'day')).stale, true);
  assert.equal((await w.as(ada, NOON + 8 * DAY).quotes(['HVL.L'])).has('HVL.L'), false); await assert.rejects(w.as(ada, NOON + 8 * DAY).chart('HVL.L', 'day'), code('source_down'));
}));
test('nothing kept and no source: refused in words, never nought', () => world(async (w) => {
  await add(w.env, ada, holding('HVL.L')); w.m.goes(503); await assert.rejects(w.as(ada).chart('HVL.L', 'day'), (e: Refused) => e.code === 'source_down' && e.message === 'Prices aren’t answering. Try again in a few minutes.');
  const n = w.m.asked.length; await assert.rejects(w.as(ada, NOON + 5000).chart('HVL.L', 'day'), code('source_down')); assert.equal(w.m.asked.length, n, 'and not asked again at once'); w.m.goes(); assert.equal((await w.as(ada, NOON + MIN).chart('HVL.L', 'day')).value!.price, 8.94);
}));
test('404 is “no such thing”, and isn’t asked again that day; 429 is not', () => world(async (w) => {
  await many(w.env, ada, ['ZZ1.L', 'HVL.L']); const p = w.as(ada), q = await p.quotes(['ZZ1.L', 'HVL.L']); assert.equal(q.get('ZZ1.L'), null); assert.ok(q.get('HVL.L')); assert.deepEqual((await p.chart('ZZ1.L', 'day')).value, null);
  await w.as(ada, NOON + 23 * HOUR).chart('ZZ1.L', 'day'); assert.equal(asked(w, 'ZZ1.L'), 1); await w.as(ada, NOON + 25 * HOUR).chart('ZZ1.L', 'day'); assert.equal(asked(w, 'ZZ1.L'), 2);
  w.m.goes(429); await assert.rejects(w.as(ada).chart('TIDE.L', 'day'), code('source_down')); assert.equal((await w.as(ada).quotes(['KSTL'])).has('KSTL'), false, 'left out, not said to be nothing');
}));
test('one that’s said to have gone keeps its last price for a week, and says that’s old', () => world(async (w) => {
  await add(w.env, ada, holding('HVL.L')); await w.as(ada).quotes(['HVL.L']); const real = w.m.answer; w.m.answer = (u) => { real(u); return { status: 404, type: 'application/json', text: '{}' }; };
  for (const at of [NOON + HOUR, NOON + 2 * HOUR]) { const k = (await w.as(ada, at).quotes(['HVL.L'])).get('HVL.L')!; assert.deepEqual([k.value.price, k.stale], [8.94, true]); assert.ok(k.at >= NOON && k.at < NOON + MIN); } assert.equal(asked(w, 'HVL.L'), 2, 'once more, and then not that day');
  assert.equal((await w.as(ada, NOON + 8 * DAY).quotes(['HVL.L'])).get('HVL.L'), null); w.m.answer = real; assert.equal((await w.as(ada, NOON + 10 * DAY).quotes(['HVL.L'])).get('HVL.L')!.stale, false, 'and it’s back when it is');
}));
test('a half-made answer, or words where its numbers were: that one has no price, and the rest do', () => world(async (w) => {
  await many(w.env, ada, ['HVL.L', 'TIDE.L', 'HUSH.L']); w.m.goes('words', 1); const q = await w.as(ada).quotes(['HVL.L', 'TIDE.L', 'HUSH.L']); assert.deepEqual([...q].map(([s, k]) => [s, k!.value.price]), [['HVL.L', null], ['TIDE.L', 1.398], ['HUSH.L', null]]);
  assert.equal((await w.as(ada, NOON + 6 * MIN).quotes(['HVL.L'])).get('HVL.L')!.value.price, 8.94, 'asked again soon'); w.m.goes('half', 1); const h = (await w.as(ada, NOON + 8 * MIN).quotes(['HVL.L'])).get('HVL.L')!; assert.deepEqual([h.value.price, h.stale], [8.94, true]);
  w.m.goes('words', 1); const p = (await w.as(ada, NOON + 10 * MIN).quotes(['HVL.L'])).get('HVL.L')!; assert.deepEqual([p.value.price, p.stale], [8.94, true], 'one with no price never takes the place of one with'); assert.equal((await w.as(ada, NOON + 20 * MIN).quotes(['HVL.L'])).get('HVL.L')!.stale, false);
}));
test('one that’s had no price for over a week says so, and goes on saying so', () => world(async (w) => {
  await add(w.env, ada, holding('HVL.L')); await w.as(ada).quotes(['HVL.L']); w.m.sells('HVL.L', null); assert.equal((await w.as(ada, NOON + 2 * DAY).chart('HVL.L', 'day')).value!.price, 8.94);
  for (const s of [0, 5, 60]) { const k = await w.as(ada, NOON + 9 * DAY + s * 1000).chart('HVL.L', 'day'); assert.deepEqual([k.value!.price, k.stale], [null, false], `${s} seconds on`); } assert.equal(asked(w, 'HVL.L'), 3);
}));
test('what something has paid isn’t lost to an answer with nothing in it', () => world(async (w) => {
  await add(w.env, ada, holding('HVL.L')); const n = (await w.as(ada).history('HVL.L')).value!.divs.length; assert.ok(n > 5); w.m.goes('words', 1); const k = await w.as(ada, NOON + 2 * DAY).history('HVL.L'); assert.deepEqual([k.value!.divs.length, k.stale], [n, true]); await w.settled();
  const next = await w.as(ada, NOON + 2 * DAY + MIN).histories(['HVL.L']); assert.deepEqual([next.get('HVL.L')!.value.divs.length, next.get('HVL.L')!.stale], [n, false]);
}));
// (it's only let go afterwards, so that this comes back at all is the proof that it didn't wait)
test('a slow source: what’s kept is given in time, and the answer’s there for next time', () => world(async (w) => {
  await many(w.env, ada, ['HVL.L', 'TIDE.L']); await w.as(ada).quotes(['HVL.L']); let go = () => {}; w.hold.until = new Promise<void>((ok) => { go = ok; }); w.m.sells('HVL.L', 900);
  const q = await w.as(ada, NOON + 5 * MIN).quotes(['HVL.L', 'TIDE.L'], 'held', 60); assert.deepEqual([q.get('HVL.L')!.value.price, q.get('HVL.L')!.stale, q.has('TIDE.L')], [8.94, true, false]);
  go(); await w.settled(); const n = w.m.asked.length, next = await w.as(ada, NOON + 5 * MIN).quotes(['HVL.L', 'TIDE.L']); assert.deepEqual([next.get('HVL.L')!.value.price, next.get('TIDE.L')!.value.price, w.m.asked.length], [9, 1.398, n]);
}));
test('what each has done over the month comes from what’s kept, few enough to draw small, and is never asked for', () => world(async (w) => {
  await many(w.env, ada, ['HVL.L', 'TIDE.L']); const p = w.as(ada); assert.equal((await p.lately(['HVL.L', 'TIDE.L'])).size, 0); assert.equal(w.m.asked.length, 0); const kept = await p.chart('HVL.L', 'month'), n = w.m.asked.length, line = (await p.lately(['HVL.L', 'TIDE.L'])).get('HVL.L')!;
  assert.ok(line.length > 1 && line.length <= 24); assert.deepEqual(line, kept.value!.points.slice(-24).map((x) => x.price)); assert.equal((await w.as(ada, NOON + 5 * DAY).lately(['HVL.L'])).size, 0, 'days old, it says nothing of lately'); assert.equal(w.m.asked.length, n);
}));
test('tidying drops what was only looked at, and never what someone holds', () => world(async (w) => {
  await add(w.env, ada, holding('HVL.L')); await w.as(ada).quotes(['HVL.L']); await w.as(ada).chart('HVL.L', 'week'); await w.as(ada).chart('TIDE.L', 'day', 'looking'); const keys = async () => (await w.env.DB.prepare('SELECT key FROM prices ORDER BY key').all<{ key: string }>()).results.map((r) => r.key); assert.deepEqual(await keys(), ['chart:HVL.L:day', 'chart:HVL.L:week', 'chart:TIDE.L:day']);
  w.m.goes(503); await w.as(ada, NOON + 40 * DAY).quotes(['HVL.L']); await assert.rejects(w.as(ada, NOON + 40 * DAY).chart('HVL.L', 'week')); await w.settled(); await tidy(w.env, 'acc_ada', NOON + 70 * DAY); assert.deepEqual(await keys(), ['chart:HVL.L:day', 'chart:HVL.L:week'], 'it was wanted a month ago, though nothing could be said of it');
}));
test('what was only looked at is held once somebody holds it', () => world(async (w) => {
  const held = () => w.env.DB.prepare("SELECT held FROM prices WHERE key = 'chart:HVL.L:day'").first<number>('held'); await w.as(ada).chart('HVL.L', 'day'); assert.equal(await held(), null); await add(w.env, tom, holding('HVL.L')); await w.as(tom).quotes(['HVL.L']); await w.settled(); assert.ok(await held()); assert.equal(asked(w, 'HVL.L'), 1);
  await w.as(ada, NOON + HOUR).chart('HVL.L', 'day', 'looking'); assert.ok(await held(), 'and somebody looking doesn’t change that');
}));

/* ---- who may ask, and when ---- */
test('the 201st new name in a day is refused, through anything, and alike for one somebody else holds', () => world(async (w) => {
  await add(w.env, tom, holding('TIDE.L')); await add(w.env, ada, holding('HVL.L')); await w.as(tom).quotes(['TIDE.L']); assert.equal(await spent(w, tom), 0);
  await w.as(ada).chart('TIDE.L', 'day'); assert.equal(await spent(w, ada), 0, 'a kept answer doesn’t count'); for (let i = 0; i < 200; i += 10) await Promise.all(made(10, i).map((s) => w.as(ada).chart(s, 'day'))); assert.equal(await spent(w, ada), 200); await w.as(ada).chart('ZZ5.L', 'day').catch(() => {});
  const token: Actor = { ...ada, via: 'token', access: 'tok_1', scopes: ['money:read'] }, no = (e: Refused) => e.code === 'slow_down' && e.message === 'That’s as many new names as InFlite can look up in a day. What you have written down is still kept up to date.' && e.extra.retry! <= 12 * 3600 && e.extra.retry! > 12 * 3600 - 60, n = w.m.asked.length;
  for (const who of [ada, token, background(ada, 'system')]) for (const s of ['ZZ999.L', 'TIDE.L', 'ZZ5.L']) await assert.rejects(w.as(who).chart(s, 'day'), (e: Refused) => no(e) || (assert.fail(`${s}: ${e.code} ${e.extra.retry}`), false));
  await assert.rejects(w.as(ada).find('tide'), no); await assert.rejects(w.as(ada).chart('TIDE.L', 'year', 'held'), no, 'nor by saying it’s held'); assert.equal((await w.as(ada).quotes(['TIDE.L'])).size, 0); assert.equal(w.m.asked.length, n);
  assert.equal((await w.as(ada).quotes(['HVL.L'])).get('HVL.L')!.value.price, 8.94, 'what’s written down is still kept up to date'); assert.ok((await w.as(ada).chart('VWRL.L', 'year')).value, 'and so is what anyone may set theirs beside'); assert.ok((await w.as(tom).chart('KSTL', 'day')).value, 'and it’s nobody else’s'); assert.ok((await w.as(ada, NOON + 13 * HOUR).chart('KSTL', 'year')).value, 'until tomorrow, in London');
}));
test('what’s written down has an end too, for whoever goes on writing down others; what’s known already is still kept up to date', () => world(async (w) => {
  await many(w.env, ada, ['HVL.L', 'TIDE.L']); await w.as(ada).quotes(['HVL.L']); const n = () => w.env.DB.prepare("SELECT CAST(value AS INTEGER) AS n FROM cache WHERE key = 'new:2026-12-23:acc_ada'").first<number>('n'); assert.equal(await n(), 1); await w.as(ada, NOON + 2 * MIN).quotes(['HVL.L']); assert.equal(await n(), 1, 'asking again isn’t new'); assert.equal(await spent(w, ada), 0);
  await w.env.DB.prepare("UPDATE cache SET value = '1000' WHERE key LIKE 'new:%'").run(); const q = await w.as(ada, NOON + 4 * MIN).quotes(['HVL.L', 'TIDE.L']); assert.deepEqual([...q].map(([s, k]) => [s, k!.stale]), [['HVL.L', false]]); assert.equal(asked(w, 'TIDE.L'), 0); assert.ok((await w.as(ada, NOON + DAY).quotes(['TIDE.L'])).get('TIDE.L'));
}));
test('a source that’s down all morning doesn’t use up what they may write down; one that answers and can’t be made out does, and isn’t asked twice a minute', () => world(async (w) => {
  const all = ['HVL.L', 'TIDE.L', 'NLT.L'], n = async () => await w.env.DB.prepare("SELECT CAST(value AS INTEGER) AS n FROM cache WHERE key = 'new:2026-12-23:acc_ada'").first<number>('n') ?? 0; await many(w.env, ada, all);
  for (const [i, way] of ([503, 429, 503, 'half'] as const).entries()) { w.m.goes(way); await w.as(ada, NOON + i * 10 * MIN).quotes(all); await w.settled(); } assert.ok(w.m.asked.length >= 9); assert.equal(await n(), 0);
  const real = w.m.answer; w.m.answer = (u) => { real(u); return { status: 400, type: 'application/json', text: '{}' }; }; const was = w.m.asked.length; for (const s of [0, 60, 120, 300]) await w.as(ada, NOON + HOUR + s * 1000).quotes(['HVL.L']); await w.settled(); assert.deepEqual([w.m.asked.length - was, await n()], [1, 1]);
  w.m.answer = real; w.m.goes(); assert.equal((await w.as(ada, NOON + HOUR + 11 * MIN).quotes(all)).size, 3); assert.equal(await n(), 4);
}));
test('all at once, no more than 200 go', () => world(async (w) => {
  const all = await Promise.allSettled(made(230).map((s) => w.as(ada).chart(s, 'day'))); assert.equal(w.m.asked.length, 200); assert.equal(all.filter((r) => r.status === 'rejected' && code('slow_down')(r.reason)).length, 30); assert.ok(w.most() <= 2, `${w.most()} at once`);
}));
test('it’s the first hundred they’ve written down that are held, their own before what’s shared with them', () => world(async (w) => {
  await shared(w.env, 'spc_home', 'Home', [[ada, 'owner'], [tom, 'edit']]); for (let i = 0; i < 100; i += 50) await addAll(w.env, tom, made(50, i).map((s) => ({ ...holding(s), space: 'spc_home' }))); const later = '2026-12-02T09:00:00Z'; await add(w.env, ada, holding('ZZZ.L'), {}, later); await add(w.env, ada, watching('zzzz'), {}, later); await add(w.env, ada, { ...holding('no such: symbol!') });
  await w.as(ada).quotes(['ZZZ.L', 'ZZZZ', ...made(100)]); assert.equal(await spent(w, ada), 2, '98 of the shared ones, and her own two'); await usedUp(w, ada); const kept = await w.as(ada).quotes(['ZZZ.L', 'ZZZZ', ...made(100)]); assert.equal(kept.size, 100); assert.ok(kept.has('ZZZ.L') && kept.has('ZZZZ'), 'though hers came last'); await w.as(maya).chart('ZZ1.L', 'day'); assert.equal(await spent(w, maya), 0); await w.as(maya).chart('ZZ1.L', 'week'); assert.equal(await spent(w, maya), 1, 'nor does anyone learn from it what others have');
}));
test('what’s been sold is held last, and what’s been removed isn’t', () => world(async (w) => {
  await add(w.env, ada, holding('AAA.L', 0), {}, '2026-11-01T09:00:00Z'); await many(w.env, ada, made(100)); await usedUp(w, ada); const q = await w.as(ada).quotes(['AAA.L', ...made(100)]); assert.equal(q.size, 100); assert.ok(!q.has('AAA.L'));
  await add(w.env, tom, holding('HVL.L')); await usedUp(w, tom); assert.ok((await w.as(tom).quotes(['HVL.L'])).has('HVL.L')); await w.env.DB.prepare("UPDATE items SET deleted = ?1 WHERE owner = 'acc_tom'").bind(NOON).run(); assert.equal((await w.as(tom).quotes(['HVL.L'])).size, 0);
}));
test('somebody whose day has run out while they waited doesn’t take the answer from whoever joined them', () => world(async (w) => {
  await usedUp(w, tom, 198); let go = () => {}; w.hold.until = new Promise<void>((ok) => { go = ok; }); const his = Promise.allSettled(['ZZ1.L', 'ZZ2.L', 'KSTL'].map((s) => w.as(tom).chart(s, 'day'))); await new Promise((ok) => setTimeout(ok, 30)); assert.deepEqual(symbolsIn(w).sort(), ['ZZ1.L', 'ZZ2.L']);
  const hers = w.as(maya).chart('KSTL', 'day'); await new Promise((ok) => setTimeout(ok, 30)); go(); assert.equal((await hers).value!.price, 188.92); const third = (await his)[2]!; assert.ok(third.status === 'rejected' && code('slow_down')(third.reason)); assert.equal(await spent(w, maya), 1);
}));
test('1,000 made-up symbols from one account don’t delay another’s, looked up or written down', () => world(async (w) => {
  await many(w.env, tom, made(1000)); await add(w.env, ada, holding('HVL.L')); const real = w.m.answer; w.m.answer = (u) => real(u); let n = 0; const his = Promise.all([w.as(tom).quotes(made(1000)), ...made(100, 2000).map((s) => w.as(tom).chart(s, 'day').catch(() => { n++; }))]);
  await new Promise((ok) => setTimeout(ok, 30)); const before = w.m.asked.length; await w.as(ada).quotes(['HVL.L'], 'held', 2500); const place = symbolsIn(w).indexOf('HVL.L') - before; assert.ok(place >= 0 && place <= 8, `${place} went first`); await his; assert.ok(w.m.asked.length <= 301, `${w.m.asked.length}`); assert.ok(w.most() <= 6);
}));
test('the line: what’s held before what’s looked at, and whoever has fewest being asked', async () => {
  const line = new Line(), order: string[] = [], open: (() => void)[] = [], go = (who: string, why: 'held' | 'looking', name = who) => { const p: Place = { who, why }; return [p, line.turn(p, () => { order.push(name); return new Promise<void>((ok) => { open.push(ok); }); })] as const; }, tick = () => new Promise((ok) => setImmediate(ok));
  const all = [...Array.from({ length: 4 }, () => go('tom', 'looking')), ...Array.from({ length: 6 }, () => go('tom', 'held')), go('ada', 'held'), go('maya', 'looking')]; await tick(); assert.deepEqual(order, ['tom', 'tom', 'tom', 'tom', 'tom', 'tom'], 'two looking, and four held');
  open.shift()!(); await tick(); assert.equal(order.at(-1), 'ada', 'she has none being asked, and he has five'); for (let i = 0; i < 20; i++) { open.shift()?.(); await tick(); } assert.equal(order.length, 12); assert.ok(order.indexOf('maya') === 9 || order.slice(9).includes('maya')); await Promise.all(all.map((x) => x[1]));
});
test('one that was only looked at, and is now wanted by somebody who holds it, waits as long as what’s held does', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'] }); const line = new Line(), open: (() => void)[] = [], tick = async (s: number) => { for (let i = 0; i < s; i++) { t.mock.timers.tick(1000); await new Promise((ok) => setImmediate(ok)); } }, busy = Array.from({ length: 6 }, () => line.turn({ who: 'tom', why: 'held' }, () => new Promise<void>((ok) => { open.push(ok); })));
  const p: Place = { who: 'tom', why: 'looking' }, his = line.turn(p, async () => 'it').catch((e: unknown) => e), other = line.turn({ who: 'maya', why: 'looking' }, async () => 'it').catch((e: unknown) => e); await tick(8); p.why = 'held'; line.next(); await tick(4); assert.ok(code('source_down')(await other), 'one that’s still only looked at has given up'); open[0]!(); await tick(0); assert.equal(await his, 'it'); for (const f of open) f(); await Promise.all(busy);
});
test('six whose calls were cut off, and never said so, hold nobody up for long', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'] }); const line = new Line(); for (let i = 0; i < 6; i++) void line.turn({ who: 'tom', why: 'held' }, () => new Promise(() => {})); const hers = line.turn({ who: 'ada', why: 'held' }, async () => 'it').catch((e: unknown) => e); for (let i = 0; i < 22; i++) { t.mock.timers.tick(1000); await new Promise((ok) => setImmediate(ok)); } assert.equal(await hers, 'it');
});
test('one that’s waiting to be looked at goes first once somebody who holds it wants it', () => world(async (w) => {
  await add(w.env, ada, holding('HVL.L')); let go = () => {}; w.hold.until = new Promise<void>((ok) => { go = ok; }); const looks = ['ZZ1.L', 'ZZ2.L', 'ZZ3.L', 'HVL.L'].map((s) => w.as(tom).chart(s, 'day')); await new Promise((ok) => setTimeout(ok, 30)); assert.deepEqual(symbolsIn(w).sort(), ['ZZ1.L', 'ZZ2.L']);
  const hers = w.as(ada).quotes(['HVL.L']); await new Promise((ok) => setTimeout(ok, 30)); assert.equal(symbolsIn(w).at(-1), 'HVL.L'); go(); assert.ok((await hers).get('HVL.L')); await Promise.all(looks); assert.equal(asked(w, 'HVL.L'), 1); assert.equal(await spent(w, tom), 3, 'and that one wasn’t his');
}));
test('after a 429 nothing is asked until the wait’s over, and it doubles; then what’s held goes first, and looking waits', () => world(async (w) => {
  await many(w.env, ada, ['HVL.L', 'TIDE.L', 'NLT.L', 'OAK.L', 'KSTL', 'MPLW', 'FJR.DE', 'HUSH.L']); await w.as(ada).quotes(['HVL.L']); w.m.goes(429); const wait = () => w.env.DB.prepare("SELECT CAST(value AS INTEGER) AS value, until FROM prices WHERE key LIKE 'wait:%'").first<{ value: number; until: number }>();
  const all = ['HVL.L', 'TIDE.L', 'NLT.L', 'OAK.L', 'KSTL', 'MPLW', 'FJR.DE', 'HUSH.L'], t = NOON + 2 * MIN; let n = w.m.asked.length; const q = await w.as(ada, t).quotes(all); assert.deepEqual([...q.keys()], ['HVL.L']); assert.equal(q.get('HVL.L')!.stale, true); assert.ok(w.m.asked.length - n <= 6, 'those already in the line go no further'); assert.equal((await wait())!.value, MIN, 'six turned away at once are turned away once');
  n = w.m.asked.length; await w.as(ada, t + 55e3).quotes(all); await assert.rejects(w.as(tom, t + 55e3).chart('KSTL', 'day'), code('source_down')); assert.equal((await w.as(tom, t + 55e3).chart('HVL.L', 'day')).stale, true); assert.equal(w.m.asked.length, n); assert.equal(await spent(w, tom), 0);
  await assert.rejects(w.as(tom, t + 70e3).chart('KSTL', 'day'), code('source_down')); assert.equal(w.m.asked.length, n, 'looking goes on waiting'); await w.as(ada, t + 70e3).quotes(['TIDE.L']); assert.equal(w.m.asked.length, n + 1); assert.equal((await wait())!.value, 2 * MIN);
  let at = t + 70e3; for (const m of [4, 8, 16, 32, 60, 60]) { at = (await wait())!.until + 1000; await w.as(ada, at).quotes(['TIDE.L']); assert.equal((await wait())!.value, m * MIN); }
  w.m.goes(); at = (await wait())!.until + 1000; await assert.rejects(w.as(tom, at).chart('KSTL', 'day'), code('source_down')); assert.ok((await w.as(ada, at).quotes(['TIDE.L'])).get('TIDE.L')); assert.equal(await wait(), null); assert.ok((await w.as(tom, at).chart('KSTL', 'day')).value, 'one good answer opens it to all');
}));
test('turned away once among good answers, those still in the line go no further; and it’s left as long as it asks', () => world(async (w) => {
  const all = ['HVL.L', 'TIDE.L', 'NLT.L', 'OAK.L', 'KSTL', 'MPLW', 'FJR.DE', 'HUSH.L']; await many(w.env, ada, all); w.m.goes(429, 1); await w.as(ada).quotes(all); assert.equal(w.m.asked.length, 6);
  const told = (after: number, sent: number) => turnedAway(w.env.DB, 'x', sent, sent, after); assert.equal((await told(0, NOON)).value, MIN); assert.equal((await told(20 * MIN, NOON + HOUR)).value, 20 * MIN); assert.equal((await told(9 * HOUR, NOON + 2 * HOUR)).value, HOUR);
}));
test('that time passing opens it to all as well', () => world(async (w) => {
  w.m.goes(429, 1); await assert.rejects(w.as(tom).chart('KSTL', 'day'), code('source_down')); await assert.rejects(w.as(tom, NOON + 90e3).chart('KSTL', 'day'), code('source_down')); assert.equal(w.m.asked.length, 1); assert.ok((await w.as(tom, NOON + 130e3).chart('KSTL', 'day')).value);
}));
test('another copy of the Worker that’s been turned away is heeded here', () => world(async (w) => {
  await add(w.env, ada, holding('HVL.L')); await w.env.DB.prepare("INSERT INTO prices (key, value, at, until, held) VALUES ('wait:yahoo', '60000', ?1, ?1 + 60000, ?1)").bind(NOON).run(); await assert.rejects(w.as(ada).chart('HVL.L', 'day'), code('source_down')); assert.equal(w.m.asked.length, 0); assert.ok((await w.as(ada).rates(['USD'])).value.per.USD, 'and the bank isn’t them');
}));
test('when nothing answers it stops asking for a little, not eight seconds for each', () => world(async (w) => {
  const all = ['HVL.L', 'TIDE.L', 'NLT.L', 'OAK.L', 'KSTL', 'MPLW', 'FJR.DE', 'HUSH.L', '^FTSE', 'SPY', 'ISF.L', 'VWRL.L', '^GSPC', 'BTC-USD']; await many(w.env, ada, all); w.m.goes(503); assert.equal((await w.as(ada).quotes(all)).size, 0); assert.ok(w.m.asked.length < all.length, `${w.m.asked.length}`);
  w.m.goes(); const n = w.m.asked.length; await w.as(ada, NOON + 10e3).quotes(all); assert.equal(w.m.asked.length, n); assert.equal((await w.as(ada, NOON + MIN).quotes(all)).size, all.length);
}));
test('things it can’t make out, however many someone has written down, aren’t it not answering', () => world(async (w) => {
  await many(w.env, tom, made(12)); await add(w.env, ada, holding('HVL.L')); const real = w.m.answer; w.m.answer = (u) => /ZZ\d*[02468]\.L/.test(String(u)) ? { status: 400, type: 'application/json', text: '{}' } : /ZZ/.test(String(u)) ? { status: 200, type: 'application/json', text: '{"chart":{"result":[{}]}}' } : real(u);
  assert.equal((await w.as(tom).quotes(made(12))).size, 0); assert.equal((await w.as(ada).quotes(['HVL.L'])).get('HVL.L')!.value.price, 8.94);
}));
test('no request holds an account, a name or an amount, and nor does what’s kept', () => world(async (w) => {
  const a: Actor = { ...ada, account: 'acc_9f8e7d', name: 'Ada Example', email: 'ada@home.example' } as Actor; await add(w.env, a, { type: 'money', title: 'My secret nest egg', data: { kind: 'holding', amount: 7654321, currency: 'GBP', symbol: 'HVL.L', units: 4321, cost: 1234567 } }); const p = w.as(a);
  await p.quotes(['HVL.L']); await p.charts(['HVL.L'], 'year'); await p.histories(['HVL.L']); await p.find('Harbour'); await p.stories('HVL.L'); await p.rates(['USD']); assert.ok(w.sent.length >= 6);
  const kept = JSON.stringify((await w.env.DB.prepare('SELECT key FROM prices').all()).results); for (const s of [...w.sent.map((x) => JSON.stringify(x)), kept]) assert.doesNotMatch(s, /9f8e7d|Ada|secret|7654321|4321|1234567|home\.example|cookie|authorization/i); for (const x of w.sent) assert.ok((x.init as RequestInit).signal, 'and none waits for ever');
}, { PRICES_NEWS: 'yes' }));
test('a symbol goes in an address as one, and what isn’t one goes nowhere', () => world(async (w) => {
  await w.as(ada).chart('^FTSE', 'day'); assert.match(w.sent[0]!.url, /\/v8\/finance\/chart\/%5EFTSE\?/); const n = w.sent.length; for (const s of ['../x', 'A B', 'a;b', '', 'x'.repeat(30), 'HVL.L?x=1']) { assert.equal((await w.as(ada).chart(s, 'day')).value, null); assert.equal((await w.as(ada).quotes([s])).get(s), null); } assert.equal(w.sent.length, n); assert.ok((await w.as(ada).quotes([' hvl.l '])).get(' hvl.l '), 'as it was typed');
}));

/* ---- the rest of it ---- */
test('a hundred characters are never cut through the middle of one, and finding nothing isn’t said of a source that’s gone', () => world(async (w) => {
  assert.deepEqual((await w.as(ada).find('a'.repeat(99) + '🐟🐟')).value, []); assert.ok(decodeURIComponent(w.sent[0]!.url).includes('a🐟&')); assert.equal((await w.as(ada).find('bitcoin')).value[0]!.name, 'Bitcoin', 'the name its page has');
  w.m.answer = () => ({ status: 404, type: 'text/html', text: 'no' }); await assert.rejects(w.as(ada).find('Harbour'), code('source_down'));
}));
test('news by a name of one word is the caller’s to say is theirs, and by a symbol never is', () => world(async (w) => {
  const read = () => spent(w, ada, undefined, 'news-asked'); await w.as(ada).stories('Oakmere', 'held'); assert.equal(await read(), 0); await w.as(ada).stories('OAK.L', 'held'); assert.equal(await read(), 1); await w.as(ada).stories(' TIDE.L ', 'held'); assert.equal(await read(), 2, 'with a space beside it or not'); assert.equal(await spent(w, ada), 0);
}, { PRICES_NEWS: 'yes' }));
test('what it has paid and how it has split; and an index is never asked', () => world(async (w) => {
  const p = w.as(ada), h = await p.history('TIDE.L'); assert.deepEqual(h.value!.splits, [{ on: '2026-06-03', times: 10 }]); assert.equal(h.value!.divs.at(-1)!.amount, .024); assert.deepEqual((await p.history('KSTL')).value, { divs: [], splits: [] }); assert.equal((await p.history('ZZ1.L')).value, null);
  const n = w.m.asked.length, all = await p.histories(['^FTSE', 'BTC-USD', 'USDGBP=X', 'TIDE.L', 'ZZ1.L']); assert.equal(w.m.asked.length, n); assert.deepEqual([...all].map(([s, k]) => [s, k?.value.divs.length ?? null]), [['^FTSE', 0], ['BTC-USD', 0], ['USDGBP=X', 0], ['TIDE.L', 10], ['ZZ1.L', null]]);
}));
test('finding: one question as it’s typed, kept a day, and what isn’t bought and sold is left out', () => world(async (w) => {
  const p = w.as(ada), f = await p.find('  northern   lights '); assert.deepEqual(f.value, [{ symbol: 'NLT.L', name: 'Northern Lights', kind: 'trust', where: 'London' }]); await p.find('Northern Lights'); assert.equal(w.m.asked.length, 1); assert.deepEqual((await p.find('nothing like this')).value, []); assert.deepEqual((await p.find('')).value, []); assert.equal(w.m.asked.length, 2);
}));
test('without its setting there’s no news, and nothing’s asked', () => world(async (w) => { const p = w.as(ada); assert.equal(p.news, false); assert.deepEqual((await p.stories('HVL.L')).value, []); assert.equal(w.sent.length, 0); }));
/** Only what's asked for news, or only what isn't, goes wrong. */
const breaks = (w: World, news: boolean, status: number) => { const real = w.m.answer; w.m.answer = (u) => /[?&]newsCount=[1-9]/.test(String(u)) === news ? (real(u), { status, type: 'text/plain', text: 'no' }) : real(u); return () => { w.m.answer = real; }; }, NEWS = { PRICES_NEWS: 'yes' };
test('however much news someone reads in a day, they can still look up a price; and when that’s used up there’s still news', () => world(async (w) => {
  for (let i = 0; i < 200; i += 10) await Promise.all(made(10, i).map((s) => w.as(ada).stories(s))); await assert.rejects(w.as(ada).stories('OAK.L'), code('slow_down')); assert.deepEqual([await spent(w, ada, undefined, 'news-asked'), await spent(w, ada)], [200, 0]);
  assert.equal((await w.as(ada).chart('OAK.L', 'day')).value!.symbol, 'OAK.L'); assert.equal((await w.as(ada).find('Harbour')).value.length, 1); assert.equal(await spent(w, ada), 2); assert.ok((await w.as(tom).stories('OAK.L')).value.length, 'nor is it anyone else’s');
  await w.env.DB.prepare("UPDATE cache SET value = '200' WHERE key LIKE 'asked:%'").run(); await assert.rejects(w.as(ada).chart('TIDE.L', 'day'), code('slow_down')); await w.env.DB.prepare("DELETE FROM cache WHERE key LIKE 'news-asked:%'").run(); assert.ok((await w.as(ada).stories('TIDE.L')).value.length);
}, NEWS));
test('news of what’s held that nothing was known of is counted apart from its price too', () => world(async (w) => {
  await add(w.env, ada, holding('HVL.L')); await w.as(ada).stories('HVL.L', 'held'); assert.deepEqual([await spent(w, ada, undefined, 'news-new'), await spent(w, ada, undefined, 'new'), await spent(w, ada, undefined, 'news-asked')], [1, 0, 0]); await w.as(ada).quotes(['HVL.L']); assert.equal(await spent(w, ada, undefined, 'new'), 1);
}, NEWS));
test('finding out what a thing is, for its news, uses up none of a day’s prices, nor a turn of theirs, and is asked once', () => world(async (w) => {
  assert.deepEqual(await w.as(ada).named('nlt.l'), { name: 'Northern Lights', kind: 'trust' }); assert.deepEqual([await spent(w, ada), await spent(w, ada, undefined, 'news-asked')], [0, 1]); await w.as(tom).named('NLT.L'); assert.equal(w.m.asked.length, 1); assert.equal(await w.as(ada).named('ZZ1.L'), null); assert.equal(await w.as(ada).named('no such thing'), null);
  // (whatever a price of it has said already will do, however old, and nothing's asked)
  await w.as(ada).chart('OAK.L', 'day'); const n = w.m.asked.length; assert.equal((await w.as(ada, NOON + 3 * DAY).named('OAK.L'))!.name, (await w.as(ada).chart('OAK.L', 'day')).value!.name); assert.equal(w.m.asked.length, n);
  const mend = breaks(w, false, 429); await assert.rejects(w.as(ada).named('TIDE.L'), code('source_down')); mend(); assert.ok((await w.as(ada).chart('TIDE.L', 'day')).value, 'nor is a price kept from anyone when it’s turned away');
}, NEWS));
test('news that turns us away, or doesn’t answer, stops no price; while prices do, no news is asked for', () => world(async (w) => {
  const all = ['HVL.L', 'TIDE.L', 'NLT.L', 'OAK.L', 'KSTL', 'MPLW', 'FJR.DE']; await many(w.env, ada, all); let mend = breaks(w, true, 429); await assert.rejects(w.as(ada).stories('HVL.L', 'held'), code('source_down')); assert.equal((await w.as(ada).quotes(all)).size, all.length); assert.ok((await w.as(tom).chart('ISF.L', 'day')).value, 'nor one that’s only looked at');
  const n = w.m.asked.length; await assert.rejects(w.as(ada, NOON + 30e3).stories('TIDE.L', 'held'), code('source_down')); assert.equal(w.m.asked.length, n, 'it’s left alone for as long as it asked'); mend(); assert.ok((await w.as(ada, NOON + 2 * MIN).stories('TIDE.L', 'held')).value.length);
  mend = breaks(w, true, 503); for (const s of all) await w.as(ada, NOON + HOUR).stories(s, 'held').catch(() => {}); assert.equal([...(await w.as(ada, NOON + HOUR).quotes(all)).values()].filter((k) => k && !k.stale).length, all.length); mend();
  mend = breaks(w, false, 429); await w.as(ada, NOON + 2 * HOUR).quotes(['HVL.L']); const m = w.m.asked.length; await w.as(ada, NOON + 2 * HOUR).stories('OAK.L', 'held').catch(() => {}); await assert.rejects(w.as(tom, NOON + 2 * HOUR).stories('ISF.L'), code('source_down')); assert.equal(w.m.asked.length, m); mend();
}, NEWS));
test('a price never waits behind news, and only two of news are asked for at once', () => world(async (w) => {
  let go!: () => void; await many(w.env, ada, made(9)); await add(w.env, tom, holding('HVL.L')); w.hold.until = new Promise<void>((f) => { go = f; }); const reads = made(9).map((s) => w.as(ada).stories(s, 'held')); await new Promise((ok) => setTimeout(ok, 30)); assert.equal(w.m.asked.length, 2);
  const his = w.as(tom).quotes(['HVL.L']); await new Promise((ok) => setTimeout(ok, 30)); assert.deepEqual([w.m.asked.length, symbolsIn(w).at(-1)], [3, 'HVL.L'], 'it’s sent at once'); go(); assert.ok((await his).get('HVL.L')); await Promise.all(reads); assert.equal(w.m.asked.length, 10);
}, NEWS));
test('news is asked of everywhere, not of Britain, where London’s companies have none; a name is still looked for here first', () => world(async (w) => {
  const asked = () => new URL(w.m.asked.at(-1)!).searchParams; await w.as(ada).stories('HVL.L'); assert.deepEqual([asked().get('q'), asked().has('region'), asked().has('lang')], ['HVL.L', false, false]); await w.as(ada).find('Harbour'); assert.equal(asked().get('region'), 'GB');
}, NEWS));
test('stories: their words made plain, and only over a safe address', () => world(async (w) => {
  const s = await w.as(ada).stories('HVL.L'); assert.equal(s.value[0]!.title, 'Harbour & Vale plc says its year went as it hoped'); assert.equal(s.value[0]!.by, 'The Example Ledger'); assert.deepEqual(s.value[0]!.about, ['HVL.L']); assert.equal(await spent(w, ada, undefined, 'news-asked'), 1);
  w.m.answer = () => ({ status: 200, type: 'application/json', text: JSON.stringify({ news: [{ title: 'Fish &amp; chips', link: 'http://plain.example/a', providerPublishTime: S }, { title: 'Bad', link: 'javascript:alert(1)', providerPublishTime: S }, { title: 'Fish &amp; chips', publisher: 'A &#39;paper', link: 'https://safe.example/a', providerPublishTime: S, relatedTickers: ['hvl.l', 4, 'not one!'] }, { title: '', link: 'https://safe.example/b', providerPublishTime: S }, null, 7] }) });
  assert.deepEqual((await w.as(ada).stories('^FTSE')).value, [{ title: 'Fish & chips', url: 'https://safe.example/a', by: 'A \'paper', at: NOON, about: ['HVL.L'] }]);
}, { PRICES_NEWS: 'yes' }));
test('rows that none of can be made out aren’t nothing found; ones that aren’t bought and sold here are', () => world(async (w) => {
  const says = (o: object) => { w.m.answer = () => ({ status: 200, type: 'application/json', text: JSON.stringify(o) }); }, p = w.as(ada);
  says({ quotes: [{ ticker: 'HVL.L', type: 'EQUITY' }, null] }); await assert.rejects(p.find('harbour'), code('source_down')); says({ quotes: [{ symbol: 'HVL.L261218C00009000', quoteType: 'OPTION' }] }); assert.deepEqual((await p.find('harbour options')).value, []); says({ quotes: [{ nothing: 1 }, { symbol: 'HVL.L', quoteType: 'EQUITY', longname: 'Harbour' }] }); assert.equal((await p.find('harbour and vale')).value.length, 1);
  says({ news: [{ headline: 'x' }] }); await assert.rejects(p.stories('OAK.L'), code('source_down')); says({ news: [] }); assert.deepEqual((await p.stories('TIDE.L')).value, []);
}, { PRICES_NEWS: 'yes' }));
test('it’s left for as long as it says, and an older answer never takes a newer one’s place', () => world(async (w) => {
  const real = globalThis.fetch; globalThis.fetch = (async () => new Response('no', { status: 429, headers: { 'retry-after': '1200' } })) as typeof fetch; await add(w.env, ada, holding('HVL.L')); await assert.rejects(w.as(ada).chart('HVL.L', 'day'), code('source_down')); globalThis.fetch = real; assert.equal(await w.env.DB.prepare("SELECT CAST(value AS INTEGER) AS n FROM prices WHERE key = 'wait:yahoo'").first('n'), 20 * MIN);
  await w.as(ada, NOON + 21 * MIN).quotes(['HVL.L']); const at = NOON + HOUR; await w.env.DB.prepare("UPDATE prices SET at = ?1, until = ?2 WHERE key = 'chart:HVL.L:day'").bind(at, NOON).run(); await w.as(ada, NOON + 30 * MIN).quotes(['HVL.L']); assert.equal(asked(w, 'HVL.L'), 2); assert.equal(await w.env.DB.prepare("SELECT at FROM prices WHERE key = 'chart:HVL.L:day'").first('at'), at);
}));
test('it asks where it’s told to', async () => { const s = sourceOf({ PRICES_URL: 'https://prices.example/x/' } as unknown as Env), real = globalThis.fetch, urls: string[] = []; globalThis.fetch = (async (u: string) => { urls.push(u); return new Response(null, { status: 404 }); }) as typeof fetch; try { assert.equal(await s.chart('HVL.L', 'week'), null); } finally { globalThis.fetch = real; } assert.deepEqual(urls, ['https://prices.example/x/v8/finance/chart/HVL.L?range=5d&interval=30m&includePrePost=false']); });
test('one there’s no such thing as is still that a day later, when nobody’s answering', () => world(async ({ m, as, env }) => {
  await add(env, ada, holding('ZZTOP.L')); assert.equal((await as(ada).quotes(['ZZTOP.L'])).get('ZZTOP.L'), null); m.goes(503); const later = await as(ada, NOON + 26 * HOUR).quotes(['ZZTOP.L']); assert.equal(later.has('ZZTOP.L'), true); assert.equal(later.get('ZZTOP.L'), null);
  assert.equal((await as(ada, NOON + 40 * DAY).quotes(['ZZTOP.L'])).has('ZZTOP.L'), false);
}));
