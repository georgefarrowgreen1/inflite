// How the route planner is: whether its map is there, and can be read.
import type { AnswerOf } from '@inflite/contract';
import { iso, type Handlers } from '@inflite/server';
import { atlasOf } from './atlas.ts';
import type { Env } from './env.ts';

const WHAT = 'Planning routes';
export async function healthy(env: Env, now: number): Promise<AnswerOf<'routes.health'>> {
  if (!env.ROADS) return { ok: true, numbers: [] };
  let up = false; try { up = (await atlasOf(env).kinds()).length > 0; } catch { /* it isn't there */ }
  return { ok: up, numbers: [], jobs: up ? [] : [{ name: WHAT, at: iso(now), ok: false, say: 'The route planner has no map.' }] };
}
export const healthViews: Pick<Handlers<'routes', Env>, 'routes.health'> = { 'routes.health': (c) => healthy(c.env, +c.now) };
