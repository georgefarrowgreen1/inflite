// The Bin: what's been removed in the last thirty days and can be put back. It has no table of its own. A folder and what
// went with it share one time, which is what ties them together.
import { notYet, type Handlers } from '@inflite/server';
import type { Ctx, Env } from './env.ts';
import { restore, type Done, type Row } from './store.ts';

/** Puts back what was removed, and for a folder what went with it. `now` is the row as it's to be, `was` as it is; `undoes` is the entry this undoes, or null from the Bin. */
export async function putBack(c: Ctx, now: Row, was: Row, undoes: string | null): Promise<Done & { count: number }> { return { ...await restore(c, now, was, undoes), count: 1 }; }
export const binViews: Pick<Handlers<'core', Env>, 'bin.list' | 'bin.restore' | 'bin.remove' | 'bin.empty'> = { 'bin.list': notYet, 'bin.restore': notYet, 'bin.remove': notYet, 'bin.empty': notYet };
