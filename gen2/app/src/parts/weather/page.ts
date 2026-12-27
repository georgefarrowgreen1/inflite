// What Weather's page is made of, and the order someone's put it in. What isn't here can't be moved or turned off: the weather now, official warnings, and
// their places. Pure.
import type { AnswerOf } from '@inflite/contract';

export type Page = NonNullable<AnswerOf<'weather.choices'>['choices']['page']>; export type PartId = Page['order'][number];
export const MAIN = ['tips', 'changed', 'map', 'strip', 'panels', 'good', 'hours', 'days'] as const satisfies PartId[], SIDE = ['usual', 'detail', 'sure', 'record'] as const satisfies PartId[];
export const PARTS: Record<PartId, string> = { tips: 'Worth knowing', changed: 'What’s changed', map: 'Rain map', strip: 'The next day at a glance', panels: 'Solar panels', good: 'Good times to be outside', hours: 'The next two days', days: 'The days ahead', usual: 'This time of year', detail: 'Today in detail', sure: 'How sure this is', record: 'How close it’s been' };
/** All of a column, in order, whether or not it's shown. One they've never placed follows what it usually follows. */
function column(all: readonly PartId[], order: PartId[]): PartId[] {
  const out = [...new Set(order)].filter((x) => all.includes(x)); all.forEach((x, i) => { if (!out.includes(x)) out.splice(i ? out.indexOf(all[i - 1]!) + 1 : 0, 0, x); }); return out;
}
export const placed = (p: Page | null) => ({ main: column(MAIN, p?.order ?? []), side: column(SIDE, p?.order ?? []) });
/** What's drawn. `side` is beside the rest where there's room, and after it on a phone. */
export function arranged(p: Page | null): { main: PartId[]; side: PartId[] } { const { main, side } = placed(p), on = (x: PartId) => !p?.off.includes(x); return { main: main.filter(on), side: side.filter(on) }; }
/** One place up or down its column, past any that are off. */
export function moved(p: Page | null, x: PartId, by: -1 | 1): Page {
  const { main, side } = placed(p), off = p?.off ?? [], of = main.includes(x) ? main : side, i = of.indexOf(x); let j = i + by; while (of[j] && off.includes(of[j]!)) j += by;
  if (of[j]) { of.splice(i, 1); of.splice(j, 0, x); } return { order: [...main, ...side], off };
}
export function turned(p: Page | null, x: PartId, on: boolean): Page { const { main, side } = placed(p); return { order: [...main, ...side], off: [...(p?.off ?? []).filter((y) => y !== x), ...on ? [] : [x]] }; }
