// Nights' sleep, and how someone feels in the morning.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const nightViews: Pick<Handlers<'core', Env>, 'fitness.nights' | 'fitness.night' | 'fitness.check' | 'fitness.nights.apply'> = { 'fitness.nights': notYet, 'fitness.night': notYet, 'fitness.check': notYet, 'fitness.nights.apply': notYet };
