// Asking a sender's site to stop: one POST to the address its own message gives, as a webhook is sent (./hooks.ts), and
// nothing in it about who's asking. The address is asked of mail, which alone decides whether it may be pressed.
import type { StopJob } from '@inflite/contract';
import { notYet } from '@inflite/server';
import type { Deps, Env } from './types.ts';

/** Throws TryLater while it's worth another go. `last`: it isn't, so mail is told that it didn't work. */
export async function stop(_env: Env, _d: Deps, _j: StopJob, _last: boolean): Promise<void> { return notYet(); }
