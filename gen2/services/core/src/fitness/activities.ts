// What's been done: the list, one of them, and what a person changes of it.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const activityViews: Pick<Handlers<'core', Env>, 'fitness.activities' | 'fitness.activity' | 'fitness.change'> = { 'fitness.activities': notYet, 'fitness.activity': notYet, 'fitness.change': notYet };
