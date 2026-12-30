// (can.native 8) What the app's pages for writing an email and adding something are made of. The same in ios/Native/Sums/LetterBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
import type { Act, Face } from './paper.ts';

/** A sort of thing that can be added: round, and in its own colour. `value`: it's one of those that's said in a line, and `on` that it's this one. Otherwise pressing it goes on to its own sheet. */
export interface AddedKind { press: string; label: string; glyph: string; value?: string; on?: true }
/** What the line came to. `leaf`: its day, as a leaf of a calendar. `foot`: what's known about then. `moves`: times near it that are free, where it runs into something. */
export interface AddedCard { title: string; glyph: string; leaf?: { week: string; day: string; month: string }; when?: string; more?: string; who: Face[]; foot?: { glyph: string; text: string; bad?: true }; moves: Act[]; /** all there is to say about it */ press: string }

export type LetterParts = { id: string } & (
  /** Adding something: it's said in a line, large over the lake, and what was understood is a card under it. Typing is `say.id` with all of it, and Return `<say.id>:enter`. */
  | { k: 'adding'; say: { id: string; label: string; value: string; holds: string; most?: number; /** the words that were understood, from and up to where in it */ marks: [number, number][] }; card?: AddedCard; kinds: AddedKind[]; /** quieter, under them */ more: AddedKind[]; main: Act }
);
export const LETTER_KINDS: readonly LetterParts['k'][] = ['adding'];
