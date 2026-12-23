// What was found, in the shapes that are answered with: a way as a route keeps it, and, until the older app has gone, a plan.
import { Refused, type OutputOf } from '@inflite/contract';
import { NotARoute, sure } from '@inflite/fit/route/check.ts';
import { climbOf, minutesOf } from '@inflite/fit/route/climb.ts';
import { tidyBusy, tidyGround } from '@inflite/fit/route/ground.ts';
import { apart, alongs, evenly, keepable, type Line, type Point } from '@inflite/fit/route/line.ts';
import type { Busy, By, Ground, Turns } from '@inflite/fit/route/route.ts';
import { turnsOf } from '@inflite/fit/route/turns.ts';
import type { LonLat } from './lonlat.ts';
import { busyOf, groundOf, type Roads } from './roads.ts';
import { NOT_FOR_THIS } from './through.ts';

export interface Leg { coords: LonLat[]; roads: Roads | null; hints?: unknown }
/** `points`: for each place that was sent, where it is in which leg, and how far it was from there. */
export interface Found { legs: Leg[]; points: [leg: number, index: number, off: number][]; name?: string }
type Way = OutputOf<'routes.find'>['ways'][number];
/** The least of a main road that's worth telling anyone of. */
const MAIN = 200;
const lineOf = (coords: LonLat[]): Line => coords.map(([lon, lat]) => [lat, lon]), heightOf = (p: LonLat) => Number.isFinite(p[2]) ? p[2]! : null, near = (a: Point | undefined, b: Point | undefined) => !!a && !!b && apart(a, b) < 1;

export function wayOf({ legs, points, name }: Found): Way {
  const line: Line = [], heights: (number | null)[] = [], ground: Ground = [], busy: Busy = [], turns: Turns = [], starts: { from: number; along: number[] }[] = []; let from = 0;
  for (const { coords, roads, hints } of legs) {
    // (two legs can begin and end a little apart, where a road's divided; what's between them is part of the way)
    const all = lineOf(coords), along = alongs(all), metres = along.at(-1)!, same = near(line.at(-1), all[0]); if (line.length && !same) from += apart(line.at(-1)!, all[0]!);
    line.push(...all.slice(same ? 1 : 0)); heights.push(...coords.slice(same ? 1 : 0).map(heightOf)); ground.push(...groundOf(roads, metres, from)); busy.push(...busyOf(roads, metres, from)); turns.push(...turnsOf(all, hints, from)); starts.push({ from, along }); from += metres;
  }
  let s; try { s = sure(line, heights); } catch (e) { if (e instanceof NotARoute) throw new Refused('cannot', e.is === 'short' || e.is === 'long' ? e.message : NOT_FOR_THIS, { field: 'points' }); throw e; }
  const distance = Math.round(s.distance), at = (m: number) => Math.min(distance, Math.round(m));
  return { ...(name && { name }), distance, climb: s.climb ?? 0, line: keepable(s.line), heights: s.heights ? evenly(s.line, s.heights, Math.min(500, Math.max(2, Math.ceil(s.distance / 20) + 1))) : [],
    through: points.map(([leg, index]) => at(starts[leg]!.from + starts[leg]!.along[index]!)), off: points.map(([, , off]) => off),
    ground: tidyGround(ground, distance), busy: tidyBusy(tidyBusy(busy, distance, Infinity).filter(([a, b]) => b - a >= MAIN), distance), ...(turns.length && { turns: turns.slice(0, 1000).map(([m, way]): Turns[number] => [at(m), way]) }) };
}
/** Every point the router gave, and a height for each. */
export function planOf({ legs }: Found, by: By): Omit<OutputOf<'routes.plan'>, 'credit'> {
  const line: Line = [], heights: number[] = []; for (const { coords } of legs) for (const [i, p] of coords.entries()) { const [here] = lineOf([p]); if (!i && near(line.at(-1), here)) continue; line.push(here!); heights.push(Math.round((heightOf(p) ?? heights.at(-1) ?? 0) * 10) / 10); }
  const distance = Math.round(alongs(line).at(-1)!), climb = climbOf(heights); return { distance, climb, minutes: minutesOf(distance, climb, by), line, heights };
}
