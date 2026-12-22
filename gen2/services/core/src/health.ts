// How core is, for whoever runs InFlite: numbers and times, and nothing of anyone's.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export const healthViews: Pick<Handlers<'core', Env>, 'core.health'> = { 'core.health': notYet };
