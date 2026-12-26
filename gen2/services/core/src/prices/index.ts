// Prices, and what's known of what has one: the shapes that the reader of them, and everything that uses it, is written to.
// Whoever gives them is one file behind `Source` (source.ts), so that another can take its place. It's sent symbols and
// search words, and never a name, an account or an amount. `pricesFor` is the only way to it: what's kept, who may ask, and when
// it's left alone are all behind that.
import { MARKETS } from '@inflite/contract';
import type { Ctx } from '../env.ts';
import { visible } from '../spaces.ts';
import { DAY, HOUR, MIN, dayAt } from '../views/when.ts';
import { Keeper, type Ask } from './keep.ts';
import { RATES_AT, isPair, readRates } from './rates.ts';
import { goodUntil } from './session.ts';
import { SYMBOL, got, sourceOf } from './source.ts';

/** A stretch of a chart. */
export type Range = 'day' | 'week' | 'month' | 'year' | 'five';
export type Kind = 'share' | 'trust' | 'fund' | 'index' | 'crypto' | 'currency';
/** What one is selling for. Prices are in the main unit of `currency`: pounds, never pence. */
export interface Quote {
  symbol: string; name: string; kind: Kind; currency: string; /** the exchange, as people know it: London */ where: string; /** whose clock its days are by */ zone: string;
  price: number | null; /** its last close */ before: number | null; /** when that was its price, in ms */ time: number | null;
  day: { low: number; high: number } | null; year: { low: number; high: number } | null; /** today's hours at its market, in ms; null when the source doesn't say */ hours: { from: number; to: number } | null;
}
/** (In a chart that's longer than a day, `before` is the last close before its first point.) */
export interface Chart extends Quote { range: Range; /** oldest first, and never more than 400; `at` in ms */ points: { at: number; price: number }[] }
/** A dividend, a share, in the currency it's sold in: `on` is the day it went ex-dividend. Both these are as today's shares, whatever has split since. */
export interface Paid { on: string; amount: number }
/** One became `times`: 10 for a split of 10 for 1, 0.1 for 1 for 10. */
export interface Split { on: string; times: number }
export interface History { divs: Paid[]; splits: Split[] }
export interface Found { symbol: string; name: string; kind: Kind; where: string; currency?: string }
export interface Story { title: string; url: string; by: string; at: number; about: string[] }
/** Whoever gives the prices. Null is "there's no such thing"; one that isn't answering throws. */
export interface Source {
  id: string; /** said wherever its prices are */ credit: string; /** whether it has news to give, and may */ news: boolean; /** said beside its news */ told: string;
  chart(symbol: string, range: Range): Promise<Chart | null>;
  history(symbol: string): Promise<History | null>;
  find(words: string): Promise<Found[]>;
  stories(words: string): Promise<Story[]>;
}
/** Pounds for one of each currency. `on` is the day they're for: a weekend has Friday's. One that isn't known isn't in it. */
export interface Rates { on: string; per: Record<string, number> }
/** An answer from `prices`, or from the source just now. `stale`: it's old, and the source isn't answering. */
export interface Kept<T> { value: T; /** when it was got, in ms */ at: number; stale: boolean }
/** Why it's asked. `held` is for what the asker has written down, and goes first; `looking` is everything else, of which there are only so many a day. */
export type Why = 'held' | 'looking';

/** What a call may ask of prices. Whatever `why` says, a symbol only counts as held when it's one of the first hundred the asker has
 *  written down or follows, or it's everyone's: a market to compare with, or a pair of currencies. For one thing: `value` is null when there's no such thing, and it's refused with source_down when nothing's known, or
 *  slow_down past a day's allowance. For several: no one of them is ever refused. One nobody could say anything of is left out, and one that
 *  doesn't exist is null. After `within` ms they give what's kept, and the rest is fetched all the same for next time. */
export interface Prices {
  /** said wherever its prices are */ credit: string; /** false: there's none to give, and nothing is asked */ news: boolean; /** said beside the news */ told?: string;
  chart(symbol: string, range: Range, why?: Why): Promise<Kept<Chart | null>>;
  history(symbol: string, why?: Why): Promise<Kept<History | null>>;
  /** One question, in the words as they're given. */
  find(words: string, why?: Why): Promise<Kept<Found[]>>;
  /** What news asks is counted apart, and is only asked while prices are answering, so it never costs anyone a price. `words` may be a symbol, in capitals, and is then only held when it's theirs. By a name, that's for whoever asks to be sure of. */
  stories(words: string, why?: Why): Promise<Kept<Story[]>>;
  /** What a thing is, for its news: by any price of it that's kept, however old, or else asked for and counted as news is. */
  named(symbol: string, why?: Why): Promise<Pick<Chart, 'name' | 'kind'> | null>;
  quotes(symbols: readonly string[], why?: Why, within?: number): Promise<Map<string, Kept<Quote> | null>>;
  charts(symbols: readonly string[], range: Range, why?: Why, within?: number): Promise<Map<string, Kept<Chart> | null>>;
  histories(symbols: readonly string[], why?: Why, within?: number): Promise<Map<string, Kept<History> | null>>;
  /** What each closed at over the last month, oldest first and few enough to draw small: only from what's kept already, so nothing's ever asked. One that's old isn't in it. */
  lately(symbols: readonly string[]): Promise<Map<string, number[]>>;
  /** Today's, for these and any others it knows. Never refused: with nothing known there's only the pound, and it's stale. For days gone by,
   *  ask for the chart of the pair, as pairOf (rates.ts) names it. */
  rates(currencies?: readonly string[], within?: number): Promise<Kept<Rates>>;
}
/** How many different things each person may have kept up to date before the rest are only looked at. */
const HELD = 100;
/** What they've written down or follow, as many as are kept up to date: their own first, and what they've sold last. */
export async function heldBy(c: Pick<Ctx, 'env' | 'actor'>): Promise<Set<string>> {
  const db = c.env.DB, { results } = await db.prepare(`SELECT upper(trim(json_extract(data, '$.symbol'))) AS symbol FROM items WHERE deleted IS NULL AND type = 'money' AND space IN (SELECT value FROM json_each(?1)) AND json_extract(data, '$.kind') IN ('holding', 'watch')
    AND length(symbol) <= 20 AND symbol GLOB '[A-Z0-9^]*' AND symbol NOT GLOB '*[^A-Z0-9.=^-]*' GROUP BY symbol ORDER BY min(owner <> ?2), min(CASE WHEN json_extract(data, '$.kind') = 'watch' THEN 1 WHEN json_extract(data, '$.units') = 0 THEN 2 ELSE 0 END), min(created), symbol LIMIT ${HELD}`)
    .bind(JSON.stringify(await visible(db, c.actor)), c.actor.account).all<{ symbol: string }>(); return new Set(results.map((r) => r.symbol));
}
const LASTS: Record<Exclude<Range, 'day'>, number> = { week: 5 * MIN, month: 30 * MIN, year: 6 * HOUR, five: DAY }, OLD = 30 * DAY;
/** An index, a currency or a coin never pays anything or splits, so it isn't asked. */
const PAYS = (symbol: string) => !/^\^|=X$|-(USD|GBP|EUR)$/.test(symbol);
/** What anybody may set their own beside: the markets, and what a currency was worth. They're few, the same for everyone, and say nothing of anyone. */
const COMMON = new Set([...Object.keys(MARKETS), '^FTSE', '^GSPC']), everyones = (symbol: string) => COMMON.has(symbol) || isPair(symbol);
const said = (symbol: string) => symbol.trim().toUpperCase(), quoteOf = ({ range: _, points: __, ...q }: Chart): Quote => q;

export function pricesFor(c: Pick<Ctx, 'env' | 'actor' | 'now' | 'later'>): Prices {
  const { env } = c, source = sourceOf(env), news = { source: `${source.id}-news`, behind: source.id }, keep = new Keeper(c); let mine: Promise<Set<string>> | undefined;
  /** Nobody's word is taken for what's held, but for what's everyone's. */
  const whyOf = async (symbols: readonly string[], why: Why): Promise<(symbol: string) => Why> => {
    if (why === 'looking' || symbols.every(everyones)) return () => why; const all = await (mine ??= heldBy(c)); return (s) => all.has(s) || everyones(s) ? 'held' : 'looking';
  };
  const chart = (symbol: string, range: Range): Ask<Chart> => ({ key: `chart:${symbol}:${range}`, source: source.id, symbol, give: range === 'day' ? 7 * DAY : OLD, until: (v, now) => v.price === null ? now + 5 * MIN : range === 'day' ? goodUntil(v, now) : now + LASTS[range], get: () => source.chart(symbol, range), poor: (v) => v.price === null });
  const history = (symbol: string): Ask<History> => ({ key: `history:${symbol}`, source: source.id, symbol, give: OLD, until: (_, now) => now + DAY, get: () => source.history(symbol), poor: (v) => !v.divs.length && !v.splits.length });
  /** (one that can't be a symbol is no such thing, and isn't sent) */
  const none = () => ({ value: null, at: keep.now(), stale: false }), nothing = () => ({ value: { divs: [], splits: [] }, at: keep.now(), stale: false });
  const single = async <T>(given: string, why: Why, ask: (s: string) => Ask<T>): Promise<Kept<T | null>> => { const s = said(given); return SYMBOL.test(s) ? keep.one(ask(s), (await whyOf([s], why))(s)) : none(); };
  async function several<T, U>(given: readonly string[], why: Why, within: number, ask: (s: string) => Ask<T>, as: (v: T) => U, light = false): Promise<Map<string, Kept<U> | null>> {
    const all = [...new Set(given)], good = [...new Set(all.map(said))].filter((s) => SYMBOL.test(s)), what = await whyOf(good, why), got = new Map([...await keep.several(good.map(ask), (a) => what(a.symbol!), within, light)].map(([a, k]) => [a.symbol!, k && { ...k, value: as(k.value) }]));
    return new Map(all.flatMap((g): [string, Kept<U> | null][] => { const s = said(g); return got.has(s) ? [[g, got.get(s)!]] : SYMBOL.test(s) ? [] : [[g, null]]; }));
  }
  const words = async <T>(key: string, given: string, why: Why, lasts: number, ask: (w: string) => Promise<T[]>, from: Pick<Ask<T[]>, 'source' | 'behind'> = { source: source.id }): Promise<Kept<T[]>> => {
    const w = given.replace(/\p{C}+/gu, ' ').replace(/\s+/g, ' ').trim().match(/^.{0,100}/u)![0], k = w ? await keep.one<T[]>({ key: `${key}:${w.toLowerCase()}`, ...from, give: OLD, until: (_, now) => now + lasts, get: () => ask(w) }, why) : none(); return { ...k, value: k.value ?? [] };
  };
  return {
    credit: source.credit, news: source.news, told: source.told,
    chart: (symbol, range, why = 'held') => single(symbol, why, (s) => chart(s, range)),
    history: async (symbol, why = 'held') => PAYS(said(symbol)) ? single(symbol, why, history) : nothing(),
    find: (w, why = 'looking') => words('find', w, why, DAY, source.find),
    stories: async (given, why = 'looking') => { const w = given.trim(); return source.news ? words('news', w, SYMBOL.test(w) ? (await whyOf([w], why))(w) : why, 15 * MIN, source.stories, news) : { ...none(), value: [] }; },
    async named(given, why = 'looking') {
      const symbol = said(given); if (!SYMBOL.test(symbol)) return null; const had = await env.DB.prepare("SELECT json_extract(value, '$.name') AS name, json_extract(value, '$.kind') AS kind FROM prices WHERE key = ?1").bind(`chart:${symbol}:day`).first<Pick<Chart, 'name' | 'kind'>>(); if (had?.name) return { name: had.name, kind: had.kind };
      // (under a key of its own, as whoever asks for its price mustn't find it waiting behind news)
      return (await keep.one<Pick<Chart, 'name' | 'kind'>>({ key: `name:${symbol}`, ...news, symbol, give: OLD, until: (_, now) => now + DAY, get: async () => { const v = await source.chart(symbol, 'day'); return v && { name: v.name, kind: v.kind }; } }, (await whyOf([symbol], why))(symbol))).value;
    },
    quotes: (symbols, why = 'held', within = 8000) => several(symbols, why, within, (s) => chart(s, 'day'), quoteOf, true),
    charts: (symbols, range, why = 'held', within = 8000) => several(symbols, why, within, (s) => chart(s, range), (v) => v),
    async histories(symbols, why = 'held', within = 8000) {
      const got = await several(symbols.filter((s) => PAYS(said(s))), why, within, history, (v) => v); return new Map(symbols.flatMap((s): [string, Kept<History> | null][] => PAYS(said(s)) ? got.has(s) ? [[s, got.get(s)!]] : [] : [[s, nothing()]]));
    },
    async lately(symbols) {
      const by = new Map(symbols.map((s) => [`chart:${said(s)}:month`, s])), { results } = await env.DB.prepare("SELECT key, (SELECT json_group_array(json_extract(p.value, '$.price')) FROM json_each(prices.value, '$.points') p) AS line FROM prices WHERE key IN (SELECT value FROM json_each(?1)) AND at > ?2").bind(JSON.stringify([...by.keys()]), keep.now() - 4 * DAY).all<{ key: string; line: string }>();
      return new Map(results.flatMap((r): [string, number[]][] => { const all = (JSON.parse(r.line) as (number | null)[]).filter((n) => typeof n === 'number').slice(-24); return all.length > 1 ? [[by.get(r.key)!, all]] : []; }));
    },
    async rates(currencies, within = 8000) {
      const pounds: Kept<Rates> = { value: { on: dayAt('Europe/London', keep.now()), per: { GBP: 1 } }, at: keep.now(), stale: false }; if (currencies?.every((x) => x === 'GBP')) return pounds;
      const a: Ask<Rates> = { key: 'rates', source: 'ecb', give: OLD, until: (_, now) => now + 6 * HOUR, get: async () => { const x = await got(env.RATES_URL || RATES_AT, 'xml'); if (x === null) throw new Error('Its rates aren’t there'); return readRates(x); } };
      return (await keep.several([a], () => 'held', within)).get(a) ?? { ...pounds, stale: true };
    },
  };
}
