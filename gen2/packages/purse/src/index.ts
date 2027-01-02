// Money's sums, and the one set there is of them. Pure: no clock, no network, and no words but names.
import type { By, Cash, Purse, PurseIn, Rules, Tried } from './types.ts';
export type * from './types.ts';

/** The sorts InFlite knows. The first six keep their ink for good, so that a colour means one thing from month to month; each of the rest has one of those six. Money only moved between someone's own accounts is `moved`, which isn't among them. */
export const SORTS: readonly { id: string; label: string; ink: number }[] = [
  { id: 'bills', label: 'Bills', ink: .04 }, { id: 'getting-about', label: 'Getting about', ink: .18 }, { id: 'food', label: 'Food', ink: .33 }, { id: 'home', label: 'Home', ink: .46 }, { id: 'shopping', label: 'Shopping', ink: .58 }, { id: 'eating-out', label: 'Eating out', ink: .7 },
  { id: 'fun', label: 'Fun', ink: .58 }, { id: 'holidays', label: 'Holidays', ink: .18 }, { id: 'health', label: 'Health', ink: .46 }, { id: 'family', label: 'Family', ink: .7 }, { id: 'giving', label: 'Giving', ink: .33 }, { id: 'cash', label: 'Cash', ink: .04 },
];

/* ---- to come: until they're built these five know nothing, and say so. Nothing that's shown asks them yet ---- */
/** Everything Money says of this month or this pay. (For now a month with nothing known of it) */
export function purseOf(o: PurseIn): Purse {
  const month = o.today.slice(0, 7), long = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
  return { currency: 'GBP', seen: o.today, behind: 0, span: { is: 'month', from: `${month}-01`, to: `${month}-${long}`, long, name: new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' }) },
    in: 0, out: 0, left: 0, days: [], have: null, due: [], aside: 0, also: [], up: {}, payday: null, rate: null, usual: null, sorts: null, loose: [], moved: 0, year: null, ahead: [], by: null, offer: null };
}
/** What a day comes to after a cost, and how that is beside what's usual; null where there's no saying. */
export function tried(_p: Purse, _cost: number): Tried | null { return null; }
/** The costs that can be tried, a step at a time, in pence: 30 at most. */
export function costsFor(_p: Purse): number[] { return []; }
export function sortOf(_x: Cash, _r: Rules): { id: string; by: By } | null { return null; }
export function rulesOf(_all: Cash[], _me: string): Rules { return { said: new Map(), bills: new Map() }; }
