// Asks core to go on copying what's being copied across for someone (services/core/src/carry), and writes down how far
// it has got.
import type { Deps, Env } from './types.ts';

/** The timer `carry`. Says when to ask next, or null when there's nothing being copied. */
export async function carry(_env: Env, _d: Deps, _account: string): Promise<number | null> { return null; }
