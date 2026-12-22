// What people tell whoever runs InFlite: a problem, a screen that broke, or a person. It goes to them and nowhere else.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export const reports: Pick<Handlers<'identity', Env>, 'report.make' | 'report.list' | 'report.close'> = { 'report.make': notYet, 'report.list': notYet, 'report.close': notYet };
