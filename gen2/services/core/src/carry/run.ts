// Copying an area across from the first generation: a new item here for each thing there, which stays where it was. Every
// area is copied the same way: read all of it, copy it, count both sides, compare them, and only then switch. Each has a
// file beside this one and a line below. Who may, and when, is live's to say (services/live/src/moving.ts).
import { Refused, type AnswerOf } from '@inflite/contract';
import type { Context, Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { files } from './files.ts';
import { photo } from './photo.ts';
import { weather } from './weather.ts';

export type Area = Context<'carry.run', Env>['body']['area'];
/** Goes as far as it can in one go, towards `to`, and says where it's got to and when to ask again. Safe to stop anywhere, and to ask twice. */
export type Mover = (c: Context<'carry.run', Env>) => Promise<AnswerOf<'carry.run'>>;
export const movers: Partial<Record<Area, Mover>> = { files, photo, weather };
export const carryViews: Pick<Handlers<'core', Env>, 'carry.run'> = {
  async 'carry.run'(c) { const go = movers[c.body.area]; if (!go) throw new Refused('cannot', 'That can’t be moved here yet.'); return go(c); },
};
