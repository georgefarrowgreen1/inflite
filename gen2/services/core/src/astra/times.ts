// The best on each course: their own, and of those they ride with who've said yes.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const timeViews: Pick<Handlers<'core', Env>, 'astra.board' | 'astra.ghost' | 'astra.time' | 'astra.time.share' | 'astra.time.drop'> = { 'astra.board': notYet, 'astra.ghost': notYet, 'astra.time': notYet, 'astra.time.share': notYet, 'astra.time.drop': notYet };
