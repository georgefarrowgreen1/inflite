import type { MapProps } from './map.tsx';
/** What each map on the page was last given, by its element: the iPhone app draws a map of its own from the same. Each says `mapped` as it changes. */
export const seen = new WeakMap<Element, MapProps>();
export function seenAs(el: Element | null, p: MapProps): void { if (!el || seen.get(el) === p) return; seen.set(el, p); el.dispatchEvent(new Event('mapped', { bubbles: true })); }
/** While the app draws them, none of its land is fetched or drawn here: a map that comes then waits, and only begins once the page is what's looked at.
 *  `by`: who says so, as a page that's read and one the app has made each say it for themselves. */
const away = new Set<string>(), waits = new Set<() => void>();
export const elsewhere = (): boolean => away.size > 0;
export const begins = (f: () => void): (() => void) => { waits.add(f); return () => { waits.delete(f); }; };
export function drawElsewhere(on: boolean, by = 'read'): void { const was = elsewhere(); if (on) away.add(by); else away.delete(by); if (was && !elsewhere()) for (const f of [...waits]) f(); }
