// The one file that knows who gives the prices: Yahoo Finance's public addresses, which ask for no key and promise nothing. Another takes its place by
// answering the same four questions. What's sent is a symbol or search words, and that's all.
import type { Found, Kind, Range, Source, Story } from './index.ts';
import type { Env } from '../env.ts';
import { kindOf, list, nameOf, num, obj, placeOf, readChart, readHistory, text } from './chart.ts';
import { TurnedAway, Unclear } from './queue.ts';

/** (some turn away whoever doesn't say what they are) */
const HEADERS = { 'user-agent': 'Mozilla/5.0 (compatible; InFlite/2; +https://inflite.ai)' };
/** What's at an address, or null when there's nothing there. Anything else is no answer, and throws. */
export async function got(url: string, type: 'json'): Promise<unknown>;
export async function got(url: string, type: 'xml'): Promise<string | null>;
export async function got(url: string, type: 'json' | 'xml'): Promise<unknown> {
  const r = await fetch(url, { headers: { ...HEADERS, accept: `application/${type}` }, signal: AbortSignal.timeout(8000) }); if (r.ok) return type === 'json' ? r.json() : r.text();
  // (let go of what it said, or it holds one of the few connections a Worker has)
  await r.body?.cancel().catch(() => {}); const { status } = r; if (status === 404) return null;
  // (its number goes in the log, which is the only place to see how often it won't answer)
  throw Object.assign(status === 429 ? new TurnedAway(Number(r.headers.get('retry-after')) * 1000 || 0) : status === 400 || status === 422 ? new Unclear(`It answered ${status}`) : new Error(`It answered ${status}`), { status });
}

export const SYMBOL = /^[A-Z0-9^][A-Z0-9.\-=^]{0,19}$/;
/** (five minutes to a point is as much as a day's chart can show, and the price beside it is as new either way) */
const SPANS: Record<Range, string> = { day: 'range=1d&interval=5m', week: 'range=5d&interval=30m', month: 'range=1mo&interval=1d', year: 'range=1y&interval=1d', five: 'range=5y&interval=1wk' };
const LISTED = new Set(['EQUITY', 'ETF', 'INDEX', 'CRYPTOCURRENCY', 'MUTUALFUND', 'CURRENCY']);
const secure = (x: unknown): string | null => { try { const u = new URL(String(x)); return u.protocol === 'https:' && u.href.length <= 2000 ? u.href : null; } catch { return null; } };

export function sourceOf(env: Env): Source {
  const base = (env.PRICES_URL || 'https://query1.finance.yahoo.com').replace(/\/$/, ''), ask = (path: string) => got(base + path, 'json');
  /** It says "no such thing" with a 404, or now and then inside an answer that's otherwise well. */
  async function charted<T>(symbol: string, query: string, read: (j: unknown) => T | null): Promise<T | null> {
    const j = await ask(`/v8/finance/chart/${encodeURIComponent(symbol)}?${query}`); if (j === null) return null; const c = read(j); if (c) return c;
    if (text(obj(obj(obj(j).chart).error).code) === 'Not Found') return null; throw new Unclear('Its answer couldn’t be read');
  }
  /** (nothing at that address isn't "nothing by that name". Nor are rows that none of can be made out, for which `read` gives nothing at all: null is one that's only left out) */
  async function search<T>(query: string, name: string, read: (x: Record<string, unknown>) => T | null | undefined): Promise<T[]> {
    const all = obj(await ask(`/v1/finance/search?${query}&listsCount=0`))[name]; if (!Array.isArray(all)) throw new Error('Its answer couldn’t be read');
    const rows = all.map((x) => read(obj(x))); if (rows.length && rows.every((r) => r === undefined)) throw new Unclear('Its answer couldn’t be read'); return rows.flatMap((r) => r ?? []);
  }
  return {
    id: 'yahoo', credit: 'Prices from Yahoo Finance, which may be delayed.', news: env.PRICES_NEWS === 'yes', told: 'Headlines found by Yahoo Finance. InFlite doesn’t choose or check them.',
    chart: (symbol, range) => charted(symbol, `${SPANS[range]}&includePrePost=false`, (j) => readChart(j, symbol, range)),
    history: (symbol) => charted(symbol, 'range=max&interval=3mo&events=div,split', readHistory),
    find: (words) => search(`q=${encodeURIComponent(words)}&quotesCount=12&newsCount=0&enableFuzzyQuery=false&region=GB&lang=en-GB`, 'quotes', (x): Found | null | undefined => {
      const symbol = text(x.symbol).toUpperCase(), type = text(x.quoteType); if (!symbol || !type) return undefined; if (!SYMBOL.test(symbol) || !LISTED.has(type)) return null; const long = text(x.longname) || text(x.shortname), kind: Kind = kindOf(type, long, symbol);
      return { symbol, name: nameOf(long, kind, symbol), kind, where: placeOf(x.exchange, x.exchDisp) };
    }),
    // (no country's said: asked of Britain, it has no news of London's companies)
    stories: (words) => search(`q=${encodeURIComponent(words)}&quotesCount=0&newsCount=8`, 'news', (x): Story | undefined => {
      const title = text(x.title).slice(0, 300), url = secure(x.link), at = num(x.providerPublishTime); if (!title || !url || at === null || !(at > 0 && at < 4e9)) return undefined;
      return { title, url, by: text(x.publisher).slice(0, 100), at: Math.round(at * 1000), about: list(x.relatedTickers).map((t) => text(t).toUpperCase()).filter((t) => SYMBOL.test(t)).slice(0, 8) };
    }),
  };
}
