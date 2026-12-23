// How it's going, over months and years.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const progressViews: Pick<Handlers<'core', Env>, 'fitness.progress'> = { 'fitness.progress': notYet };
