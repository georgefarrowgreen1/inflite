// Someone's garage and career: one row each, replaced only by a device that has seen what's there.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const keptViews: Pick<Handlers<'core', Env>, 'astra.kept' | 'astra.keep'> = { 'astra.kept': notYet, 'astra.keep': notYet };
