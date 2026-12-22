// The bests, and a year of it.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const recordViews: Pick<Handlers<'core', Env>, 'fitness.records' | 'fitness.year'> = { 'fitness.records': notYet, 'fitness.year': notYet };
