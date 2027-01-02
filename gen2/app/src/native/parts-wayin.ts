// (can.native 14) What signing in, and every page that's open to anybody, is made of in the app: a step over the lake with one thing to do on it, or a long page of words to read. The same in
// ios/Native/Sums/WayBits.swift, and held together by the made-up pages in ios/Fixtures/papers (way-*.json).
import type { Act } from './paper.ts';

export type WayParts = { id: string } & (
  /** First on every one of them, and what makes it one. `step`: which it is, so that the next one's known to be another. `back`: how it's left. `foot`: its buttons, the one that stands out first. `links`: the quieter ones, under those. */
  | { k: 'way'; is: 'step' | 'words'; step: string; back?: Act; foot?: Act[]; links?: Act[] }
  /** A code for another device to look at: a row of 1s and 0s for each line of it, and what it's for. */
  | { k: 'qr'; rows: string[]; says: string }
  /** A few letters or figures to be read across a room, or typed on something else. */
  | { k: 'loud'; label: string; text: string }
  /** What opens the account, shown this once, to be written down: the app hides it as it's left, and copies it for this iPhone and ten minutes only. */
  | { k: 'secret'; label: string; text: string; hint?: string }
  /** How InFlite is, as the status page says it. */
  | { k: 'verdict'; state: 'fine' | 'trouble' | 'down' | 'some' | 'works' | 'unknown'; title: string; text?: string }
  /** A name, and what's meant by it. */
  | { k: 'told'; items: { id: string; title: string; text: string }[] }
);
export const WAY_KINDS: readonly WayParts['k'][] = ['way', 'qr', 'loud', 'secret', 'verdict', 'told'];
/** All that a paper may have on it with nobody signed in: words, fields, choices, a code and buttons. The app refuses one with anything else (ios/Native/Sums/WayBits.swift, `WayRule`). */
export const WAY_ONLY: readonly string[] = [...WAY_KINDS, 'say', 'head', 'note', 'input', 'choose', 'list', 'acts', 'code'];
