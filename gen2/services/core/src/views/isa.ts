// What may go into ISAs in a tax year, how much dividends may come to outside one before there's tax on them, and what someone
// has said they've paid in.
import type { AnswerOf, ItemOf } from '@inflite/contract';
import { taxYearOf } from './income.ts';

/** In pence, by the year a tax year starts in; it's the same until the next one named. A year after KNOWN isn't known here
 *  yet, and is said to be so: each April's goes in once it's been read on gov.uk, and KNOWN moves on with it. */
const KNOWN = 2026;
/** Into all of someone's ISAs together: gov.uk/individual-savings-accounts. (2014's is what it was raised to that July.) */
const ISA: Record<number, number> = { 2014: 1500000, 2015: 1524000, 2017: 2000000 };
/** gov.uk/tax-on-dividends. There wasn't one before April 2016. */
const DIVIDENDS: Record<number, number> = { 2016: 500000, 2018: 200000, 2023: 100000, 2024: 50000 };
const from = (all: Record<number, number>) => (start: number): number | null => start > KNOWN ? null : all[Object.keys(all).map(Number).filter((y) => y <= start).at(-1) ?? 0] ?? null;
export const isaAllowance = from(ISA), dividendAllowance = from(DIVIDENDS);

/** What someone has paid into ISAs this tax year, or null when they've said nothing of one. `items` are what they can see, and `today` is London's.
 *  Only their own count, as an allowance is one person's, whoever an item's shared with. Taking money out gives none of it back:
 *  with a flexible ISA it may, which is for its provider to say. */
export function isaOf(items: readonly ItemOf<'money'>[], account: string, today: string): AnswerOf<'money.get'>['isa'] {
  const { start, name, from, to } = taxYearOf(today), all = items.filter((i) => i.data.kind === 'isa' && i.owner === account && i.data.currency === 'GBP' && i.allDay && i.allDay >= from && i.allDay <= to); if (!all.length) return null;
  const paid = (sort?: string) => all.reduce((n, i) => n + (sort && i.data.category !== sort ? 0 : Math.max(0, i.data.amount)), 0);
  return { name, from, to, allowance: isaAllowance(start), paid: paid(), cash: paid('cash'), shares: paid('shares') };
}
