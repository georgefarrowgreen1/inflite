// Whether two records are one outing, and joining or parting them when a person says so.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const sameViews: Pick<Handlers<'core', Env>, 'fitness.join' | 'fitness.part'> = { 'fitness.join': notYet, 'fitness.part': notYet };
