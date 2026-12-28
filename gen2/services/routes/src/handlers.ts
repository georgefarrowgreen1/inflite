// The route planner: a way through places in order, or loops of about a length, on InFlite's own road map and by its own engine (engine/).
import { Refused, type BodyOf } from '@inflite/contract';
import type { Context, Handlers } from '@inflite/server';
import { GONE, atlasOf, inTurn } from './atlas.ts';
import { TooMany } from './engine/ground.ts';
import type { Env } from './env.ts';
import { healthViews } from './health.ts';
import { loops } from './loops.ts';
import { placesOf, wayThrough } from './places.ts';
import type { Riding } from './roads.ts';
import { routeFrom, saidOf } from './said.ts';
import { planOf, wayOf, type Found } from './way.ts';

const CREDIT = '© OpenStreetMap contributors';
type Asked = Pick<BodyOf<'routes.find'>, 'points' | 'loop' | 'again'> & Riding;
/** `once`: the same place twice running is one place. An app that's been left open since 2.3 sends them. */
async function find(c: Pick<Context<'routes.find' | 'routes.plan' | 'routes.said', Env>, 'env' | 'mine' | 'later'>, b: Asked, once = false): Promise<Found[]> {
  if (b.loop && b.points.length > 1) throw new Refused('bad_request', 'A loop goes from one place. Take the others off, or ride through them instead.', { field: 'points' });
  const atlas = atlasOf(c.env), places = placesOf(b.points, once); if (!b.loop && places.length < 2) throw new Refused('bad_request', 'Add another place to ride to, or say how long a loop should be.', { field: 'points' });
  // (a count that can't be kept is no reason to turn anyone away)
  const may = await c.env.MINE?.limit({ key: c.mine }).catch(() => ({ success: true })); if (may && !may.success) throw new Refused('slow_down', 'That’s a lot of searches. Try again in a minute.', { retry: 60 });
  const { by, rough, again: seed } = b; try {
    if (!b.loop) return [await inTurn(() => wayThrough(atlas, places, { by, rough }), c.later)]; const w = { by, rough, seed, start: places[0]!.p, metres: b.loop }, got = await inTurn(() => loops(atlas, w), c.later);
    return got.loops.map((l) => ({ coords: l.coords, roads: l.roads, turns: l.turns ?? [], points: [[0, got.off]], ...(l.name && { name: l.name }) }));
  } catch (e) { if (e instanceof Refused) throw e; if (e instanceof TooMany) throw new Refused('cannot', 'That’s too far, through places with this many roads. Choose somewhere closer.', { field: b.loop ? 'loop' : 'points' }); console.error(e instanceof Error ? e.name : 'planning failed'); throw new Refused('source_down', GONE, { retry: 30 }); }
}
export const handlers: Handlers<'routes', Env> = {
  ...healthViews,
  async 'routes.find'(c) { return { ways: (await find(c, c.body)).map(wayOf), credit: c.env.CREDIT ?? CREDIT }; },
  async 'routes.said'(c) {
    const { points, keep, pace, line, ...b } = c.body, ways = (await find(c, { ...b, points: points.map(({ lat, lon }) => ({ lat, lon })) })).map(wayOf), way = keep && ways[keep.pick]; return { ways: ways.map((w) => saidOf(w, b.by, { ...(pace && { pace }), ...(line && { line }) })), route: way ? routeFrom(way, points, b, keep.title) : null, credit: c.env.CREDIT ?? CREDIT };
  },
  async 'routes.plan'(c) {
    const { points, loop, by } = c.body; for (const [i, p] of points.entries()) if (Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) throw new Refused('bad_request', 'That isn’t a place on the map.', { field: `points.${i}` });
    const [way] = await find(c, { points: loop ? points.slice(0, 1) : points, loop: loop && Math.round(loop), by, rough: false, again: 0 }, true); return { ...planOf(way!, by), credit: c.env.CREDIT ?? CREDIT };
  },
};
