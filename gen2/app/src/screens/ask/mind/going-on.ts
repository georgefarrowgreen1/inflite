// One conversation, kept warm. The model has read what it's told, its look-ups, what they found and what it said; a question that follows on is
// put at the end of that, where the app still has it, and it needn't be read again. It's only for as long as every bit of it is still so and was
// right: the same day and the same few minutes, nothing here changed, nothing put forward, nothing of how their body is, no answer that had to be
// put right, and room left. Anything else is begun afresh, with what was said before told as it always was. Which of the two it was never shows. Pure.
import { tokens } from './brain.ts';
import type { Clock } from '../when.ts';
import type { Held } from './reply.ts';

export interface Talk {
  /** what the app knows it by */ id: string; /** the look-ups it has, by name: another set is another conversation */ looks: readonly string[]; /** tokens there are in it already */ used: number; /** the day and the zone everything in it was told of */ today: string; zone: string;
  /** what they'd told Ask to remember */ known: string; /** all that's been found in it: what's said next may be from any of it */ facts: readonly string[]; /** the same as the model read it, the last few, for when it has to be begun again */ told: readonly string[]; /** what it can point to, by its number, and the last number given */ held: Held; n: number; /** how many questions there have been in it */ turns: number;
}
/** How long after an answer the next question may still go on from it: long enough to read it, and short enough that the weather and their letters are as they were. */
export const LASTS = 5 * 60e3;
/** (a long one wanders, and there's always more of it to be read) */ const MOST = 8;
/** What there has to be room for besides the question and its answer: one thing looked up. */
export const SPARE = 700;
export const knownAs = (known: readonly string[]): string => known.join('\n');
/** Whether it's still so, and there's room: `needs` is what the question and its answer may come to. */
export const canGoOn = (t: Talk, o: { clock: Clock; known: readonly string[]; asks: string; needs: number; room: number }): boolean => t.today === o.clock.today && t.zone === o.clock.zone && t.turns < MOST && t.known === knownAs(o.known) && o.room - t.used - tokens(o.asks) - o.needs >= SPARE;
/** What it can point to, to be added to without changing what's kept. */
export const heldAgain = (h: Held): Held => ({ finds: new Map(h.finds), blocks: new Map(h.blocks), lines: new Map(h.lines), misses: [...h.misses] });
