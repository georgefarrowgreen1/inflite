// One company or fund, its chart, and what someone's investments have been worth over time. What can be asked for is a symbol, and
// what leaves here is only that: never whose it is, or how many there are.
import { Refused, type ItemOf } from '@inflite/contract';
import { iso, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { pricesFor, type Chart, type History, type Kept } from '../prices/index.ts';
import { pairOf } from '../prices/rates.ts';
import { sessionOf } from '../prices/session.ts';
import { toItem, visible, type Row } from '../store.ts';
import { theirs } from './find.ts';
import { marked, yearDivs } from './income.ts';
import { dayAt, zoneOr } from './when.ts';
import { against, asSaid, chartFor, daysOf, symbolOf, thingOf, through, type Past } from './worth.ts';

const LONDON = 'Europe/London', to2 = (n: number) => Math.round(n * 100) / 100 || 0, noSuch = () => new Refused('not_found', 'InFlite has no prices for that.');
/** Each market offered to be set beside theirs, by a fund that follows it, so that its dividends count as theirs do. (Three that anyone may ask for, so they say nothing of who holds what.) */
const MARKETS: Record<string, string> = { 'ISF.L': 'FTSE 100', 'VWRL.L': 'All the world', SPY: 'S&P 500' };
/** How long a line waits for all its charts. What's late is in the next one. */
const WAIT = 8000;

/** With whatever gives the prices: the one there is, or one a test makes up. */
export const investWith = (from: typeof pricesFor): Pick<Handlers<'core', Env>, 'money.company' | 'money.chart' | 'money.worth'> => ({
  async 'money.company'(c) {
    const { symbol } = c.query, prices = from(c), item = (await theirs(c.env.DB, c.actor, [symbol])).get(symbol) ?? null, why = item ? 'held' : 'looking', now = +c.now, today = dayAt(LONDON, now);
    // (its price is what it's for: the page still opens when its dividends aren't to be had, and says that it's behind)
    const [{ value: q, stale }, history] = await Promise.all([prices.chart(symbol, 'day', why), prices.history(symbol, why).catch(() => null)]); if (!q) throw noSuch();
    const divs = marked(history?.value?.divs ?? []).filter((d) => d.on <= today), last = divs.at(-1), change = q.price === null || q.before === null ? null : q.price - q.before;
    return {
      symbol: q.symbol, name: q.name || q.symbol, kind: q.kind, quoted: q.currency, where: q.where, price: q.price, change: change === null ? null : +change.toFixed(6), percent: change === null || !q.before ? null : to2(change / q.before * 100), day: q.day, year: q.year, at: q.time === null ? null : iso(q.time), session: sessionOf(q, now, stale), stale: stale || !history || history.stale, credit: prices.credit,
      dividend: last ? { year: +yearDivs(divs, today).reduce((n, d) => n + d.amount, 0).toPrecision(10), each: last.amount, last: last.on } : null, splits: history?.value?.splits ?? [], item,
    };
  },
  async 'money.chart'(c) {
    const { symbol, range } = c.query, why = (await theirs(c.env.DB, c.actor, [symbol])).has(symbol) ? 'held' : 'looking', { value: v, stale } = await from(c).chart(symbol, range, why); if (!v) throw noSuch();
    return { quoted: v.currency, points: v.points.map((p) => ({ at: iso(p.at), price: p.price })), before: v.before, at: v.time === null ? null : iso(v.time), stale };
  },
  async 'money.worth'(c) {
    const db = c.env.DB, { range: span, with: beside } = c.query, zone = zoneOr(c.actor.zone), until = Date.now() + WAIT, left = () => Math.max(0, until - Date.now()), range = chartFor[span];
    const { results } = await db.prepare("SELECT * FROM items WHERE deleted IS NULL AND type = 'money' AND space IN (SELECT value FROM json_each(?1)) AND json_extract(data, '$.kind') = 'holding' ORDER BY space <> ?2, title, id").bind(JSON.stringify(await visible(db, c.actor)), c.actor.account).all<Row>(), all = results.map((r) => thingOf(toItem(r, c.actor) as ItemOf<'money'>, zone));
    // (only what can be drawn back is asked about: something with no day it was bought is named, whatever its price has done, and what was all sold before the first day isn't in it)
    const days = daysOf(span, dayAt(LONDON, +c.now)), symbols = [...new Set(all.filter((t) => !asSaid(t) && (t.data.trades?.length ? t.data.units !== 0 || t.data.trades.some((x) => x.on > days[0]!) : t.data.since)).map((t) => symbolOf(t.data)!))]; if (!symbols.length) { const none = through(all, NOTHING, days); return { points: none.points, left: none.left, against: null, stale: false }; }
    const prices = from(c), other = beside === undefined ? null : { symbol: beside, why: MARKETS[beside] || symbols.includes(beside) || (await theirs(db, c.actor, [beside])).has(beside) ? 'held' as const : 'looking' as const };
    const [charts, quotes, its] = await Promise.all([prices.charts(symbols, range, 'held', left()), prices.quotes(symbols, 'held', left()),
      // (a day's looking used up is said, but not of a market that was offered. One that isn't answering leaves theirs to be seen without it)
      other && prices.chart(other.symbol, range, other.why).catch((e: unknown) => { if (e instanceof Refused && e.code === 'slow_down' && !MARKETS[other.symbol]) throw e; return null; })]);
    const both = new Map<string, Kept<Chart> | null>(charts); if (other && its?.value) both.set(other.symbol, its as Kept<Chart>);
    const abroad = [...new Set([...both.values()].flatMap((x) => x && x.value.currency !== 'GBP' ? [x.value.currency] : []))], [byPair, rates, histories] = await Promise.all([abroad.length ? prices.charts(abroad.map(pairOf), range, 'held', left()) : new Map<string, Kept<Chart> | null>(), prices.rates([...new Set([...abroad, ...all.flatMap((t) => t.data.quoted && t.data.quoted !== 'GBP' ? [t.data.quoted] : [])])], left()), other ? prices.histories([...new Set([...symbols, other.symbol])], 'held', left()) : new Map<string, Kept<History> | null>()]);
    const past: Past = { charts: both, quotes, rates, pairs: new Map(abroad.flatMap((x) => { const p = byPair.get(pairOf(x)); return p === undefined ? [] : [[x, p]]; })) }, t = through(all, past, days);
    // (what wasn't there in time is fetched all the same, so it's worth asking again)
    const late = symbols.some((s) => !charts.has(s)) || abroad.some((x) => !past.pairs.has(x)) || (!!other && (!its || [...symbols, other.symbol].some((s) => !histories.has(s))));
    return { points: t.points, left: t.left, against: other && its?.value ? against(t, { symbol: other.symbol, name: MARKETS[other.symbol] ?? its.value.name }, past, histories) : null, stale: t.stale || late };
  },
});
const NOTHING: Past = { charts: new Map(), pairs: new Map(), quotes: new Map(), rates: { value: { on: '', per: {} }, at: 0, stale: false } };
export const investViews = investWith(pricesFor);
