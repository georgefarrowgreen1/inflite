// (can.native 7) What the app's pages for what they've done, how it's going and their numbers are made of. The same in ios/Native/Sums/DoneBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
import type { Act } from './paper.ts';

/** Something they did, as the shape it made. `shape`: its way, across and down in turn, in a box of 100. `blocks`: how long, how high (0 to 1) and how hard (1 to 7) each part of it was, for one that went nowhere. With neither it's its glyph. */
export interface Outing { id: string; href: string; title: string; sort: string; glyph: string; value: string; unit?: string; /** when it was and all its figures, in a line */ says: string; shape?: number[]; blocks?: [wide: number, high: number, zone: number][]; /** small, in its corner */ mark?: string }
export type DoneParts = { id: string } & (
  /** A month of them, newest first. `big`: which one's drawn large. The first month's name is the page's own, so it has no title here. */
  | { k: 'outings'; title?: string; says?: string; big?: string; items: Outing[] }
  /** This year against the last, a few days to a place. `a` this year and `b` the one before, each 0 to 1 up the picture, and null where there's none. `on`: today. Slid along, `value` goes in place of the figure, and `label` and `detail` say when and what each was. `ticks` are 0 to 1 across */
  | { k: 'years'; says: string; value: string; unit: string; detail?: string; on: number; items: { label: string; value: string; unit: string; detail: string; a: number | null; b: number | null }[]; ticks: { label: string; at: number }[]; choose: { label: string; items: { id: string; label: string }[]; on: string } }
  /** The best they've done at each length. `at` is 0 to 1 across and `part` up; `on` is the one that's said while nothing's touched. */
  | { k: 'efforts'; title: string; detail: string; says: string; on: number; items: { label: string; value: string; says: string; at: number; part: number; fresh?: true; href: string }[]; /** how far back */ choose: { label: string; items: { id: string; label: string }[]; on: string } }
  /** Every day of some weeks, a week to a column, Monday first. `level` is 0 for nothing and up to 7. */
  | { k: 'squares'; title: string; detail: string; says: string; weeks: { level: number; says: string }[][]; ticks: string[] }
  /** The number that matters most, very large, and what it was before it, oldest first, to slide back through. `press`: what's told to change it. */
  | { k: 'hold'; label: string; value: string; unit: string; press: string; change?: { text: string; way?: 'up' | 'down' }; was: { label: string; value: string }[] }
  /** The rest of them, small. `waits`: it hasn't gone to InFlite yet. */
  | { k: 'smalls'; items: { id: string; value: string; label: string; says: string; press: string; waits?: true }[] }
  /** Where each zone begins, the hardest first. `part` is 0 to 1 of the longest, and `heart` where their heart's from. */
  | { k: 'bands'; title: string; detail?: string; rows: { name: string; value: string; heart?: string; part: number; zone: number }[]; choose?: { label: string; items: { id: string; label: string }[]; on: string } }
  /** More of what's above, asked for by itself as its end comes into sight. */
  | { k: 'onward'; act: Act }
);
export const DONE_KINDS: readonly DoneParts['k'][] = ['outings', 'years', 'efforts', 'squares', 'hold', 'smalls', 'bands', 'onward'];
