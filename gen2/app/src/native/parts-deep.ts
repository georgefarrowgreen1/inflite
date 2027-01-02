// The parts of the iPhone app's rebuilt pages, from `can.native` 14: a page that says what figures mean (one picture a finger goes along, and what that says), a question at a time, and a long list. Every
// word and figure comes ready to be shown, and every place a finger can land on is already here: the app asks for nothing while it moves. ios/Native/Sums/DeepBits.swift is the other half. How a page's made from these: NATIVE.md.
import type { Act, Row } from './paper.ts';

type Of<K extends string, T> = { id: string; k: K } & T;
/** A colour: where it is on the one scale there is, 0 easy (blue), .33 violet, .6 pink (heart), .84 orange, 1 gold. Left out: pale, for what something's set against. */
export type DeepInk = number;
/** Eight ways to draw. `bars`: in parts, one on another. `twin`: a pale one behind. `curve`: a line, and an older one under it. `steps`: it stays as it is until the next. `ribbon`: from a low to a high, and the middle of it.
    `dots`: one against another. `blocks`: as wide as they're long, as a session's are. `hills`: two ranges, the nearer over the further */
export type DeepMark = 'bars' | 'twin' | 'curve' | 'steps' | 'ribbon' | 'dots' | 'blocks' | 'hills';
/** One of the figures under the picture: a dot of its colour, its name, and a value for each stop. `part`: which of a stop's `values` it is, which is all that stays bright while it's pressed. */
export interface DeepFig { id: string; label: string; ink?: DeepInk; /** no dot: it's only a figure */ bare?: true; part?: number }
/** A place a finger can land on. */
export interface DeepStop {
  id: string; /** 0 to 1 across. (`bars` and `twin` are set out evenly, and it's only which comes first) */ at: number;
  /** 0 to 1 up. `bars`: how much each part is. `twin`, `curve` and `hills`: it, then what it's against. `ribbon`: low, high, middle. `blocks`: how high it begins, and ends. `steps` and `dots`: one. null: not known */ values: (number | null)[];
  /** `blocks` only: how wide, 0 to 1, and its colour */ wide?: number; ink?: DeepInk; /** `blocks` only: a line inside it, evenly along, 0 to 1 up the picture: their heart */ line?: number[];
  /** over the lens: the figure, or its name */ top?: string; /** under it, where the axis is */ foot?: string;
  /** one for each of the chart's `figs`, in their order; '' where it isn't known */ figs: string[]; /** what's beside the first, small: “3 min left” */ beside?: string;
  /** said in place of the page's own while it's the one that's picked */ title?: string; text?: string;
  /** all of it in words, for whoever's listening: “Week of 14 December. 6 hours 40. 4 hours 50 easy” */ said: string;
  /** what it opens. It's a row under the words, called `open` */ href?: string; open?: string;
}
/** The picture and what's straight under it. */
export interface Deep {
  mark: DeepMark; /** what it is, for whoever's listening: “Training, 26 weeks” */ name: string;
  /** the colours of `values`, in their order. null: pale */ inks: (DeepInk | null)[];
  /** under 400 of them, left to right. None: nothing to pick, and only `usual` is drawn */ stops: DeepStop[]; /** the one it opens at and goes back to */ rest: string;
  /** at most six. Any the lens's own would touch is left out */ axis: { at: number; label: string }[];
  /** over the page's figures, large and first: “7,230 km”. Not with `inside` */ lead?: { value: string; unit?: string; text?: string };
  figs: DeepFig[]; /** the first is large, with `beside` next to it, and no more are drawn beside it */ big?: true; /** they're over the picture, on its emptier side, and never under it */ inside?: true;
  title: string; text?: string;
  /** how tall, in points at 440 across. 300 if left out */ tall?: number;
  /** a level across all of it: what was asked for */ band?: { low: number; high: number; label?: string }; /** stretches of it, with a name over each: a session in a day */ spans?: { from: number; to: number; label?: string }[];
  /** what's still to come, dotted from the last stop: to the end, or to a goal with its figure */ ahead?: { at: number; value: number; label?: string };
  /** what's usual, pale and dotted, with room either side of it: evenly across */ usual?: { low: number[]; middle: number[]; high: number[]; label?: string };
  /** `curve` only: it goes on to both edges of the screen, or only to the left one. Left out, 0 and 1 are the edges themselves */ runs?: 'both' | 'before';
  /** for the phone's own sound of it: what 0 and 1 are */ scale: { low: number; high: number; unit: string };
}
/** Words as large as a page's own: a title, and a sentence. */
export interface DeepSay { title: string; text?: string; /** smaller, for what's further down */ small?: true; acts?: Act[] }
/** Figures, two or three across. `marks`: a square for each thing planned, d done, l less of it, m missed; `part`: a bar, 0 to 1. */
export interface DeepFacts { across?: 2 | 3; items: { id: string; value: string; label: string; ink?: DeepInk; marks?: string; part?: number; /** under that */ text?: string; /** all of it in words, where it isn't as it's drawn */ said?: string; href?: string; press?: string }[] }
/** One bar in parts: how it was shared. The shares add up to 1, or less where there's more to go. */
export interface DeepSplit { title?: string; end?: string; text?: string; items: { id: string; part: number; ink?: DeepInk; value: string; label: string }[] }
/** Days across the top, on glass. What's pressed is told by the part's own id, with the day's. */
export interface DeepDays { on: string; items: { id: string; short: string; n: string; said: string; /** it hasn't been yet, or there's nothing of it */ off?: true }[] }
/** Your best at each length. `line`: what stood, oldest first, 0 to 1, drawn small beside it; pressed, it opens with who stood before by name. */
export interface DeepBests { title?: string; rows: { id: string; label: string; value: string; day: string; href?: string; line?: number[]; was: { id: string; value: string; text: string; href?: string }[]; fresh?: true }[] }
/** Short rows in columns: each effort. `on`: it's the one that's picked, and is bold. `links`: the chart's stop that row is, which pressing it picks. */
export interface DeepTable { head?: string[]; rows: { id: string; label: string; cells: { value: string; ink?: DeepInk }[]; stop?: string; said: string }[] }

/* ---- a question at a time ---- */
/** What's answered. What a finger does is told by the part's own id: days as “mon:3,tue:0” in steps, the rest as what was picked or typed. */
export type AskOneIs =
  | { is: 'days'; items: { id: string; short: string; name: string; n: number }[]; /** what each step up is called, from nothing: “0”, “15 min”, “30 min”. All seven have as many */ steps: string[]; /** and the week, by how many steps there are in it altogether */ sums: string[]; unit: string }
  | { is: 'wheel'; on: string; items: { id: string; label: string }[]; unit?: string }
  | { is: 'choice'; /** more than one can be picked */ many?: true; on: string[]; items: { id: string; title: string; text?: string; end?: string; glyph?: string }[] }
  | { is: 'date'; value: string; least?: string; most?: string; /** usual ones, with their day said */ quick?: { value: string; label: string; end?: string }[] }
  | { is: 'find'; label: string; value: string; rows: Row[]; /** said where there's nothing found */ none?: string }
  | { is: 'hills'; chart: Deep }
  | { is: 'words'; label: string; value: string; holds?: string; most: number; long?: true };
export interface AskOne { /** which it is, and of how many. 0 of 0: it's the only one */ step: number; of: number; title: string; text?: string; answer: AskOneIs; /** what it comes to, said as it changes */ sum?: string; back?: Act; next: Act; skip?: Act; /** the last of them: what's being made, and that it can be left */ making?: { part?: number; text: string } }

/* ---- a long list ---- */
/** A row, and what a swipe to the left shows: two at most, the last of them for taking it away. */
export type LongRow = Row & { swipe?: Act[] };
export interface Long {
  /** how many, and who with, under its name */ says?: string; faces?: { id: string; name: string; pic?: string; ink?: string }[];
  /** one's picked: what it's told is the chip's id */ chips?: { id: string; on: string; items: { id: string; label: string; n?: string }[] };
  find?: { id: string; label: string; value: string }; groups: { id: string; head?: string; rows: LongRow[] }[];
  /** there's more: told once as the last ten are near */ next?: string; /** several are being picked */ chosen?: { says: string; acts: Act[] };
  /** months down the right edge, each the group it goes to */ edge?: { group: string; label: string }[]; none?: { title: string; text?: string; acts?: Act[] };
}
export type DeepParts = Of<'deep', Deep> | Of<'deepSay', DeepSay> | Of<'deepFacts', DeepFacts> | Of<'deepSplit', DeepSplit> | Of<'deepDays', DeepDays> | Of<'deepBests', DeepBests> | Of<'deepTable', DeepTable> | Of<'ask1', AskOne> | Of<'rows', Long>;
export const DEEP_KINDS: readonly DeepParts['k'][] = ['deep', 'deepSay', 'deepFacts', 'deepSplit', 'deepDays', 'deepBests', 'deepTable', 'ask1', 'rows'];
/** As many places as a picture may have. */
export const STOPS = 400;

/* ---- the eight shapes of a sheet ---- */
/** q a question, c choose one, f a form, w when, p who, i find and tick, d on its way or done, a what can be done. */
export type Shape = 'q' | 'c' | 'f' | 'w' | 'p' | 'i' | 'd' | 'a';
export const SHAPES: readonly Shape[] = ['q', 'c', 'f', 'w', 'p', 'i', 'd', 'a'];
