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
  /** `blocks` only: how wide, 0 to 1, and its colour */ wide?: number; /** (and a `curve` whose every stop has one is drawn in them: how steep a road is) */ ink?: DeepInk; /** `blocks` only: a line inside it, evenly along, 0 to 1 up the picture: their heart */ line?: number[]; /** `blocks` only: what's left of it, evenly along, said in place of `beside` while a finger goes through it: “3 min left”. Only for one that's still to come */ left?: string[];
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
  figs: DeepFig[]; /** the first is large and has no name drawn over it, as the page says what it is, with `beside` next to it */ big?: true; /** they're over the picture, on its emptier side, and never under it */ inside?: true;
  /** what it's about, on glass under it, with the one before and after: “Week of 11 January”. Each way is an act; left out, or `off`, it's pale */ turn?: { label: string; before?: Act; after?: Act };
  /** what's counted, straight under it: “Distance, Climbing, Time”. Told by its own id, with the one that's picked */ pick?: { id: string; label: string; on: string; items: { id: string; label: string }[] };
  /** what all of it comes to, three across, between its figures and its words. They don't change with a finger */ facts?: DeepFacts['items'];
  title: string; text?: string;
  /** how tall, in points at 440 across. 300 if left out */ tall?: number;
  /** a level across all of it: what was asked for */ band?: { low: number; high: number; label?: string }; /** stretches of it, with a name over each: a session in a day */ spans?: { from: number; to: number; label?: string }[];
  /** what's still to come, dotted from the last stop: to the end, or to a goal with its figure */ ahead?: { at: number; value: number; label?: string };
  /** `steps` only: how far along the last of them goes on, 0 to 1, as it's still so */ until?: number;
  /** what's usual, pale and dotted, with room either side of it: evenly across */ usual?: { low: number[]; middle: number[]; high: number[]; label?: string };
  /** `curve` only: it goes on to both edges of the screen, or only to the left one. Left out, it begins and ends at its first stop and its last, in from the edges by as much as the lens takes */ runs?: 'both' | 'before';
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

/* ---- what's changed by hand ---- */
/** A month of training, a row to each week. What's pressed is told by the part's own id, with the day's. One that's held and carried to another day is told as the week's skyline tells it: `press('carry', 'CARRY DAY')`, and no sooner than it's let go. */
export interface DeepMonth { /** the day that's picked, whose words are under it */ on?: string; weeks: { id: string; /** “21 December” */ label: string; /** “6 h 40” */ end?: string; /** seven */ days: DeepMonthDay[] }[] }
export interface DeepMonthDay { /** 2026-12-24 */ day: string; n: number; /** “Thursday 24 December” */ name: string; /** all of it in words, its name first */ said: string; /** how much there is, 0 to 1 of the fullest day. Left out: nothing */ part?: number; ink?: DeepInk; done?: true; race?: true; today?: true;
  /** it's been: nothing can be carried to it */ past?: true; /** it's another month's */ out?: true; /** the session that's carried from it. Left out: it can't be */ carry?: string; /** what it would be up against, by the day it'd go to: “You're away until Sunday”. Said as it's over that day, and it can still be put there */ meets?: Record<string, string> }
/** A session that's being written: its own shape is what's changed. Pressed, a step's told by the part's id as “pick:ID”; its edge or its top pulled, as “set:ID:LENGTH:FROM:TO”, each of them which of the lists below it's at, and only as it's let go. Everything else that can be done with the one that's picked (its name, a move, taking it away) is rows under it, as any page has. At the largest text, and for whoever's listening, it's a list with plus and minus. */
export interface DeepWrite {
  /** all of it, over the picture: “1 h 5 min, hard” */ says: string; on?: string; /** how long one can be, shortest first, and how long that is to draw */ lengths: { mins: number; label: string }[]; /** the same for one that's so far, and not so long */ fars?: { mins: number; label: string }[];
  /** how hard one can be, easiest first. `high` 0 to 1 */ levels: { high: number; ink?: DeepInk; label: string; /** what that comes to: “238 W” */ text?: string }[];
  /** every repeat written out. The same id again is the same step, and they change together. `length`, `from` and `to` are which of the lists. `to`: it goes from one to the other */ items: { id: string; name: string; length: number; from: number; to?: number; far?: true }[];
  /** the + at its end */ add?: Act; /** said where there's no step yet */ none: string;
}

/* ---- a question at a time ---- */
/** What's answered. What a finger does is told by the part's own id: days as “mon:3,tue:0” in steps, the rest as what was picked or typed. */
export type AskOneIs =
  | { is: 'days'; items: { id: string; short: string; name: string; n: number }[]; /** what each step up is called, from nothing: “0”, “15 min”, “30 min”. All seven have as many */ steps: string[]; /** and the week, by how many steps there are in it altogether */ sums: string[]; unit: string }
  | { is: 'wheel'; on: string; items: { id: string; label: string }[]; unit?: string }
  | { is: 'choice'; /** more than one can be picked */ many?: true; on: string[]; items: { id: string; title: string; text?: string; end?: string; glyph?: string }[] }
  | { is: 'date'; value: string; least?: string; most?: string; /** usual ones, with their day said */ quick?: { value: string; label: string; end?: string }[] }
  | { is: 'find'; /** it's a name that's being made up, and nothing's looked for: the rows are some to take */ makes?: true; label: string; value: string; rows: Row[]; /** said where there's nothing found */ none?: string }
  | { is: 'hills'; chart: Deep }
  | { is: 'words'; label: string; value: string; holds?: string; most: number; long?: true };
export interface AskOne { /** which it is, and of how many. 0 of 0: it's the only one */ step: number; of: number; title: string; text?: string; answer: AskOneIs; /** what it comes to, said as it changes */ sum?: string; back?: Act; next: Act; skip?: Act; /** the last of them: what's being made, and that it can be left */ making?: { part?: number; text: string } }

/* ---- a long list ---- */
/** A row, and what a swipe to the left shows: two at most, the last of them for taking it away. */
export type LongRow = Row & { swipe?: Act[]; /** drawn small in place of its glyph: what's written, or a sheet of paper. A list is as a note is. VoiceOver has it from the words */ mini?: 'note' | 'list' | 'paper' };
export interface Long {
  /** how many, and who with, under its name */ says?: string; faces?: { id: string; name: string; pic?: string; ink?: string }[];
  /** one's picked: what it's told is the chip's id */ chips?: { id: string; on: string; items: { id: string; label: string; n?: string }[] };
  find?: { id: string; label: string; value: string }; groups: { id: string; head?: string; rows: LongRow[] }[];
  /** there's more: told once as the last ten are near */ next?: string; /** several are being picked */ chosen?: { says: string; acts: Act[] };
  /** months down the right edge, each the group it goes to */ edge?: { group: string; label: string }[]; none?: { title: string; text?: string; acts?: Act[] };
}
/* ---- what goes with a message ---- */
/** Over the box in a chat: what's going, in order, and what else can be sent. An item's pressed for its own `acts`, `<id>:out:<item>` takes one out, and `<id>:move` is told "item:place" once it's been carried there. `open`: it's come to with the rest showing. */
export interface Tray { items: { id: string; name: string; glyph: string; /** its picture's key */ pic?: string; /** on its corner: how long, or "Once" */ note?: string; bad?: true; acts: Act[] }[]; tools: Act[]; says?: string; open?: true }
export type DeepParts = Of<'deep', Deep> | Of<'deepSay', DeepSay> | Of<'deepFacts', DeepFacts> | Of<'deepSplit', DeepSplit> | Of<'deepDays', DeepDays> | Of<'deepBests', DeepBests> | Of<'deepTable', DeepTable> | Of<'deepMonth', DeepMonth> | Of<'deepWrite', DeepWrite> | Of<'ask1', AskOne> | Of<'rows', Long> | Of<'tray', Tray>;
export const DEEP_KINDS: readonly DeepParts['k'][] = ['deep', 'deepSay', 'deepFacts', 'deepSplit', 'deepDays', 'deepBests', 'deepTable', 'deepMonth', 'deepWrite', 'ask1', 'rows', 'tray'];
/** As many places as a picture may have. */
export const STOPS = 400;

/* ---- the eight shapes of a sheet ---- */
/** q a question, c choose one, f a form, w when, p who, i find and tick, d on its way or done, a what can be done. */
export type Shape = 'q' | 'c' | 'f' | 'w' | 'p' | 'i' | 'd' | 'a';
export const SHAPES: readonly Shape[] = ['q', 'c', 'f', 'w', 'p', 'i', 'd', 'a'];
