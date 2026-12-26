// Copying an area across from the first generation: a new item here for each thing there, which stays where it was. Every
// area is copied the same way: read all of it, copy it, count both sides, compare them, and only then switch. Each has a
// file beside this one and a line below. Who may, and when, is live's to say (services/live/src/moving.ts).
import { Refused, type AnswerOf } from '@inflite/contract';
import type { Context, Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { astra } from './astra.ts';
import { holdsAstra } from './astra-new.ts';
import { files, holdsFiles } from './files.ts';
import { holdsFitness } from './fit-empty.ts';
import { fitness } from './fitness.ts';
import { holdsPhoto, photo } from './photo.ts';
import { holdsWeather, weather } from './weather.ts';

export type Area = Context<'carry.run', Env>['body']['area'];
/** Goes as far as it can in one go, towards `to`, and says where it's got to and when to ask again. Safe to stop anywhere, and to ask twice. */
export type Mover = (c: Context<'carry.run', Env>) => Promise<AnswerOf<'carry.run'>>;
export const movers: Partial<Record<Area, Mover>> = { files, photo, weather, fitness, astra };
/** Whether there's anything there to copy, by the same reading that copying begins with. Each refuses when it couldn't be told: that's never "nothing". */
const holds: Record<Context<'carry.holds', Env>['query']['area'], (c: Context<'carry.run', Env>) => Promise<boolean>> = { files: holdsFiles, photo: holdsPhoto, weather: holdsWeather, fitness: holdsFitness, astra: (c) => holdsAstra(c) };
/** One row of `carried`: a thing there, and what became of it. `raw` and `more` are JSON. */
export interface Carried { account: string; area: string; ref: string; part: string; item: string | null; kind: string; there: number; key: string | null; size: number; sha: string | null; raw: string; more: string; state: 'found' | 'copied' | 'here' | 'stuck' | 'left'; here: number | null; out: number | null; error: string | null; tries: number; at: number }
export const carryViews: Pick<Handlers<'core', Env>, 'carry.run' | 'carry.holds'> = {
  async 'carry.run'(c) { const go = movers[c.body.area]; if (!go) throw new Refused('cannot', 'That can’t be moved here yet.'); return go(c); },
  async 'carry.holds'(c) { if (!c.actor.gen1) throw new Refused('source_signed_out'); return { holds: await holds[c.query.area](c as unknown as Context<'carry.run', Env>) }; },
};
