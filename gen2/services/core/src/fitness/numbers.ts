// The numbers sums are done with. What was done since a day one changes is worked out again.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const numberViews: Pick<Handlers<'core', Env>, 'fitness.numbers' | 'fitness.number.set'> = { 'fitness.numbers': notYet, 'fitness.number.set': notYet };
