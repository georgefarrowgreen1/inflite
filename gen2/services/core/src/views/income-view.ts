// What someone's investments have paid them, and may: what's coming, who pays, and the tax year.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const incomeViews: Pick<Handlers<'core', Env>, 'money.income'> = { 'money.income': notYet };
