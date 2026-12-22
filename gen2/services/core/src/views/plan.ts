// What someone has chosen for looking ahead, and whether they're told each evening.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const planViews: Pick<Handlers<'core', Env>, 'money.plan'> = { 'money.plan': notYet };
