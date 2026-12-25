// A loop of about a length: made on the map (engine/loop.ts), then measured as it'd be ridden, and the best few chosen from.
import { Refused } from '@inflite/contract';
import { WITHIN, choose, qualityOf, sharedBy, type Loop, type Wanted } from './choose.ts';
import { look, type Atlas } from './engine/cells.ts';
import { draw } from './engine/drawn.ts';
import { TooMany, around, nearby, open, put, type Here } from './engine/ground.ts';
import { rounds, type Round } from './engine/loop.ts';
import { isLost, through } from './engine/ways.ts';
import { NEAR, destination, loopOf, metresBetween, type LonLat } from './lonlat.ts';
import { offRoad, rideable, roadsOf, suits } from './roads.ts';

/** `off`: how far the start is from a road. */
export interface Loops { loops: Loop[]; off: number }
export const NO_LOOP = 'There isn’t a good loop of that length from there. Try another length, or another place to start.';
export const noRoad = (i: number) => new Refused('cannot', 'There’s no road or trail near there. Move it closer to one.', { field: `points.${i}` });
const km = (m: number) => m < 9950 ? (m / 1000).toFixed(1).replace(/\.0$/, '') : Math.round(m / 1000).toFixed(0);
/** `nearest`: how long the nearest good one was, when there was one. */
export const noLoop = (nearest?: number) => new Refused('cannot', nearest ? `The nearest good loop from there is ${km(nearest)} km.` : NO_LOOP, { field: 'loop' });

/** The longest that's made from every road in reach. The roads for more than that don't fit in a Worker's memory. */
export const WHOLE = 150e3; const DRAWN = 16, ENOUGH = 7;
export async function loops(atlas: Atlas, w: Wanted): Promise<Loops> {
  if (w.metres > WHOLE) return long(atlas, w);
  const by = await nearby(atlas, [w.start], w, NEAR); if (!by[0]!.length) throw noRoad(0); let nearest: number | undefined;
  // (off-road, again when there wasn't enough of it: this time well out of the way for it)
  for (const keen of offRoad(w.by) ? [false, true] : [false]) {
    // (round a big city there's no room for every street of it, and then only for what's nearer, where a loop has to be a rounder one)
    let g: Here | undefined; for (const [part, less] of [[1, 0], [1, 1], [.8, 1], [.65, 1]] as const) { const reach = Math.max(3000, w.metres * .385 * part); try { g = await open(atlas, around([w.start], reach * .95), w, by, (lon, lat) => metresBetween(w.start, [lon, lat]) < reach, keen, { places: [w.start], less }); break; } catch (e) { if (!(e instanceof TooMany)) throw e; } } if (!g) return long(atlas, w);
    let on = put(g, by)[0]!, all = rounds(g, on, w.metres, w.seed);
    // (the nearest road can be one that goes nowhere: somebody's drive, with a stile at the end)
    if (!all.length) { on = put(g, by, true)[0] ?? on; all = rounds(g, on, w.metres, w.seed); }
    all = all.slice(0, DRAWN * 2); await look(atlas, g.r, all.flatMap((x) => x.way.roads)); const got = measured(g, all, w); nearest ??= got.nearest; if (got.found.length) return { loops: choose(got.found, w), off: Math.round(on.off) };
  }
  throw noLoop(nearest);
}
/** Those that are worth offering, as they'd be ridden. */
function measured(g: Here, all: Round[], w: Wanted): { found: Loop[]; nearest?: number } {
  const found: Loop[] = [], sides = new Map<number, number>(), least = Math.min(1000, w.metres / 2); let nearest: number | undefined;
  for (const strict of [true, false]) {
    let drawn = 0; for (const { way, bearing } of all) {
      if (drawn >= DRAWN || found.length >= ENOUGH) break; if ((sides.get(bearing) ?? 0) >= 2) continue; drawn++; const { coords, rows, turns } = draw(g.r, g.c, g.kinds, [way]), track = loopOf(w.start, coords, least), roads = roadsOf(rows, w.by); if (!track || !rideable(roads, w)) continue;
      const quality = qualityOf(coords); if (strict && (quality.overlap > .4 || quality.back > 10 || quality.excursion) || !suits(roads, track.metres, w)) continue; if (Math.abs(track.metres - w.metres) / w.metres > WITHIN) { nearest ??= track.metres; continue; }
      const loop: Loop = { ...track, roads, quality, turns }; if (!found.some((x) => sharedBy(x, loop) > .88)) { found.push(loop); sides.set(bearing, (sides.get(bearing) ?? 0) + 1); }
    }
    if (found.length) break;
  }
  return { found, ...(nearest !== undefined && { nearest }) };
}

/** One that's too long for that: through three places round a circle, made larger or smaller until it's about right, in a few directions. */
async function long(atlas: Atlas, w: Wanted): Promise<Loops> {
  let best: { loop: Loop; bad: number; error: number; off: number } | null = null;
  for (const turn of [40, 160, 280]) {
    for (let r = w.metres / (2 * Math.PI * 1.22), tries = 0; tries < 3; tries++) {
      const towards = turn + w.seed * 137.508, middle = destination(w.start, r, towards), ring: LonLat[] = [90, 180, 270].map((x) => destination(middle, r, towards + 180 + x)), got = await through(atlas, [w.start, ...ring, w.start], w, 3000); if (isLost(got)) break;
      if (metresBetween(w.start, got.coords[0]!) > NEAR) throw noRoad(0); const track = loopOf(w.start, got.coords); if (!track) break; const roads = roadsOf(got.rows, w.by), quality = qualityOf(got.coords), error = Math.abs(track.metres - w.metres) / w.metres, bad = error * 2 + quality.overlap;
      if (rideable(roads, w) && (!best || bad < best.bad)) best = { loop: { ...track, roads, quality, turns: got.turns }, bad, error, off: Math.round(got.off[0]!) }; if (error < .06) break; r *= Math.min(1.8, Math.max(.5, w.metres / track.metres));
    }
    if (best && best.bad < .2) break;
  }
  if (!best) throw noLoop(); if (best.error > .25) throw noLoop(best.loop.metres); return { loops: [best.loop], off: best.off };
}
