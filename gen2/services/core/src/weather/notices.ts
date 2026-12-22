// Rain on its way and new warnings, at the places someone chose. live asks, sends them, and says which it took.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const weatherNoticeViews: Pick<Handlers<'core', Env>, 'weather.notices'> = { 'weather.notices': notYet };
