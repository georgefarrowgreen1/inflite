// What the first generation's own pages and workers ask of inflite.ai once this InFlite answers there, and which address
// someone is at when there's more than one.
import type { Env, World } from './env.ts';

/** Every address this answers at: `ORIGIN`, then those in `ALSO`. */
export const oursOf = (env: Pick<Env, 'ORIGIN' | 'ALSO'>) => [env.ORIGIN ?? 'https://2.inflite.ai', ...(env.ALSO ?? '').split(',').map((s) => s.trim()).filter(Boolean)];
/** The address people should be at, once the one they're used to only sends them on: null while it doesn't. */
export const movedTo = (env: Pick<Env, 'ORIGIN' | 'SEND_ON'>): string | null => env.SEND_ON === '1' ? env.ORIGIN ?? null : null;
/** Answers what's an address of the first generation's and nothing else's, before a page would. Null for all the rest. */
export async function old(_w: World, _r: Request): Promise<Response | null> { return null; }
