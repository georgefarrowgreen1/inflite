// What a page the app draws is made of here: a maker for each path, which says a paper whenever what's on it changes, and what each thing
// pressed on it does. The rules are in ios/NATIVE.md.
import type { ComponentType } from 'preact';
import type { Paper } from './paper.ts';

/** By the `id` of an act, a tick (`tick.id`), a switch, a choice or a field. `value`: what was typed or chosen, or `on`/`off` for a tick or a switch. */
export type Does = Record<string, (value?: string) => unknown>;
export interface MakerProps {
  /** the path, and the parts of it that were `:id` */ at: string; id?: string; /** what came after a ? */ query: Record<string, string>;
  /** Whether it's what shows now. Today is kept ready while it isn't: don't mark anything as read then. */ shows: boolean;
  /** Says what's on the page, from an effect. The same again is nothing. Null: its maker has nothing to say of it as it is, so it's read off the web's (reads.ts), or in an older app the web's own page shows. `kept`: the same as it may be
   *  kept on the phone, to open on another time, from a page that's one of those (keep.ts). Without it, it isn't kept. */
  say: (paper: Omit<Paper, 'at'> | null, does?: Does, kept?: Omit<Paper, 'at'>, /** only what each thing pressed there does from now on, with nothing said yet (wires.tsx alone) */ only?: true) => void;
}
/** Draws nothing. It uses the same hooks, words and actions as the web's own page does. */
export type Maker = ComponentType<MakerProps>;
/** A picture of someone or something, for the app to show by its key: made small here, and sent once. */
export type SendPic = (key: string, src: string) => void;
