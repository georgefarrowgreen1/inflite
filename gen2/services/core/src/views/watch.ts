// Price alerts, and the evening summary: what someone is due to be told now, and when to look again.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const watchViews: Pick<Handlers<'core', Env>, 'money.watch'> = { 'money.watch': notYet };
