// What other currencies are worth in pounds. Today's are the European Central Bank's, which it gives once each working day, each as so many to
// the euro. A day gone by is the source's own chart of the pair.
import type { Rates } from './index.ts';
import { isDay } from '../views/when.ts';

/** Said wherever these are used. */
export const RATES_CREDIT = 'Exchange rates from the European Central Bank.';
export const RATES_AT = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
/** The symbol whose chart is what one of a currency was worth in pounds. */
export const pairOf = (currency: string) => `${currency}GBP=X`;
/** The currencies there are: a pair of any of these is one of a few, so anyone's may be asked for as something held. */
const REAL = new Set(Intl.supportedValuesOf('currency'));
export const isPair = (symbol: string) => symbol.length === 8 && symbol.endsWith('GBP=X') && REAL.has(symbol.slice(0, 3));
/** Its list, crossed through the euro. It throws unless there's a day and a pound in it. */
export function readRates(xml: string): Rates {
  const on = /\btime\s*=\s*['"](\d{4}-\d\d-\d\d)['"]/.exec(xml)?.[1] ?? '', to = new Map<string, number>([['EUR', 1]]);
  for (const [, a] of xml.matchAll(/<Cube\s([^>]*)>/g)) { const c = /\bcurrency\s*=\s*['"]([A-Z]{3})['"]/.exec(a!)?.[1], n = Number(/\brate\s*=\s*['"]([\d.]+)['"]/.exec(a!)?.[1]); if (c && Number.isFinite(n) && n > 0) to.set(c, n); }
  const pound = to.get('GBP'); if (!isDay(on) || !pound) throw new Error('Its rates couldn’t be read');
  return { on, per: Object.fromEntries([...to].map(([c, n]) => [c, c === 'GBP' ? 1 : +(pound / n).toPrecision(10)])) };
}
