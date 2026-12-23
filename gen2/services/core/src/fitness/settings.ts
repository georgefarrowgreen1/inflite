// What someone has told Fitness: the days they have, what they're aiming at, and which plan they follow.
import type { FitSettings } from '@inflite/contract';
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

/** For someone who hasn't said anything yet: no plan, so nothing is put in their diary until they ask for one. */
export const FRESH: FitSettings = { days: [0, 60, 0, 60, 0, 120, 90], at: [null, null, null, null, null, null, null], run: false, swim: false, aim: 'balanced', mode: 'build', level: 'some', plan: { is: 'none' }, nights: 'auto', strava: false, remind: null, examples: false, maps: 'ask', ask: true };
export const settingViews: Pick<Handlers<'core', Env>, 'fitness.set'> = { 'fitness.set': notYet };
