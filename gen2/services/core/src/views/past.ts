// A bill's earlier payments, and payments that come round without being written down.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const pastViews: Pick<Handlers<'core', Env>, 'money.past' | 'money.past.keep' | 'money.regular'> = { 'money.past': notYet, 'money.past.keep': notYet, 'money.regular': notYet };
