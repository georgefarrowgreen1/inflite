// How far each rider has got in a race. It only ever goes forward.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const progressViews: Pick<Handlers<'core', Env>, 'astra.progress'> = { 'astra.progress': notYet };
