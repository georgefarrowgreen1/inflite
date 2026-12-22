// One company or fund, its chart, and what someone's investments have been worth over time.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const investViews: Pick<Handlers<'core', Env>, 'money.company' | 'money.chart' | 'money.worth'> = { 'money.company': notYet, 'money.chart': notYet, 'money.worth': notYet };
