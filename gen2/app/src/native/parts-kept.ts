// (can.native 8) What the app's pages for finding things, one file, a space and the bin are made of. The same in ios/Native/Sums/KeptBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
import type { Act, Face, Hero } from './paper.ts';

/** Some of a line. `on`: it's what was looked for. */
export interface KeptWord { t: string; on?: true }
/** Something that was found. `words`: the line it was found in, in place of `detail`. */
export interface KeptFound { id: string; title: string; detail?: string; words?: KeptWord[]; end?: string; glyph?: string; face?: Face; href: string }
/** Something in the bin. `left`: its days, and `part` how much of them that is, 0 to 1; without them it isn't known. */
export interface KeptGone { /** opens what it was */ id: string; title: string; detail?: string; glyph: string; left?: number; part?: number; /** all of it, for whoever's listening */ said: string; back: Act; /** several are being chosen, and whether this is one: `id` turns it */ chosen?: boolean }

export type KeptParts = { id: string } & (
  /** What's looked for. It's told as it's typed, by `id`, and `id:enter` is Return. `first`: it's written in at once, over the keyboard. */
  | { k: 'find'; label: string; value: string; holds: string; most: number; first?: true }
  /** What's most likely meant, large. */
  | { k: 'best'; name: string; says: string; href: string; hero: Hero }
  /** Which sort, and how many there are of each. Another's pressed: `{id, value: which}`. */
  | { k: 'sorts'; label: string; on: string; items: { id: string; label: string; n?: number }[] }
  | { k: 'found'; title?: string; rows: KeptFound[] }
  /** A file as a sheet of paper: its picture, its words, or what it is. `opens`: a picture that's looked at here, by pressing it. */
  | { k: 'leaf'; name: string; says: string; glyph: string; pic?: string; words?: string; /** what's said where nothing can be shown */ note?: string; /** more of the words, or fewer */ more?: Act; open?: Act }
  /** What's kept in a space, two side by side. */
  | { k: 'within'; title?: string; items: { id: string; name: string; says?: string; glyph: string; href: string }[]; end?: Act }
  | { k: 'gone'; title?: string; rows: KeptGone[] }
);
export const KEPT_KINDS: readonly KeptParts['k'][] = ['find', 'best', 'sorts', 'found', 'leaf', 'within', 'gone'];
