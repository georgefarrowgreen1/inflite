// What should be running for someone, whenever they're here: a timer that was lost, or stopped while there was nobody to
// ask as, starts again. An area that has a timer of its own has a line here.
import type { Actor } from '@inflite/contract';
import type { Env } from './types.ts';

/** The names of the timers this account should have. */
export async function goingOn(_env: Env, _account: string, _actor: Actor): Promise<string[]> { return []; }
