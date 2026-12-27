// What was found, in the shapes that are answered with: a way as a route keeps it, and, until the older app has gone, a plan.
import { Refused, type OutputOf } from '@inflite/contract';
import { NotARoute, sure } from '@inflite/fit/route/check.ts';
import { climbOf, minutesOf } from '@inflite/fit/route/climb.ts';
import { tidyBusy, tidyGround } from '@inflite/fit/route/ground.ts';
import { alongs, evenly, keepable, type Line } from '@inflite/fit/route/line.ts';
import type { By, Turns, Way as Turning } from '@inflite/fit/route/route.ts';
import { turnsOf } from '@inflite/fit/route/turns.ts';
import type { LonLat } from './lonlat.ts';
import { busyOf, groundOf, type Roads } from './roads.ts';
import { NOT_FOR_THIS } from './places.ts';

/** `turns`: which point of the line, and which way there. `points`: for each place that was sent, which point of the line it is, and how far it was from there. */
export interface Found { coords: LonLat[]; roads: Roads | null; turns: [point: number, way: Turning][]; points: [index: number, off: number][]; name?: string }
type Way = OutputOf<'routes.find'>['ways'][number];
/** The least of a main road that's worth telling anyone of. */
const MAIN = 200;
const lineOf = (coords: LonLat[]): Line => coords.map(([lon, lat]) => [lat, lon]), heightOf = (p: LonLat) => Number.isFinite(p[2]) ? p[2]! : null;

export function wayOf({ coords, roads, turns, points, name }: Found): Way {
  const line = lineOf(coords), heights = coords.map(heightOf), along = alongs(line), metres = along.at(-1)!, told = turnsOf(line, turns);
  let s; try { s = sure(line, heights); } catch (e) { if (e instanceof NotARoute) throw new Refused('cannot', e.is === 'short' || e.is === 'long' ? e.message : NOT_FOR_THIS, { field: 'points' }); throw e; }
  const distance = Math.round(s.distance), at = (m: number) => Math.min(distance, Math.round(m));
  return { ...(name && { name }), distance, climb: s.climb ?? 0, line: keepable(s.line), heights: s.heights ? evenly(s.line, s.heights, Math.min(500, Math.max(2, Math.ceil(s.distance / 20) + 1))) : [],
    through: points.map(([index]) => at(along[index]!)), off: points.map(([, off]) => off),
    ground: tidyGround(groundOf(roads, metres), distance), busy: tidyBusy(tidyBusy(busyOf(roads, metres), distance, Infinity).filter(([a, b]) => b - a >= MAIN), distance), ...(told.length && { turns: told.slice(0, 1000).map(([m, way]): Turns[number] => [at(m), way]) }) };
}
/** Every point of it, and a height for each. */
export function planOf({ coords }: Found, by: By): Omit<OutputOf<'routes.plan'>, 'credit'> {
  const line = lineOf(coords), heights: number[] = []; for (const p of coords) heights.push(Math.round((heightOf(p) ?? heights.at(-1) ?? 0) * 10) / 10);
  const distance = Math.round(alongs(line).at(-1)!), climb = climbOf(heights); return { distance, climb, minutes: minutesOf(distance, climb, by), line, heights };
}
