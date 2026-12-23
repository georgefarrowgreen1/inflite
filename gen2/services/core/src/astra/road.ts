// A private road of their own. New bytes go under a new key before the row changes, so a failure leaves something to tidy and never a road that's missing.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const roadViews: Pick<Handlers<'core', Env>, 'astra.road' | 'astra.road.keep' | 'astra.road.drop'> = { 'astra.road': notYet, 'astra.road.keep': notYet, 'astra.road.drop': notYet };
