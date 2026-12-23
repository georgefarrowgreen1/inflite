// What savings earn, and when it's next paid. Estimates at today's balance, which nothing here ever changes. Pure. From 1.0's
// markets/cash.js. The app has its own copy, for the form: both are tested with tools/test/cases/income.json.
import type { ItemData } from '@inflite/contract';
import { monthOf, addDays, repeatDays } from './when.ts';

type Money = ItemData['money']; type Interest = NonNullable<Money['interest']>;
/** How much of it earns what: with a limit, only what's over that has the second rate. Nothing, for one that's overdrawn or says no rate. */
export function bandsOf(d: Pick<Money, 'amount' | 'interest'>): { amount: number; rate: number }[] {
  const i = d.interest; if (!i || d.amount < 0) return []; if (!i.above) return [{ amount: d.amount, rate: i.rate }];
  return [{ amount: Math.min(d.amount, i.above.limit), rate: i.rate }, { amount: Math.max(0, d.amount - i.above.limit), rate: i.above.rate }];
}
/** A year's interest at today's balance, in whole pence, rounded once. Null when no rate has been said, which isn't nothing. */
export const interestOf = (d: Pick<Money, 'amount' | 'interest'>): number | null => d.interest ? Math.round(+(bandsOf(d).reduce((n, b) => n + b.amount * b.rate, 0) / 100).toPrecision(14)) : null;
const MONTHS = { month: 1, quarter: 3, year: 12, once: 0 };
/** The next day it's paid, today or after; null when nothing says, or it was once and has been. A 31st is a short month's last day, and
 *  goes back to the 31st after. (Hand it London's day: that's the one banks go by.) */
export function nextPaid(paid: Interest['paid'], today: string): string | null {
  if (!paid) return null; const first = paid.end ? addDays(monthOf(paid.on).to, -1) : paid.on; if (first >= today) return first; if (paid.every === 'once') return null;
  for (const day of repeatDays({ every: 'month', interval: MONTHS[paid.every], ...(paid.end ? { day: 31 } : {}) }, first, today)) return day; return null;
}
