// The one place that names a stored file's key, or lets go of one. What's under a key never changes: a file that's
// replaced has a new key, and the old one is a version of it until it's one too many.
import type { Ctx, Env } from './env.ts';
import type { Row, Write } from './store.ts';

/** Sees that every file of an account's, or one item's, has its row in `stored`. Safe to run at any time. */
export async function known(_env: Env, _of: { account: string } | { item: string }): Promise<void> { /* 2.1's files */ }
/** The rows for files that are new in these writes, for the same batch. */
export const taken = (_db: D1Database, _writes: Write[]): D1PreparedStatement[] => [];
/** A write that gives an item other bytes: refuses if they aren't kept any more, and gives what keeps the ones it had as a version, for the same batch. */
export async function swapped(_c: Ctx, _was: Row, _now: Row): Promise<D1PreparedStatement[]> { return []; }
/** Lets go of keys that nothing names now. After the rows that named them have gone, never before. */
export async function letGo(_env: Env, _keys: string[]): Promise<void> { /* 2.1's files */ }
/** Lets go of what nothing has named for a day. The end of an account's tidying. */
export async function strays(_env: Env, _account: string, _now: number): Promise<void> { /* 2.1's files */ }
