// What the source's chart says, read a number at a time: nothing in it is taken on trust. Pure. From 1.0's functions/_markets.js (readChart,
// plainName, kindOf), with splits.
import type { Chart, History, Kind, Range } from './index.ts';
import { dayAt, isZone } from '../views/when.ts';

/** Prices said in a currency's hundredths, as London's are in pence. Everything past here is in the main unit. */
const MINOR: Record<string, string> = { GBp: 'GBP', GBX: 'GBP', ZAc: 'ZAR', ILA: 'ILS' }, HUNDREDTHS = new Set(Object.values(MINOR));
/** The exchanges, as people know them. */
const EXCHANGES: Record<string, string> = { LSE: 'London', IOB: 'London', NMS: 'Nasdaq', NGM: 'Nasdaq', NCM: 'Nasdaq', NAS: 'Nasdaq', NIM: 'Nasdaq', NYQ: 'NYSE', NYS: 'NYSE', ASE: 'NYSE American', PCX: 'NYSE Arca', CCC: 'Crypto', CCY: 'Currency', GER: 'Xetra', PAR: 'Paris', AMS: 'Amsterdam', MIL: 'Milan', EBS: 'Swiss', TOR: 'Toronto', ASX: 'Sydney', JPX: 'Tokyo', HKG: 'Hong Kong', FGI: 'FTSE', SNP: 'S&P', DJI: 'Dow Jones', CXI: 'Cboe', CXE: 'Cboe', OQX: 'OTC', OID: 'OTC' };
const own = <T>(o: Record<string, T>, k: string): T | undefined => Object.hasOwn(o, k) ? o[k] : undefined;
export const placeOf = (exchange: unknown, full?: unknown) => { const e = text(exchange); return own(EXCHANGES, e) ?? (text(full) || e); };

/* ---- one thing at a time ---- */
type Obj = Record<string, unknown>;
export const obj = (x: unknown): Obj => x && typeof x === 'object' && !Array.isArray(x) ? x as Obj : {};
export const list = (x: unknown): unknown[] => Array.isArray(x) ? x : [];
export const num = (x: unknown): number | null => typeof x === 'number' && Number.isFinite(x) ? x : null;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ' };
const point = (n: number) => Number.isInteger(n) && n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '\ufffd';
/** Words on one line, with nothing hidden in them, and what was escaped as for a web page ("AT&amp;T") put back. */
export const text = (x: unknown): string => typeof x !== 'string' ? '' : x.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => e[0] === '#' ? point(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : own(ENTITIES, e.toLowerCase()) ?? m).replace(/\p{C}+/gu, ' ').replace(/\s+/g, ' ').trim();

/* ---- names and kinds ---- */
const TAILS = /[,.]?\s+(investment trust|investment company|american depositary shares?|american depositary receipts?|depositary receipts?|sponsored adr|adr|ads|common stock|ordinary shares?|ord sh|ord(inary)?( [0-9.p]+)?|class [a-z]( shares)?|plc|p\.l\.c\.|inc\.?|incorporated|corporation|corp\.?|company|co\.?|public|limited|ltd\.?|holdings?|group|n\.v\.|s\.a\.|se|ag|sa)$/i;
/** A company's name as people say it: "Rolls-Royce Holdings plc" is Rolls-Royce, and "JPMorgan Chase & Co." is JPMorgan Chase. */
export function plainName(name: unknown, symbol = ''): string {
  let s = text(name).slice(0, 200); if (!s) return symbol;
  if (s === s.toUpperCase() && /[A-Z]{4,}/.test(s)) s = s.toLowerCase().replace(/(^|[\s(&/-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
  for (let i = 0, was = ''; i < 6 && was !== s; i++) { was = s; s = s.replace(TAILS, '').replace(/\s*&$/, '').trim(); }
  return s.replace(/^the\s+/i, '') || symbol;
}
/** A coin is said without what it's priced in: Bitcoin, not Bitcoin USD. An index or a pair is as it's given: FTSE 100 is no company's name in capitals. */
export const nameOf = (name: string, kind: Kind, symbol: string) => kind === 'crypto' ? name.slice(0, 200).replace(/\s+(USD|GBP|EUR)$/, '') || symbol : kind === 'index' || kind === 'currency' ? name.slice(0, 200) || symbol : plainName(name, symbol);
/** Investment trusts whose names don't say that's what they are. */
const TRUSTS = new Set(['ALW.L', 'JGGI.L', 'HICL.L', 'RCP.L', 'LWDB.L', 'PSH.L', 'UKW.L', '3IN.L', 'TRIG.L', 'PIN.L', 'HVPE.L', 'CLDN.L', 'FCSS.L', 'INPP.L', 'BSIF.L', 'SEQI.L', 'HFEL.L', 'TFIF.L', 'ATST.L', 'BRWM.L', 'NESF.L', 'GCP.L', 'HGT.L', 'ICGT.L', 'SSON.L', 'FGT.L', 'PNL.L', 'CGT.L', 'JAM.L', 'JEDT.L']);
const TYPES: Record<string, Kind> = { INDEX: 'index', CRYPTOCURRENCY: 'crypto', CURRENCY: 'currency', ETF: 'fund', MUTUALFUND: 'fund' };
/** (A trust is a company listed in London that invests in others.) */
export function kindOf(type: unknown, name: unknown = '', symbol = ''): Kind {
  const known = own(TYPES, text(type)); if (known) return known; const n = text(name);
  return symbol.endsWith('.L') && (TRUSTS.has(symbol) || /\binvestment (trust|company)\b|\btrust\b(?!\s+bank)|\b(income|investment|infrastructure) fund\b/i.test(n)) ? 'trust' : 'share';
}

/* ---- the chart ---- */
const MOST = 400, SOONEST = 0, LATEST = 4102444800; // 2100
/** A time in seconds, in ms: null when it can't be one. */
const ms = (x: unknown): number | null => { const n = num(x); return n !== null && n > SOONEST && n < LATEST ? Math.round(n * 1000) : null; };
function parts(j: unknown) {
  const r = obj(list(obj(obj(j).chart).result)[0]), m = obj(r.meta), said = typeof m.currency === 'string' ? m.currency : '', main = own(MINOR, said) ?? said, k = main === said ? 1 : .01;
  // (nought is how some of these say they don't know)
  const price = (x: unknown) => { const n = num(x); return n !== null && n > 0 ? +(n * k).toPrecision(10) : null; }, closes = list(obj(list(obj(r.indicators).quote)[0]).close);
  const points: { at: number; price: number }[] = []; for (const [i, t] of list(r.timestamp).entries()) { const at = ms(t), p = price(closes[i]), last = points.at(-1); if (at === null || p === null || (last && at < last.at)) continue; if (last?.at === at) last.price = p; else points.push({ at, price: p }); }
  // ("XXX" is what the world's list of currencies has for none of them: nothing's ever worked out from it)
  return { r, m, currency: /^[A-Z]{3}$/.test(main) ? main : 'XXX', price, points, zone: isZone(text(m.exchangeTimezoneName)) ? text(m.exchangeTimezoneName) : 'UTC', there: Object.keys(m).length > 0 };
}
/** As many as fit, evenly, with the first and the last. */
const thinned = <T>(all: T[]): T[] => all.length <= MOST ? all : Array.from({ length: MOST }, (_, i) => all[Math.round(i * (all.length - 1) / (MOST - 1))]!);
const between = (low: number | null, high: number | null) => low !== null && high !== null && low <= high ? { low, high } : null;
/** Null when it isn't a chart at all. One that can't be made out in part has null there, never nought. */
export function readChart(j: unknown, symbol: string, range: Range): Chart | null {
  const { m, currency, price, points, zone, there } = parts(j); if (!there) return null;
  const long = text(m.longName) || text(m.shortName), kind = kindOf(m.instrumentType, long, symbol), regular = obj(obj(m.currentTradingPeriod).regular), from = ms(regular.start), to = ms(regular.end), last = points.at(-1), now = price(m.regularMarketPrice);
  return {
    symbol, name: nameOf(long, kind, symbol), kind, currency, where: placeOf(m.exchangeName, m.fullExchangeName), zone,
    price: now ?? last?.price ?? null, before: price(range === 'day' ? m.previousClose ?? m.chartPreviousClose : m.chartPreviousClose), time: now === null ? last?.at ?? null : ms(m.regularMarketTime),
    day: between(price(m.regularMarketDayLow), price(m.regularMarketDayHigh)), year: between(price(m.fiftyTwoWeekLow), price(m.fiftyTwoWeekHigh)), hours: from !== null && to !== null && to > from ? { from, to } : null, range, points: thinned(points),
  };
}
/** What it has paid and how it has split, oldest first, each on its own market's day. */
export function readHistory(j: unknown): History | null {
  const { r, currency, price, points, zone, there } = parts(j); if (!there) return null; const e = obj(r.events), each = (x: unknown) => Object.values(obj(x)).map(obj);
  const then = (at: number) => points.findLast((p) => p.at <= at) ?? points[0];
  const divs = each(e.dividends).flatMap((d) => { const at = ms(d.date), a = price(d.amount), p = at === null ? undefined : then(at);
    // (one of over half what it was selling for is a hundred times out: the source has London's in pence twice over, now and then. Where nothing's sold in hundredths it's a great payment, and true)
    return at === null || a === null ? [] : [{ on: dayAt(zone, at), amount: p && HUNDREDTHS.has(currency) && a > p.price * .5 ? +(a / 100).toPrecision(10) : a }]; });
  const splits = each(e.splits).flatMap((s) => { const at = ms(s.date), a = num(s.numerator), b = num(s.denominator); return at === null || !a || !b || a < 0 || b < 0 || a === b ? [] : [{ on: dayAt(zone, at), times: +(a / b).toPrecision(10) }]; });
  const byDay = <T extends { on: string }>(all: T[]) => all.sort((a, b) => a.on < b.on ? -1 : a.on > b.on ? 1 : 0); return { divs: byDay(divs), splits: byDay(splits) };
}
