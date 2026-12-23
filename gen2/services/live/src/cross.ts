// Day, once someone's mailbox has moved here or gone back: what the first generation's Mail found there is given by ours
// from now on, or the other way about, and nothing they've added to it is lost. Every step may be done twice.
import type { CrossJob } from '@inflite/contract';
import { notYet } from '@inflite/server';
import type { Deps, Env } from './types.ts';

/** The whole of it. Throws to be tried again, from the start. `last`: it won't be, by itself. */
export async function cross(_env: Env, _d: Deps, _j: CrossJob, _last: boolean): Promise<void> { return notYet(); }
