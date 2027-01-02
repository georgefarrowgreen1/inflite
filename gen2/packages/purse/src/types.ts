// What Money's sums are made from and what they come to. Every amount is in minor units (pence), and every day is YYYY-MM-DD. Figures and names, never words: whoever shows one says it.
import type { Item } from '@inflite/contract';

export type Cash = Extract<Item, { type: 'money' }>;
export interface PurseIn {
  today: string; zone: string; me: string; items: Cash[]; tasks: { id: string; links: string[]; title: string; due?: string; done: boolean }[];
  /** costs they're to be reminded of, on this device */ thought?: { cost: number; task: string }[]; /** offers put away, on this device: key, and until when */ away?: Record<string, string>;
  /** they can't read a statement in now: a guest, or with no connection */ cantRead?: boolean; /** they're only a guest, who's asked for nothing. What they've already said they'd do is still there */ guest?: boolean;
}
/** How it's known what sort a payment is: they said so, it's for a bill of theirs, the bank's own word, or whose name it is. */
export type By = 'you' | 'bill' | 'bank' | 'name';
export interface Pay { id: string; on: string; title: string; /** above nothing is money back */ amount: number; by?: By; /** written down too, and counted once */ twice?: string }
export interface Sort {
  id: string; label: string; /** 0 to .7 on the app's scale; null is grey */ ink: number | null; /** went out less what came back, above nothing */ out: number; count: number;
  /** what had gone out by the end of each day, as far as `seen` */ days: number[]; /** the span before, all of it */ was?: { name: string; days: number[] };
  /** this less what's usual by the same day; below nothing is less */ beside?: { by: number; than: 'usual' | 'last' }; /** newest first, all of them */ pays: Pay[];
}
export interface Income { key: string; title: string; /** the least of the last three */ amount: number; last: string; next: string; then: string; /** the last working day, a day of the month, its last Friday (`last 5`, Monday being 1) or its second (`2 5`), or every four weeks */ rule: 'last' | number | `last ${number}` | `${number} ${number}` | 'four'; by: 'found' | 'told'; item: string }
export interface Due { id: string; title: string; on: string; amount: number; is: 'due' | 'late' | /** marked paid, and not on a statement yet */ 'ticked' | /** should have gone, and not seen */ 'taken' | /** comes round and isn't written down */ 'regular' }
export interface Ahead { id: string; title: string; amount: number; on: string; is: 'yearly' | 'seldom' | 'once'; /** what it would take from each payday before it, where there are one to twelve: its own sheet offers it */ by?: { each: number; on: string[] } }
export type Offer = { key: string } & (
  | { is: 'today'; by?: { title: string; each: number }; /** the others the same day is for */ more?: { title: string; each: number }[]; cost?: number; /** pence a day after that cost, where it can be said */ day?: number; tasks: string[] }
  | { is: 'statement'; account: string; to: string }
  | { is: 'came'; income: Income }
  | { is: 'payday'; found: Income[] }
  | { is: 'by' }
  | { is: 'moved'; payee: string; amount: number; payment: string; /** how often it goes */ every: 'day' | 'week' | 'month' | 'year'; interval?: number }
  | { is: 'yearly'; payment: string; title: string; on: string }
);
export interface Purse {
  currency: string; /** every payment InFlite can see is in by the end of this day */ seen: string; /** whole days from then to today */ behind: number;
  span: { is: 'pay' | 'month'; from: string; /** its last day */ to: string; long: number; /** "December", or "30 November to 27 December" */ name: string; /** payday's come and the pay isn't here */ waits?: true };
  in: number; out: number; left: number; days: { on: string; left: number; most?: { title: string; amount: number } }[];
  /** what's in the accounts they spend from, where each is known as at `seen` */ have: { amount: number; under?: { account: string; amount: number } } | null;
  /** everything still to leave before the span's end, seen or not yet seen */ due: Due[]; /** this payday's part of what's being put by, not seen to have gone */ aside: number;
  /** more that's usual or due before then, and isn't in the sums */ also: { title: string; on: string; amount: number; currency: string; is: 'income' | 'currency' }[];
  /** up since the last time at the old amount */ up: Record<string, { by: number; since: string; now: number }>;
  /** there's a bill or a subscription to pay in Money at all, whenever it's due */ bills?: true;
  payday: Income | null; rate: { /** pence a day */ day: number; days: number; free: number; /** whether a verdict can be given */ sure: boolean } | null;
  /** as far as can be known, what there'll be for each day of the next span, before any cost: its pay less its bills */ next?: { free: number; days: number };
  usual: number | null; sorts: Sort[] | null; /** out of every sort: what nobody's sorted, newest first */ loose: Pay[]; /** how much of `out` only went to another account of theirs, and is in no sort */ moved: number; /** those that are known to have by their other side alone, which nobody's sorted and the bank says nothing of */ between?: string[];
  year: { months: { id: string; name: string; kept: number | null; partly?: true; going?: true }[]; kept: number; from: string; /** nothing in it may have been moved and not spent */ sure: boolean } | null;
  ahead: Ahead[];
  by: { id: string; title: string; each: number; on: string[]; /** reminders there are, one for each of `on`; none is an offer */ tasks: string[]; done: number } | null;
  /** the one thing there is to offer or to ask, on the month's page */ offer: Offer | null;
}
export interface Tried { cost: number; /** pence a day after it */ day: number; is: 'easy' | 'just' | 'tight' | 'over' | 'plain'; /** waiting for payday makes it easy */ wait: boolean }
/** What they've said of each payee, and what's known of their bills: made once by `rulesOf` from everything there is, and then asked of each payment by `sortOf`. Nobody else looks inside. */
export interface Rules { /** by payee, the newest thing they said of all of them */ said: ReadonlyMap<string, string>; /** by payee, what their bills to them come to */ bills: ReadonlyMap<string, readonly number[]> }
