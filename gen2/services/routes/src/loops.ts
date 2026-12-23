// A loop of about a length, from 5 to 120 km: six shapes round the start, then up to three more made from what those turned into. 1.0's own search, whose numbers came
// from real loops. What's found along the way decides what's asked next, so the order of things here matters.
import { Refused } from '@inflite/contract';
import { ask, drew, failed, lanesNear, profileOf, type Asker, type No } from './ask.ts';
import { WITHIN, choose, qualityOf, scoreOf, sharedBy, type Loop, type Wanted } from './choose.ts';
import { NEAR, destination, loopOf, metresBetween, type LonLat } from './lonlat.ts';
import { connectorPoints, excursionPoints, junctionPoints, lanePoints, networkPoints, terrainPoints, type Drawn, type Terrain } from './network.ts';
import { offRoad, roadsOf, suits } from './roads.ts';
import { builtUp } from './settlements.ts';

export const SHORTEST = 5000, LONGEST = 120e3;
/** How long it may look in all, how long for something else once there's one, and how long for any one of them. */
const ALL = 75e3, OTHERS = 12e3, EACH = 30e3, MOST = 9;
/** `off`: how far the start is from a road. */
export interface Loops { loops: Loop[]; off: number }

export const NO_LOOP = 'There isn’t a good loop of that length from there. Try another length, or another place to start.';
export const noRoad = (i: number) => new Refused('cannot', 'There’s no road or trail near there. Move it closer to one.', { field: `points.${i}` });
const km = (m: number) => m < 9950 ? (m / 1000).toFixed(1).replace(/\.0$/, '') : Math.round(m / 1000).toFixed(0);
/** `nearest`: how long the nearest good one was, when there was one. */
export const noLoop = (nearest?: number) => new Refused('cannot', nearest ? `The nearest good loop from there is ${km(nearest)} km.` : NO_LOOP, { field: 'loop' });

const rural = (l: Loop) => builtUp(l.coords) <= l.metres * .06, bounded = (scale: number) => Math.min(1.8, Math.max(.35, scale));
/** Out to a point and round. `spread`: how far to each side, in degrees. The more it's spread, the nearer the points, so that it comes to the same length. */
export function shape(w: Pick<Wanted, 'start' | 'metres'>, bearing: number, scale = 1, spread = 35): LonLat[] {
  const reach = 1.55, round = (degrees: number) => 2 + 2 * Math.sqrt(1 + reach * reach - 2 * reach * Math.cos(degrees * Math.PI / 180)), radius = w.metres / 4.6 * scale * round(35) / round(spread);
  return [w.start, destination(w.start, radius, bearing - spread), destination(w.start, radius * reach, bearing), destination(w.start, radius, bearing + spread), w.start];
}
interface Probe { bearing: number; spread: number; reverse: boolean }
/** One to ask for: a shape, or points that are ready. `refined`: it's from what's been seen, and isn't bettered again. `rural`: by the router's own profile that keeps out of towns. */
interface Task extends Partial<Probe> { points?: LonLat[]; scale?: number; refined?: boolean; rural?: boolean; repair?: boolean; cost?: number; priority?: number; previous?: { scale: number; metres: number; suited: boolean } }
/** When every loop goes through a town, one more, out of the side of it with the least. */
function outOfTown(w: Wanted, probes: Probe[], found: Loop[], scale: number): Task | null {
  if (!found.length || found.some(rural)) return null; let best: Task | null = null, least = Infinity;
  for (const probe of probes) for (const turn of [-26, 0, 26]) { const points = shape(w, probe.bearing + turn, scale, probe.spread), towns = builtUp(points); if (towns < least) { least = towns; best = { points, reverse: probe.reverse, refined: true, rural: true }; } }
  return best;
}

export async function loops(a: Asker, w: Wanted): Promise<Loops> {
  const { start, metres: target } = w, end = Math.min(a.end, Date.now() + ALL), by: Asker = { ...a, end }, off = offRoad(w.by), profile = profileOf(w);
  const probes: Probe[] = [0, 3, 1, 4, 2, 5].map((turn, i) => ({ bearing: (w.seed * 137.508 + turn * 60) % 360, spread: i % 2 ? 46 : 35, reverse: w.by === 'mtb' && i % 2 === 1 }));
  // `scouts`: every one drawn. `seen`: those with nothing wrong with their shape. `near`: those that were only the wrong length.
  const found: Loop[] = [], scales: number[] = [], better: Task[] = [], scouts: Drawn[] = [], seen: Drawn[] = [], near: (Drawn & { error: number })[] = [];
  let network: LonLat[][] = [], terrain: Terrain[] = [], repair: Task | null = null, repaired = false, missed = false, leftTown = false, down: No | null = null, until = end, took = 0, leave = 0, snap: number | null = null;
  try {
    const lane = off || w.by === 'quiet' ? lanePoints(await lanesNear(by, start, target, off ? w.by : 'road'), w, probes[0]!.bearing) : null;
    for (let n = 0; n < MOST && Date.now() < end; n++) {
      // (what's being worked out goes on when nobody's waiting: so with one found, another's only begun with time to end it)
      const remaining = until - Date.now(); if (remaining <= 0 || found.length && remaining < Math.max(4000, took * 1.4)) break;
      const usual = scales[Math.floor(scales.length / 2)] ?? 1; let task: Task | null | undefined = probes[n];
      if (n === MOST - 1 && !better[0]?.refined) {
        if (!found.length) { const points = junctionPoints(seen, w) ?? connectorPoints(near, scouts, w); if (points) task = { points, refined: true }; else if (!repaired && repair && repair.cost! <= .08) task = repair; }
        else if (off && !leftTown) task = outOfTown(w, probes, found, usual);
      }
      if (!task) {
        if (n === 6 && (missed || !found.length) && scouts.length >= 2 && found.length < 3) {
          network = networkPoints(scouts, w);
          if (off) for (const one of scouts.flatMap((d) => terrainPoints(d, w)).sort((x, y) => y.priority - x.priority)) { if (terrain.some((t) => metresBetween(one.anchor, t.anchor) < 350 && metresBetween(one.via, t.via) < target * .08)) continue; terrain.push(one); if (terrain.length === 3) break; }
        }
        // (one that's been measured twice, and put right by it, comes before any that's only a guess)
        let points: LonLat[] | null | undefined; if (!better[0]?.refined) { if (n === 6 && !found.length) points = lane ?? network.shift(); if (n === 7 && found.length < 2) points = terrain.shift()?.points; }
        task = points ? { points, refined: true } : better.shift(); if (!task) { const other = network.shift() ?? terrain.shift()?.points; if (other) task = { points: other, refined: true }; }
      }
      if (!task && off && !leftTown) task = outOfTown(w, probes, found, usual); if (!task && !found.length && !repaired) task = repair; if (!task) break;
      if (task.rural) leftTown = true; if (task.repair) repaired = true;
      const scale = task.scale ?? usual, points = [...task.points ?? shape(w, task.bearing!, scale, task.spread)]; if (task.reverse) points.reverse();

      const got = await ask(by, points, task.rural ? `${profile}-rural` : profile, { most: Math.min(EACH, remaining) });
      if (!drew(got)) {
        if (got.no === 'busy') { down = 'busy'; if (found.length) break; leave = Math.min(4000, leave ? leave * 2 : 750); if (n < probes.length - 1) await a.search.wait(Math.max(0, Math.min(leave, end - Date.now()))); continue; }
        leave = 0; if (got.no === 'late' || got.no === 'gone' || got.no === 'refused' && off && !task.rural) down = got.no === 'late' ? 'late' : 'gone'; continue;
      }
      leave = 0; took = got.ms; const { coords, feature } = got; if (snap === null && (snap = metresBetween(start, coords[0]!)) > NEAR) throw noRoad(0); // (the rest would begin at the same road)
      const track = loopOf(start, coords); if (!track) continue;
      const roads = roadsOf(feature, w.by), suited = suits(roads, track.metres, w), error = Math.abs(track.metres - target) / target, quality = qualityOf(coords); let next = bounded(scale * target / track.metres);
      if (n < 6) { missed ||= !suited || error > WITHIN; scouts.push({ track, roads }); }
      if (quality.excursion && suited && !repaired) {
        const removed = quality.excursion.to - quality.excursion.from, cost = (Math.abs(track.metres - removed - target) + removed) / target;
        if (!repair || cost < repair.cost!) { const without = excursionPoints(track, quality.excursion, w); if (without) repair = { points: without, cost, refined: true, repair: true }; }
      }
      if (quality.overlap > .4 || quality.back > 10 || quality.excursion) continue; if (roads && n < MOST - 1) seen.push({ track, roads });
      if (!task.points && !task.scale) { scales.push(next); scales.sort((x, y) => x - y); }
      const was = task.previous, between = !!was && (was.metres - target) * (track.metres - target) < 0;
      // (its length can jump when a point falls on another road, so between one too long and one too short is the place to look)
      if (between) next = bounded(was.scale + (scale - was.scale) * (target - was.metres) / (track.metres - was.metres));
      if ((suited || was?.suited) && !task.refined && (!suited || error > .05) && Math.abs(next - scale) > .015) {
        better.push({ bearing: task.bearing, spread: task.spread, scale: next, reverse: task.reverse, previous: { scale, metres: track.metres, suited }, refined: !!was, priority: error <= WITHIN && suited ? error + 1 : between ? error * .25 : error }); better.sort((x, y) => x.priority! - y.priority!);
      }
      if (!suited) continue;
      if (error > WITHIN) { if (error <= .35 && track.metres >= SHORTEST && track.metres <= LONGEST) near.push({ track, roads, error }); continue; }

      const loop: Loop = { ...track, roads, quality, hints: feature.properties?.voicehints };
      if (!off || leftTown || rural(loop)) until = Math.min(until, Date.now() + OTHERS); // (one off the road has its try out of town first)
      const same = found.findIndex((other) => sharedBy(loop, other) > .88); if (same < 0) found.push(loop); else if (scoreOf(loop, w) < scoreOf(found[same]!, w)) found[same] = loop;
      if (found.length >= 5 && n >= 5) break;
    }
  } catch (e) { if (!(e instanceof Refused) || e.code !== 'slow_down' || !found.length) throw e; } // (what's been found already is an answer)
  if (found.length) return { loops: choose(found, w), off: Math.round(snap!) };
  const nearest = near.sort((x, y) => x.error - y.error)[0]?.track.metres; if (down === 'busy' || down && !nearest) throw failed(down); if (!nearest && Date.now() >= end) throw failed('late'); throw noLoop(nearest);
}
