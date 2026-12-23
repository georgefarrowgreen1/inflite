// Finding a company or a fund by its name or symbol, and headlines about it. What leaves here is what someone typed to find,
// a symbol, or a fund's name as its exchange has it: never who's asking, or a name they gave something themselves.
import { Refused, type Actor, type AnswerOf } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';
import { pricesFor, type Found, type Prices, type Story, type Why } from '../prices/index.ts';
import { visible } from '../spaces.ts';
import { shown, type Seen } from './stories.ts';

type Asks = Pick<Prices, 'news' | 'chart' | 'find' | 'stories'>;
/** What can be asked about, as the contract has it. Someone may have written anything in the box for a symbol: only this is ever sent. */
const SYMBOL = /^[A-Z0-9^][A-Z0-9.\-=^]{0,19}$/;

/* ---- what's theirs ---- */
interface Owned { id: string; symbol: string; kind: 'held' | 'followed' | 'sold' }
/** Everything they can see that has a symbol: what's held, then what's followed, then what's been sold, and of each their
 *  own before what's shared with them, what they have most in first, as near as can be said without its price. */
async function owned(db: D1Database, actor: Actor, symbols?: string[]): Promise<Owned[]> {
  const { results } = await db.prepare(`SELECT id, upper(trim(json_extract(data, '$.symbol'))) AS symbol, CASE WHEN json_extract(data, '$.kind') = 'watch' THEN 'followed' WHEN json_extract(data, '$.units') = 0 THEN 'sold' ELSE 'held' END AS kind FROM items
    WHERE deleted IS NULL AND type = 'money' AND space IN (SELECT value FROM json_each(?1)) AND json_extract(data, '$.kind') IN ('holding', 'watch') AND json_extract(data, '$.symbol') IS NOT NULL AND (?2 IS NULL OR upper(trim(json_extract(data, '$.symbol'))) IN (SELECT value FROM json_each(?2)))
    ORDER BY CASE kind WHEN 'held' THEN 0 WHEN 'followed' THEN 1 ELSE 2 END, space <> ?3, abs(coalesce(json_extract(data, '$.units') * json_extract(data, '$.each') * 100, json_extract(data, '$.cost'), json_extract(data, '$.amount'), 0)) DESC, created, id`)
    .bind(JSON.stringify(await visible(db, actor)), symbols ? JSON.stringify(symbols) : null, actor.account).all<Owned>();
  return results.filter((r) => SYMBOL.test(r.symbol));
}
const bySymbol = (all: Owned[]) => { const out = new Map<string, Owned>(); for (const o of all) if (!out.has(o.symbol)) out.set(o.symbol, o); return out; };
/** Which of someone's things has each of these symbols: the item's id, for those that are held, followed or were once held. */
export const theirs = async (db: D1Database, actor: Actor, symbols: string[]) => new Map([...bySymbol(await owned(db, actor, symbols))].map(([s, o]) => [s, o.id]));

/* ---- finding ---- */
/** Words people add to a name that its listing may not have. */
const FILLER = /\b(investment (trust|company)|trust|plc|fund|shares?|stock|investments?|ltd|limited|the)\b/g;
/** As it's asked: in one line, with nothing hidden, a phone's curly apostrophe made plain, and without the exchange some people put first (LON:RR). Small letters, so that "Tesco" and "tesco" are one question. */
const typed = (q: string) => q.normalize('NFC').replace(/\p{C}+/gu, ' ').replace(/[‘’]/g, '\'').replace(/\s+/g, ' ').trim().replace(/^(lon|lse|nasdaq|nyse) ?: ?(?=\S)/i, '').toLowerCase();
/** A symbol that says where it is, or what it's in: RR.L, ^FTSE, BTC-USD, GBPUSD=X. Not Rolls-Royce or Amazon.com. */
const PLACED = /^\^|=|\.[A-Z]{1,2}$|-(USD|GBP|EUR)$/;
/** Companies and funds for what someone typed. When there's nothing, it's asked again without the words people add, and with a
 *  class of share as whoever gives the prices writes it (BRK-B, for BRK.B). A symbol typed as it's said (JAM, for JAM.L) comes
 *  first, London's before anyone else's, looked for by itself if it wasn't among them. */
export async function search(asks: Asks, q: string): Promise<Found[]> {
  const words = typed(q); if (!/[\p{L}\p{N}]/u.test(words)) return [];
  const bare = words.replace(FILLER, ' ').replace(/\s+/g, ' ').trim().replace(/^([a-z]{2,4})\.([abc])(\.l)?$/, '$1-$2$3'), ask = async (w: string) => (await asks.find(w, 'looking')).value;
  let all = await ask(words); if (!all.length && bare && bare !== words) all = await ask(bare);
  // (one word of up to four letters and figures may be a symbol in London, unless New York's was named)
  const said = bare.toUpperCase().replace(/\.$/, ''), whole = SYMBOL.test(said) && (PLACED.test(said) || /^\W*(nasdaq|nyse) ?:/i.test(q));
  const exact = !whole && /^[A-Z0-9]{2,4}(-[A-Z])?$/.test(said) ? [`${said}.L`, said] : [said], first = exact[0]!;
  if ((whole || exact.length > 1) && !all.some((f) => f.symbol.toUpperCase() === first)) {
    try { const c = (await asks.chart(first, 'day', 'looking')).value; if (c && c.price !== null) all = [{ symbol: first, name: c.name, kind: c.kind, where: c.where, currency: c.currency }, ...all]; }
    // (what was found is still worth having. With nothing found, "nothing" would be a guess)
    catch (e) { if (!all.length) throw e; }
  }
  const once = new Map<string, Found>(); for (const f of all) { const symbol = f.symbol.toUpperCase(); if (SYMBOL.test(symbol) && !once.has(symbol)) once.set(symbol, { ...f, symbol }); }
  // (its symbol in London, then its very name: Next, before a symbol somewhere else that's spelt the same)
  const rank = (f: Found) => f.symbol === first ? 0 : f.name.toLowerCase() === bare || f.name.toLowerCase() === words ? 1 : exact.includes(f.symbol) ? 2 : 3;
  return [...once.values()].sort((a, b) => rank(a) - rank(b)).slice(0, 12);
}

/* ---- news ---- */
/** How many of someone's things are asked about at once, and how long an answer waits for all of them. */
const MOST = 12, WAIT = 6000;
/** As many as are kept up to date for one person (prices/index.ts). A trust is asked about by its name too, which only this can say is theirs. */
const HELD = 100;
const QUIET = 'The news isn’t answering. Try again in a few minutes.';
const mark = (symbol: string, all: Story[]): Seen[] => all.map((s) => ({ ...s, about: s.about.map((t) => t.toUpperCase()), under: [symbol] }));
/** The stories filed under a symbol. */
const filed = async (asks: Asks, symbol: string, why: Why) => mark(symbol, (await asks.stories(symbol, why)).value);
/** A trust or a fund is rarely what a story's filed under, so those that name it are looked for too. */
async function naming(asks: Asks, symbol: string, why: Why): Promise<Seen[]> {
  const c = (await asks.chart(symbol, 'day', why)).value; if (!c || (c.kind !== 'trust' && c.kind !== 'fund') || c.name.length < 4 || c.name === symbol) return [];
  const name = c.name.toLowerCase(), all = (await asks.stories(`${c.name}${c.kind === 'trust' ? ' investment trust' : ''}`, why)).value; return mark(symbol, all.filter((s) => s.about.some((t) => t.toUpperCase() === symbol) || s.title.toLowerCase().includes(name)));
}
/** Headlines about these, from as many as answer in time. What's late is still kept for the next time it's asked. */
export async function headlines(asks: Asks, symbols: { symbol: string; why: Why }[], theirs: ReadonlySet<string>, now: number, later: (p: Promise<unknown>) => void, wait = WAIT): Promise<AnswerOf<'money.news'>['stories']> {
  if (!symbols.length) return [];
  let timer: ReturnType<typeof setTimeout>; const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Refused('source_down', QUIET)), wait); });
  const within = (from: typeof filed) => { const all = symbols.map((s) => from(asks, s.symbol, s.why)); later(Promise.allSettled(all)); return Promise.allSettled(all.map((p) => Promise.race([p, late]))); };
  const [under, more] = await Promise.all([within(filed), within(naming)]); clearTimeout(timer!); const got = [...under, ...more].flatMap((g) => g.status === 'fulfilled' ? g.value : []);
  // (with nothing to show and even one of them not answering, "no news" would be a guess)
  const failed = got.length ? undefined : [...under, ...more].find((g) => g.status === 'rejected'); if (failed) { const e = failed.reason as unknown; throw e instanceof Refused && e.code === 'source_down' ? new Refused('source_down', QUIET, e.extra) : e; }
  return shown(got, theirs, now);
}

/** `pricesFor` is prices/index.ts's, or a test's. */
export const findWith = (pricesFor: (c: Ctx) => Asks): Pick<Handlers<'core', Env>, 'money.find' | 'money.news'> => ({
  async 'money.find'(c) {
    // (XXX is the reader's word for a currency it couldn't make out: chart.ts)
    const found = await search(pricesFor(c), c.query.q), mine = found.length ? await theirs(c.env.DB, c.actor, found.map((f) => f.symbol)) : new Map<string, string>();
    return { found: found.map((f) => ({ symbol: f.symbol, name: f.name || f.symbol, kind: f.kind, where: f.where, ...(f.currency?.length === 3 && f.currency !== 'XXX' ? { quoted: f.currency } : {}), item: mine.get(f.symbol) ?? null })) };
  },
  async 'money.news'(c) {
    const asks = pricesFor(c); if (!asks.news) return { stories: [], offered: false };
    const one = c.query.symbol, mine = bySymbol(await owned(c.env.DB, c.actor)), all = [...mine.values()].filter((o) => o.kind !== 'sold').map((o) => o.symbol), upkept = new Set([...mine.keys()].slice(0, HELD));
    const symbols = one ? [{ symbol: one, why: upkept.has(one) ? 'held' as const : 'looking' as const }] : all.slice(0, MOST).map((symbol) => ({ symbol, why: 'held' as const }));
    return { stories: await headlines(asks, symbols, new Set(one ? [one, ...all] : all), +c.now, c.later), offered: true };
  },
});
export const findViews = findWith(pricesFor);
