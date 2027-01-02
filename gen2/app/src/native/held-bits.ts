// What the app's own pages of Investments, Dividends, Looking ahead and the ISA share (deep-held.ts, deep-income.ts, deep-ahead.ts, deep-isa.ts): a long list a piece at a time, and how things are set out along a picture. Pure.
import { INK } from './deep-bits.ts';
import type { Act } from './paper.ts';
import type { Deep, DeepInk } from './parts-deep.ts';

/** The largest first, and what's left over pale: the colours of one bar in parts. */
export const SHARED: (DeepInk | undefined)[] = [INK.easy, INK.middle, INK.heart, INK.hard, INK.gold];

/** What 0 and 1 of a picture of money are, for the phone's own sound of it. */
export const inPounds = (low: number, high: number): Deep['scale'] => ({ low: Math.round(low) / 100, high: Math.round(Math.max(high, low + 1)) / 100, unit: 'pounds' });

/** How many rows there are of a long list at first, how many more each time, and the most there ever are at once: the oldest shown go as more come, with the way back to them. */
export const FIRST = 20, MORE = 40, MOST_ROWS = 240;
export function piece<T>(all: readonly T[], upTo: number, most = MOST_ROWS): { from: number; shown: T[]; more: boolean } { const to = Math.min(all.length, Math.max(1, upTo)), from = Math.max(0, to - most); return { from, shown: all.slice(from, to), more: to < all.length }; }
/** Under a list that isn't all here. */
export const moreOf = (id: string, more: boolean): { end?: Act } => more ? { end: { id, label: 'Show more' } } : {};
/** How far up a picture each is, from its lowest to its highest, with a little room at either end. A slip of half a per cent shouldn't look like a cliff. */
export function between(all: number[]): { low: number; high: number; of: (n: number) => number } {
  const top = Math.max(...all), foot = Math.min(...all), tall = Math.max((top - foot) * 1.12, Math.abs(top) * .02) || 1, low = (top + foot - tall) / 2; return { low, high: low + tall, of: (n) => Math.round(Math.min(1, Math.max(0, (n - low) / tall)) * 1000) / 1000 };
}
/** Evenly along, to four places. */
export const along = (i: number, n: number): number => n > 1 ? Math.round(i / (n - 1) * 1e4) / 1e4 : 0;
/** Every one of a few, and of very many only so many, evenly, with the first and the last always. */
export const thin = (n: number, most: number): number[] => n <= most ? Array.from({ length: n }, (_, i) => i) : Array.from({ length: most }, (_, i) => Math.round(i * (n - 1) / (most - 1)));
/** A sentence and what follows it: what's large, and what's under that. */
export const parted = (s: string): { title: string; text?: string } => { const at = s.indexOf('. '); return at < 0 ? { title: s.replace(/\.$/, '') } : { title: s.slice(0, at), text: s.slice(at + 2) }; };
