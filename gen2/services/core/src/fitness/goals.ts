// What they're working towards.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const goalViews: Pick<Handlers<'core', Env>, 'goals.set' | 'goals.remove'> = { 'goals.set': notYet, 'goals.remove': notYet };
