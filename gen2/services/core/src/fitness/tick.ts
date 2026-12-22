// What's due without anyone asking: the night's plan, a reminder, sums to do again, bytes nobody named.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const tickViews: Pick<Handlers<'core', Env>, 'fitness.tick'> = { 'fitness.tick': notYet };
