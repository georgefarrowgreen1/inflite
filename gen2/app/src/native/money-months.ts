// In and out, a month at a time, as the app goes along it: the web's own months (../screens/money/sums.ts) with what's said of each. Nobody's praised for one or blamed for it. Pure.
import { count, money, monthName } from '../parts/words.ts';
import { monthSaid, type Month } from '../screens/money/sums.ts';
import type { PurseMonth, PurseMonths } from './parts-purse.ts';

const three = (n: number) => Math.round(n * 1000) / 1000, firstOf = (month: string) => `${month}-01`;
/** “November”, and “November 2025” where that isn't this year's. */
export const monthIn = (month: string, today: string): string => `${monthName(firstOf(month))}${month.slice(0, 4) === today.slice(0, 4) ? '' : ` ${month.slice(0, 4)}`}`;
const left = (x: Month) => x.in - x.out, none = (x: Month) => !x.in && !x.out;
/** What a month came to, where another's set against it: “November left £88.” */
const cameTo = (x: Month, currency: string, today: string): string => { const n = left(x), name = monthIn(x.month, today); return n > 0 ? `${name} left ${money(n, currency)}.` : n < 0 ? `${name} went ${money(-n, currency)} over.` : `${name} came out even.`; };
/** What's said of a month: beside the one before it, where there's anything in both of them. */
export function monthTold(x: Month, was: Month | undefined, currency: string, today: string): { title: string; text?: string } {
  const now = x.month === today.slice(0, 7), n = left(x); if (none(x)) return { title: now ? 'Nothing in or out yet' : 'Nothing in or out', ...(was && !none(was) ? { text: cameTo(was, currency, today) } : {}) };
  if (!was || none(was)) return { title: n > 0 ? 'More came in than went out' : n < 0 ? 'More went out than came in' : 'As much in as out' };
  const by = n - left(was), name = monthIn(was.month, today), text = cameTo(was, currency, today);
  // (“less left” is only said of two that had some)
  return { title: !by ? `The same as ${name}` : n >= 0 && left(was) >= 0 ? `${money(Math.abs(by), currency)} ${by > 0 ? 'more' : 'less'} left than in ${name}` : n < 0 ? 'More went out than came in' : 'More came in than went out', text };
}
/** All of them, or null where nothing's gone in or out in any. */
export function monthsPart(all: Month[], currency: string, today: string): PurseMonths | null {
  const some = all.slice(-12), tall = Math.max(0, ...some.flatMap((x) => [x.in, x.out])), here = today.slice(0, 7), last = some.at(-1); if (!tall || !last) return null;
  const stops = some.map((x, i): PurseMonth => { const n = left(x), now = x.month === here; return { id: x.month, foot: monthName(firstOf(x.month)).slice(0, 3), in: three(x.in / tall), out: three(x.out / tall), value: money(Math.abs(n), currency), unit: n < 0 ? 'over' : 'left', when: `in ${monthIn(x.month, today)}${now ? ', so far' : ''}`, ins: money(x.in, currency), outs: money(x.out, currency), ...monthTold(x, some[i - 1], currency, today), said: `${monthIn(x.month, today)}${now ? ', so far' : ''}. ${monthSaid(x, currency)}` }; });
  const rows = some.filter((x) => x.month !== here && left(x) < 0).slice(-2).reverse().map((x) => ({ id: `over:${x.month}`, title: `${monthIn(x.month, today)} went ${money(-left(x), currency)} over`, stop: x.month }));
  return { name: `In and out, ${count(some.length, 'month')}`, stops, rest: last.month, ...(rows.length ? { rows } : {}) };
}
