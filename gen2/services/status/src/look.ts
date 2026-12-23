// The clock: what's in list.ts looked at, and what it comes to.
import type { Env } from './env.ts';
import { shown, type Part } from './list.ts';
import type { Look } from './save.ts';

/** Looks, all at once, and keeps nothing: for the clock, and for the page when what's kept can't be read. */
export async function look(_env: Pick<Env, 'WATCHES'>, which: readonly Part[] = shown): Promise<Look[]> { return which.map((p) => ({ part: p.id, state: 'unknown', ms: null, why: null })); /* 2.2's looking */ }
export async function tick(_env: Env, _now: number): Promise<void> { /* nothing's looked at yet, and the page says so */ }
