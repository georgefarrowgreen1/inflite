// (can.native 8) What the app's pages for connections, signing in, storage and the look are made of. The same in ios/Native/Sums/TuneBits.swift, and held together by the made-up pages in ios/Fixtures/papers.
import type { Act } from './paper.ts';

/** The colour of what's at the start of a row, by name: the app has two of each, for light and dark. */
export type TuneHue = 'blue' | 'red' | 'gold' | 'slate' | 'orange' | 'violet' | 'grey' | 'steel' | 'teal' | 'indigo' | 'amber' | 'green';
/** A setting, or something that has one. */
export interface TuneRow {
  id: string; title: string; detail?: string;
  /** at its start: a letter or a glyph on its colour, or with neither only a dot of it */ tile?: { hue: TuneHue; text?: string; glyph?: string };
  /** how it stands, with a dot */ state?: { text: string; tone: 'on' | 'late' | 'quiet' };
  end?: string; /** a small button at its end */ act?: Act; href?: string; /** what's told when it's pressed, where it isn't somewhere to go */ press?: string; off?: boolean;
  /** which of a few it is, ticked */ on?: boolean; /** one of some, chosen in a menu: `{id, value: which}` */ pick?: { id: string; on: string; items: { id: string; label: string }[]; off?: boolean };
  /** (can.native 14) whether it's on: `{id, value: 'on' | 'off'}` */ turn?: { id: string; on: boolean; off?: boolean };
}
export type TuneParts = { id: string } & (
  /** Rows on one card, or straight on the ground in an app at 14. `says` is under it, small, and `ends` are its last lines: something to add. */
  | { k: 'set'; title?: string; says?: string; rows: TuneRow[]; ends?: Act[] }
  /** How much room's left, large, and what's in the rest as one bar. `part` is 0 to 1 of all there is. */
  | { k: 'room'; name: string; value: string; unit: string; /** all of it, for whoever's listening */ says: string; items: { id: string; name: string; value: string; hue: TuneHue; part: number }[] }
  /** Light, dark, or as the phone is: each a small page of its own. Another's pressed: `{id, value: which}`. */
  | { k: 'looks'; label: string; on: string; items: { id: 'auto' | 'light' | 'dark'; label: string }[] }
  /** The app's icons, the same way. */
  | { k: 'icons'; title: string; on: string; items: { id: string; label: string }[] }
);
export const TUNE_KINDS: readonly TuneParts['k'][] = ['set', 'room', 'looks', 'icons'];
