// (can.native 8) What the app's pages for Astra’s garage, events, times and second screen are made of. The same in ios/Native/Sums/StudioBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
import type { Act, Face } from './paper.ts';

/** How hard a sort of ride is, which is its colour: with friends, steady, or raced. */
export type Pace = 'easy' | 'steady' | 'hard';
/** One that's on another day. `day` is as short as it goes, over its time. */
export interface MeetRow { id: string; day: string; time: string; title: string; detail: string; /** all of it, for someone who can't see it */ says: string; pace: Pace; href: string; /** it's the one this page is about */ on?: true }
/** Someone's place among the others. `ink`: their team's. */
export interface BoardRow { id: string; place?: string; name: string; face?: Face; end: string; detail?: string; me?: true; ink?: 'blue' | 'amber' }
/** Someone there to be ridden against: how far they're from who's reading, and what sets off after them. `far`: where they're drawn along the hills, 0 to 1. */
export interface Rival extends BoardRow { far: number; gap?: { value: string; label: string }; act: Act }

export type StudioParts = { id: string } & (
  /** A colour to choose, as itself: `{id, value: the one that’s pressed}`. */
  | { k: 'paints'; label: string; on: string; items: { id: string; label: string; ink: string }[] }
  /** A ride or a race with others, up behind the clock: how long there is, counted by the app from `starts` (ms); or `big` in its place. `heights` are its course's, evenly along it, in `high`, which is "m" or "ft"; with none known there's only a low rise. */
  | { k: 'event'; name: string; lead: string; starts: number; big?: string; unit?: string; when: string; says: string; faces: Face[]; heights?: number[]; high?: string; href?: string; acts?: Act[] }
  | { k: 'meets'; title?: string; rows: MeetRow[] }
  | { k: 'board'; title?: string; rows: BoardRow[]; note?: string }
  /** Times on one course, over its hills. Another's pressed to go after them instead: it's the app's to keep. `mine` and `place`: the reader's own. */
  | { k: 'chase'; says: string; heights?: number[]; high?: string; on: string; mine?: { value: string; label: string }; place?: { value: string; label: string }; rivals: Rival[] }
  /** The screen it's ridden on, and what's to be opened there. */
  | { k: 'tv'; over: string; big: string; title: string; text: string; act?: Act }
  | { k: 'gears'; value: string; label: string; easier: Act; harder: Act }
);
export const STUDIO_KINDS: readonly StudioParts['k'][] = ['paints', 'event', 'meets', 'board', 'chase', 'tv', 'gears'];
