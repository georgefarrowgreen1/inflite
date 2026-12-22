// Whose things live here now, part by part, for whoever asks before anything of the first generation is shut. Until this
// answers, everyone's count as still being there (packages/contract/src/older.ts), which is the safe way to be wrong.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export const olderViews: Pick<Handlers<'core', Env>, 'core.stands'> = { 'core.stands': notYet };
