// Prices, and what's known of what has one: the shapes that the reader of them, and everything that uses it, is written to.
// Whoever gives them is one file behind `Source` (source.ts), so that another can take its place. It's sent symbols and
// search words, and never a name, an account or an amount.

/** A stretch of a chart. */
export type Range = 'day' | 'week' | 'month' | 'year' | 'five';
export type Kind = 'share' | 'trust' | 'fund' | 'index' | 'crypto' | 'currency';
/** What one is selling for. Prices are in the main unit of `currency`: pounds, never pence. */
export interface Quote {
  symbol: string; name: string; kind: Kind; currency: string; /** the exchange, as people know it: London */ where: string; /** whose clock its days are by */ zone: string;
  price: number | null; /** its last close */ before: number | null; /** when that was its price, in ms */ time: number | null;
  day: { low: number; high: number } | null; year: { low: number; high: number } | null; /** today's hours at its market, in ms; null when the source doesn't say */ hours: { from: number; to: number } | null;
}
export interface Chart extends Quote { range: Range; /** oldest first; `at` in ms */ points: { at: number; price: number }[] }
/** A dividend, a share, in the currency it's sold in: `on` is the day it went ex-dividend. Both these are as today's shares, whatever has split since. */
export interface Paid { on: string; amount: number }
/** One became `times`: 10 for a split of 10 for 1, 0.1 for 1 for 10. */
export interface Split { on: string; times: number }
export interface Found { symbol: string; name: string; kind: Kind; where: string; currency?: string }
export interface Story { title: string; url: string; by: string; at: number; about: string[] }
/** Whoever gives the prices. Null is "there's no such thing"; one that isn't answering throws. */
export interface Source {
  id: string; /** said wherever its prices are */ credit: string; /** whether it has news to give, and may */ news: boolean;
  chart(symbol: string, range: Range): Promise<Chart | null>;
  history(symbol: string): Promise<{ divs: Paid[]; splits: Split[] } | null>;
  find(words: string): Promise<Found[]>;
  stories(words: string): Promise<Story[]>;
}
/** Pounds for one of each currency. `on` is the day they're for: a weekend has Friday's. One that isn't known isn't in it. */
export interface Rates { on: string; per: Record<string, number> }
/** An answer from `prices`, or from the source just now. `stale`: it's old, and the source isn't answering. */
export interface Kept<T> { value: T; /** when it was got, in ms */ at: number; stale: boolean }
/** Why it's asked. `held` is for what the asker has written down, and goes first; `looking` is everything else, of which there are only so many a day. */
export type Why = 'held' | 'looking';
