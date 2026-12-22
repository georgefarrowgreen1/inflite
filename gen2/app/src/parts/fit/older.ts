// What the older Fitness left on this device: changes it never sent, and a ride that was paused and not saved. Its pages in InFlite
// share this address, so its database, `fitness`, is in reach. Nothing else opens that one, for Fitness or for Astra, and it's only
// ever read for the person whose it is. The shapes are final; what's behind them isn't made yet, so nothing's found and nothing's touched.

/** `changes`: what it never sent, when from, and sending it. `ride`: one that wasn't saved, and whose it is to save: a ride with a world in it is Astra's. */
export interface LeftHere { changes: { parts: string[]; at: number; send(): Promise<void> } | null; ride: { start: number; metres: number; for: 'ride' | 'astra' } | null }
export const leftHere = async (): Promise<LeftHere> => ({ changes: null, ride: null });
/** Hands the paused ride to where it belongs, once, and only when no recorder has it open: to parts/rides.ts, or to `astra`, which is given it whole.
 *  `waiting`: there's one, but not for whoever asked, or it's still being ridden. */
export const pausedRide = async (_o: { astra?: (record: unknown) => Promise<void> } = {}): Promise<'none' | 'taken' | 'waiting'> => 'none';
/** Takes away what's theirs there, for signing out, once it's been counted. */
export const forgetOlder = async (): Promise<void> => {};
