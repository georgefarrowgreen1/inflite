// Whether someone is out on a ride: live holds back what can wait until they're home.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const ridingViews: Pick<Handlers<'core', Env>, 'day.riding'> = { 'day.riding': notYet };
