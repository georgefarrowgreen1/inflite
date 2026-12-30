// (can.native 10) What the app's Library begins with is made of: a place to jump to each sort of thing, and each with what's in it, on the page itself. The same in ios/Native/Sums/RoomBits.swift,
// and held together by the made-up pages in ios/Fixtures/papers.
import type { Act, Face } from './paper.ts';

/** A letter as one line. `acts`: what a long press offers. */
export interface PostRow { id: string; face: Face; name: string; says: string; time: string; href: string; fresh?: true; acts?: Act[] }
/** Something that's to be paid. `at`: how far through the month it is, 0 to 1, where it's in this one. */
export interface Due { id: string; title: string; when: string; amount: string; href: string; at?: number; late?: true }
/** Each has a name that opens all of it. `end`: said at the other end of that. */
interface Room { title: string; href: string; end?: string }
export type RoomParts = { id: string } & (
  /** The round buttons under the title, which draw in to a bar as the page is read. Each is the `id` of one of the rooms under it, or goes to `href` where there's nothing of that sort to show. */
  | { k: 'jump'; items: { id: string; label: string; glyph: string; href: string; fresh?: true }[] }
  /** Letters. `ask`: the one that wants an answer, which can be given here. */
  | ({ k: 'post'; ask?: { id: string; face: Face; name: string; time: string; says: string; then?: string; href: string; acts: Act[] }; rows: PostRow[] } & Room)
  /** What's left of the month. `days`: one for each day so far, how high from 0 to 1. `long`: how many days the month has. `last`: how high it'll be at the end of the month, once the bills still to come have gone. `zero`: how high nothing left is, where any of it's under that. */
  | ({ k: 'purse'; value: string; says: string; about: string; days: { label: string; value: string; part: number }[]; long: number; last?: number; zero?: number; bills: Due[] } & Room)
  /** Files, each as it looks. */
  | ({ k: 'sheets'; items: { id: string; title: string; detail?: string; glyph: string; pic?: string; words?: string[]; href: string }[]; add?: Act } & Room)
  /** Things written, or kept at the top, each as its name and first words. `ink`: what's down the side of each. */
  | ({ k: 'jots'; ink: 'note' | 'trip' | 'top'; items: { id: string; title: string; says?: string; href: string; sealed?: true }[] } & Room)
  /** Lists, with what's left on each to tick off here. */
  | ({ k: 'lists'; lists: { id: string; title: string; left: string; href: string; items: { id: string; text: string; on: boolean; off?: true }[] }[] } & Room)
);
export const ROOM_KINDS: readonly RoomParts['k'][] = ['jump', 'post', 'purse', 'sheets', 'jots', 'lists'];
