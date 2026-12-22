// How identity is, for whoever runs InFlite: numbers and times, and nobody's name. And their word that older accounts,
// too many at once to believe, really have gone.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export const health: Pick<Handlers<'identity', Env>, 'identity.health' | 'older.agree'> = { 'identity.health': notYet, 'older.agree': notYet };
