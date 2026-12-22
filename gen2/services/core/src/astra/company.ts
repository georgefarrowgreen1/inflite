// Who someone rides with, and the race they're in: what live asks before anyone sees anyone.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const companyViews: Pick<Handlers<'core', Env>, 'astra.company'> = { 'astra.company': notYet };
