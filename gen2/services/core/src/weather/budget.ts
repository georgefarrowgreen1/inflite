// What InFlite may ask Open-Meteo in a day, which is one allowance for everyone here together. It's in three purses, so
// that nobody without an account can spend what someone's own forecast needs.
import type { Actor } from '@inflite/contract';

/** `out`: anyone signed out. `in`: someone signed in, for somewhere that isn't theirs. `held`: anyone's home and saved places, and what InFlite does by itself. */
export type Purse = 'out' | 'in' | 'held';
/** Which one a question comes from. `theirs`: it's about their home, or a place they've saved. */
export const purseFor = (who: Actor | null, theirs = false): Purse => !who ? 'out' : theirs || who.via === 'rule' || who.via === 'system' ? 'held' : 'in';
/** Takes `cost` from it, if there's that much left today, and says whether there was. Nothing's counted yet, so there always is. */
export async function take(_db: D1Database, _purse: Purse, _cost: number): Promise<boolean> { return true; }
