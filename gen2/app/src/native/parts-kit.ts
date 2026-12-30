// (can.native 7) What the app's pages for races, bikes and shoes, and friends are made of. The same in ios/Native/Sums/KitBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
import type { Act, Face, Part } from './paper.ts';

/** A place on the way: how far in, how high it is there, and how steep. */
export interface RaceSpot { at: string; high: string; steep: string }
/** What wears out on something. `part`: how much of the way to the next time, 0 to 1. `due`: it's time, and the first of `acts` is what says it's done. */
export interface Wear { id: string; name: string; says: string; /** how far since, and how often */ more?: string; part: number; due?: true; acts: Act[] }
export interface Bike { id: string; name: string; says: string; /** which quiet colour, always the same for the same one */ ink: number; /** all that's under it */ parts: Part[] }
export interface Pair { id: string; name: string; says: string; part?: number; due?: true; href: string }
/** What somebody's shared. `shape`: the way it went, with no place to it, in a box of 100 (path.ts). `press` opens what's been said of it. */
export interface Share { id: string; name: string; who: Face; by: string; when: string; figures: string; words?: string; shape?: string; glyph: string; /** who's said well done */ liked?: string; like?: { id: string; on: boolean; label: string }; talk: { id: string; label: string }; href?: string }

export type KitParts = { id: string } & (
  /** A race, up behind the clock: how long there is, large, and its course's hills as the edge of the page, which are slid along. `heights` has one for each of `spots`; `steeps` are its hardest climbs, 0 to 1 along. */
  | { k: 'race'; name: string; big: string; unit?: string; when: string; says: string; href?: string; heights?: number[]; spots?: RaceSpot[]; steeps?: { at: number; grade: string }[] }
  /** Days to come, each with its date large before it. */
  | { k: 'dates'; title?: string; rows: { id: string; day: string; month: string; title: string; detail?: string; says: string; href: string }[] }
  /** Their bikes, one at a time. Another's swiped to: `{id: 'bike', value: its id}`. */
  | { k: 'garage'; on: string; bikes: Bike[] }
  | { k: 'wear'; title?: string; rows: Wear[]; end?: Act }
  | { k: 'pairs'; title?: string; rows: Pair[] }
  /** Where the next outing goes, who's coming, and their answer. */
  | { k: 'outing'; says: string; href: string; /** encoded, five places */ line?: string; faces: Face[]; pill?: string; acts?: Act[] }
  | { k: 'shares'; title?: string; items: Share[]; end?: Act }
);
export const KIT_KINDS: readonly KitParts['k'][] = ['race', 'dates', 'garage', 'wear', 'pairs', 'outing', 'shares'];
