// (can.native 7) What the app's pages for their plan, the workouts and one of those are made of. The same in ios/Native/Sums/PlanBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
import type { Act } from './paper.ts';

/** A session as the shape it is, side by side: how long each piece is, how high (0 to 1), and which of the seven zones. A zone of 0 is one that nobody knows how hard it was. */
export type Bits = [wide: number, high: number, zone: number][];
/** One thing on a day. */
export interface PlanCard {
  id: string; title: string; /** how long, and what it'll be like out */ says?: string; note?: string; href?: string; glyph: string; state: 'ahead' | 'done' | 'missed' | 'skipped'; bits: Bits;
  /** Start, or moving it: the wide one, and then the round ones */ acts?: Act[]; /** in its corner */ more?: Act[]; /** it can be held and carried to another day: `{id: 'carry', value: 'its id, a space, the day'}` */ carry?: true;
}
export interface PlanDay { day: string; short: string; /** Today, Wednesday */ name: string; /** all of it, for whoever can't see it */ says: string; today?: true; past?: true; /** all of it's done */ ticked?: true; race?: string; cards: PlanCard[]; /** what's said where there's nothing on it */ none: string; acts?: Act[] }
export interface PlanBar { from: string; label: string; value: string; detail?: string; /** 0 to 1 */ part: number; is: 'past' | 'now' | 'ahead'; /** the race that's in it */ flag?: string }
/** One on the shelf. `minutes` is what it's found by, and `find` what else, in small letters. */
export interface ShelfOne { id: string; title: string; /** under it where there's little room, and where there's more */ says: string; detail: string; minutes: number; kind: string; group: string; find: string; href: string; bits: Bits; /** which zone it's coloured by */ zone: number; /** why it's the one for now, and how much: the least is first */ best?: { says: string; at: number } }
export interface StepRow { name: string; long: string; /** in watts, or as a pace */ end?: string; detail?: string; zone?: number }
export type PlanParts = { id: string } & (
  /** Their week, each day's session standing as the shape it is. Slid along, or a day pressed, and the card under it is that day's. */
  | { k: 'skyline'; from: string; on: string; says: string; days: PlanDay[] }
  /** The weeks up to the race. Slid along, it says what each is, and opens it: `{id, value: its Monday}`. */
  | { k: 'weeks'; title: string; end?: string; says: string; on: number; items: PlanBar[] }
  /** All the workouts there are. How long they have is the app's to slide, and what fits is found there: `stops` are what it can be, in words, and one of 0 minutes is any length. */
  | { k: 'shelf'; title: string; have: number; stops: { minutes: number; says: string }[]; kinds: string[]; any: string; /** they're looking for one by its name */ finding?: true; items: ShelfOne[]; none: string; clear: string }
  /** Step by step. `times`: all of these, over and over. */
  | { k: 'steps'; groups: { times?: string; rows: StepRow[] }[] }
);
export const PLAN_KINDS: readonly PlanParts['k'][] = ['skyline', 'weeks', 'shelf', 'steps'];
