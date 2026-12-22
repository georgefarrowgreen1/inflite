// Recordings on their way to another service, and how the last ones went.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const sendViews: Pick<Handlers<'core', Env>, 'fitness.send' | 'fitness.wanted' | 'fitness.passed'> = { 'fitness.send': notYet, 'fitness.wanted': notYet, 'fitness.passed': notYet };
