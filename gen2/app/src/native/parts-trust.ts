// (can.native 8) What the app's pages for jobs, what Ask remembers and what it checked are made of. The same in ios/Native/Sums/TrustBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
import type { Act } from './paper.ts';

/** Some words of a line: `on` where they're the point of it. */
export interface TrustWord { t: string; on?: true }
/** Something to be ticked. All of what it says is here, as nothing's agreed to that hasn't been read. */
export interface TrustTick { id: string; title: string; detail?: string; glyph?: string; on: boolean; off?: true }
/** Something they've said. `none`: it hasn't been, and this is how it stands. `press` changes it, and `away` takes it away. */
export interface TrustLine { id: string; words: TrustWord[]; detail?: string; none?: string; press?: string; away?: Act; off?: true }
/** One that's suggested, with who did and what saying yes to it does. `href`: where its words can be changed first. */
export interface TrustAsk { id: string; words: TrustWord[]; says: string; heed?: string; told: string; href: string; acts: Act[] }
/** A time that was chosen. `had` is what there was first and why not, and `from` and `to` are how far along the days each is, 0 to 1. */
export interface TrustTime { id: string; glyph: string; title: string; now: string; more?: string; had?: string; from?: number; to?: number; /** under it: how far along, and its few letters */ marks?: { at: number; t: string }[] }

export type TrustParts = { id: string } & (
  /** What waits for a yes: ticked a line at a time, and answered where it is. The main act is first. */
  | { k: 'ticks'; title: string; says?: string; /** all of it, by itself */ href?: string; /** it's Ask's own to say, so it has the orb */ orb?: true; heeds?: string[]; rows: TrustTick[]; note?: { title: string; text: string }; foot?: string; acts: Act[] }
  /** The days a job's for, each pressed by its `id` with on or off, and its time, which `press` opens. */
  | { k: 'rota'; says: string; days: { id: string; short: string; label: string; on: boolean }[]; at: string; press: string; off?: true; acts?: Act[] }
  | { k: 'likes'; title: string; rows: TrustLine[]; foot?: string }
  /** Somewhere to say another. `note` is who'll be able to read it, and shows as it's being written. `text`: what couldn't be kept. */
  | { k: 'jot'; hint: string; send: string; note: string; most: number; text?: string; off?: true }
  | { k: 'asked'; title: string; rows: TrustAsk[] }
  | { k: 'chosen'; title?: string; rows: TrustTime[] }
  | { k: 'looked'; title: string; rows: { id: string; glyph: string; title: string; /** what it couldn't be looked at for */ not?: string; href?: string }[] }
);
export const TRUST_KINDS: readonly TrustParts['k'][] = ['ticks', 'rota', 'likes', 'jot', 'asked', 'chosen', 'looked'];
