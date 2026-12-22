// Finding a company or a fund by its name or symbol, and headlines about it.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const findViews: Pick<Handlers<'core', Env>, 'money.find' | 'money.news'> = { 'money.find': notYet, 'money.news': notYet };
