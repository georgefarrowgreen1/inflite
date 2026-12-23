// The route planner's front: a way through places in order, or a loop of about a length, on InFlite's own router.
import { Refused, type BodyOf } from '@inflite/contract';
import type { Context, Handlers } from '@inflite/server';
import { NOWHERE, type Asker } from './ask.ts';
import type { Env } from './env.ts';
import { healthViews } from './health.ts';
import { LONGEST, SHORTEST, loops } from './loops.ts';
import type { Riding } from './roads.ts';
import { smallOrLong } from './small-or-long.ts';
import { placesOf, through } from './through.ts';
import { Search } from './turn.ts';
import { planOf, wayOf, type Found } from './way.ts';

const CREDIT = '© OpenStreetMap contributors. Routes by BRouter.', /** the front door waits 88 s for an answer */ WAIT = 80e3;
type Asked = Pick<BodyOf<'routes.find'>, 'points' | 'loop' | 'again'> & Riding;
/** `once`: the same place twice running is one place. An app that's been left open since 2.3 sends them. */
async function find(c: Pick<Context<'routes.find' | 'routes.plan', Env>, 'env' | 'mine' | 'later'>, b: Asked, once = false): Promise<Found[]> {
  if (b.loop && b.points.length > 1) throw new Refused('bad_request', 'A loop goes from one place. Take the others off, or ride through them instead.', { field: 'points' });
  if (!c.env.ROUTER) throw new Refused('source_down', NOWHERE); const places = placesOf(b.points, once); if (!b.loop && places.length < 2) throw new Refused('bad_request', 'Add another place to ride to, or say how long a loop should be.', { field: 'points' });
  const search = new Search(c.mine, c.later), a: Asker = { env: c.env, search, end: Date.now() + WAIT };
  try {
    if (!b.loop) return [await through(a, places, b)];
    const w = { by: b.by, rough: b.rough, start: places[0]!.p, metres: b.loop, seed: b.again }, got = await (b.loop < SHORTEST || b.loop > LONGEST ? smallOrLong : loops)(a, w);
    return got.loops.map((l) => ({ legs: [l], points: [[0, 0, got.off]], ...(l.name && { name: l.name }) }));
  } finally { search.done(); }
}
export const handlers: Handlers<'routes', Env> = {
  ...healthViews,
  async 'routes.find'(c) { return { ways: (await find(c, c.body)).map(wayOf), credit: c.env.CREDIT ?? CREDIT }; },
  async 'routes.plan'(c) {
    const { points, loop, by } = c.body; for (const [i, p] of points.entries()) if (Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) throw new Refused('bad_request', 'That isn’t a place on the map.', { field: `points.${i}` });
    const [way] = await find(c, { points: loop ? points.slice(0, 1) : points, loop: loop && Math.round(loop), by, rough: false, again: 0 }, true); return { ...planOf(way!, by), credit: c.env.CREDIT ?? CREDIT };
  },
};
