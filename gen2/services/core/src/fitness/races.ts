// Races, and how they went.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const raceViews: Pick<Handlers<'core', Env>, 'races.list' | 'races.get' | 'races.set' | 'races.remove'> = { 'races.list': notYet, 'races.get': notYet, 'races.set': notYet, 'races.remove': notYet };
