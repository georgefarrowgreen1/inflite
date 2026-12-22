// Good times to be outside, what's changed since yesterday, and how a day compares with other years.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const moreViews: Pick<Handlers<'core', Env>, 'weather.more'> = { 'weather.more': notYet };
