// What someone's investments and savings come to here, to set beside what the first generation says they are.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const tallyViews: Pick<Handlers<'core', Env>, 'money.tally'> = { 'money.tally': notYet };
