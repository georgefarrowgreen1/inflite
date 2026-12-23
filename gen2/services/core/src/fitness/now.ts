// Fitness today: how they are, what's planned, and the numbers it's all worked out with.
import type { OutputOf } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { dayAt, zoneOr } from '../views/when.ts';
import { fitnessHome } from './home.ts';
import { FRESH } from './settings.ts';

/** Room for recordings, in bytes. */
export const ROOM = 5 * 1024 ** 3;
/** What there is to say while their training is in the older InFlite, which is where it is: the pages there say the rest. */
const nothing = (home: 'here' | 'moving' | 'older', day: string): OutputOf<'fitness.get'> => ({ home, settings: FRESH, version: 0, numbers: {}, zones: { power: null, heart: null, run: null }, form: null, today: { day, session: null, done: [], night: null, check: null, ready: null, best: null }, goals: [], next: null, race: null, stopped: [], waiting: 0, pace: {}, suggest: null, count: 0, first: null, room: { used: 0, limit: ROOM } });
export const nowViews: Pick<Handlers<'core', Env>, 'fitness.get'> = {
  async 'fitness.get'(c) { return nothing(await fitnessHome(c.env.DB, c.actor.account), dayAt(zoneOr(c.actor.zone), +c.now)); },
};
