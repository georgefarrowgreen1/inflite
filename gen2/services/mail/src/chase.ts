// If nobody answers: a time to say so, kept with the conversation and let go of when someone does.
import { notYet } from '@inflite/server';
import type { Env } from './env.ts';

/** Sets when to say that nobody has answered this person's last message there, or lets it go: for the batch that makes the rest of a change. Refuses when the last word isn't theirs. */
export async function chasing(_db: D1Database, _account: string, _thread: string, _at: number | null): Promise<D1PreparedStatement[]> { return notYet(); }
/** Each minute: those whose time has come go back in the inbox, and it's said once. Never one in Spam or the Bin. (A reminder, since they chose the time.) */
export async function chased(_env: Env, _now: number): Promise<void> {}
