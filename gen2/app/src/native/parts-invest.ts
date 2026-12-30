// (can.native 8) What the app's pages for an investment and a company are made of. The same in ios/Native/Sums/InvestBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
export interface Told { text: string; tone?: 'up' | 'down' }
/** One price on its line: when, what it was, and how far up it's drawn, 0 to 1. */
export interface PriceSpot { at: string; value: string; part: number }
/** `marks`: where they bought or sold, by which of the points, and what's said there. `close`: where the last close is, drawn level all the way along. */
export interface PriceDrawn { says: string; points: PriceSpot[]; marks?: { at: number; text: string; sale?: true }[]; close?: { part: number; text: string } }

export type InvestParts = { id: string } & (
  /** The top of the page: its name, one large figure, and what its price has done, which is slid along: the figure's then what it was, and `each` goes before when.
   *  `beside` is next to the figure and `under` is under it. Another span: `{id: 'over', value: its id}`. */
  | { k: 'stock'; name: string; letter: string; /** which of six colours, always the same for the same one */ ink: number; detail?: string; big: string; beside?: Told; under?: Told; each?: string; line?: PriceDrawn; /** why there's no line */ none?: string; /** it's on its way */ waits?: true; spans?: { on: string; items: { id: string; label: string }[] }; /** how it's moved, and how old its price is */ more?: string }
  /** What's theirs: two or three figures, each on a card. */
  | { k: 'mine'; title?: string; items: { value: string; label: string }[]; says?: string }
  /** Between its lowest and its highest. `at` is how far along, 0 to 1, where there's a price. */
  | { k: 'sits'; title: string; rows: { id: string; label?: string; low: string; high: string; at?: number; says: string }[] }
  | { k: 'about'; title: string; name: string; code?: string; text?: string; items: { value: string; label: string }[] }
);
export const INVEST_KINDS: readonly InvestParts['k'][] = ['stock', 'mine', 'sits', 'about'];
