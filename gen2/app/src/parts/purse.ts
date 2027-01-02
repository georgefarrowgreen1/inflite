// The one door to Money's sums (packages/purse) from the page. Only what's loaded late may import this, and does so by name, so that its hook is there from the first draw: none of it is in the first load.
import type { Offer, Purse } from '@inflite/purse';
export { tried, costsFor, sortOf, rulesOf, SORTS } from '@inflite/purse';
export type { Purse, Sort, Pay, Offer, Income, Tried, Due } from '@inflite/purse';

/** What Money comes to, from what's on this device. `on`: it may be shown (it isn't hidden). `undefined`: not known yet, or not asked for; null: not sure, so show what there was before. (Until the sums are built nothing's ever sure) */
export function usePurse2(on: boolean): { purse: Purse | null | undefined } { return { purse: on ? null : undefined }; }

/* ---- what can be said and done. To come: until then each does nothing, and nothing that's shown offers one ---- */
/** This payment is of that sort (one of SORTS by its `id`, `moved`, or a sort of their own in their words), and with `all` so is every other to the same payee. */
export function sortAs(_id: string, _as: string, _all: boolean): void { /* to come */ }
/** InFlite sorts it again. */
export function unsort(_id: string): void { /* to come */ }
/** Whether whoever sent this payment of money in pays them, and when next. */
export function payIs(_id: string, _is: 'month' | 'four' | 'varies' | 'no', _next?: string): void { /* to come */ }
export function remindOn(_day: string, _cost?: number): void { /* to come */ }
export function putBy(_p: Purse): void { /* to come */ }
export function stopBy(_p: Purse): void { /* to come */ }
export function didToday(_p: Purse): void { /* to come */ }
export function notNow(_o: Offer): void { /* to come */ }
