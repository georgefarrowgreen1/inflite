// A loop under 5 km or over 120, where 1.0's search was never tried: rounds of about the right size in a few directions, each made longer or shorter until it fits, and the best of them.
import { Refused } from '@inflite/contract';
import { askAgain, drew, failed, profileOf, type Asker } from './ask.ts';
import { qualityOf, type Loop, type Wanted } from './choose.ts';
import { NEAR, destination, loopOf, metresBetween } from './lonlat.ts';
import { NO_LOOP, noLoop, noRoad, type Loops } from './loops.ts';
import { rideable, roadsOf } from './roads.ts';

const MOST = 9, /** near enough to stop at, and the furthest off that's still worth giving */ GOOD = .06, FURTHEST = .25;
export async function smallOrLong(a: Asker, w: Wanted): Promise<Loops> {
  const profile = profileOf(w), { start, metres: length } = w; let best: { loop: Loop; error: number; bad: number } | null = null, off = 0, asked = 0;
  try {
    for (const turn of [40, 160, 280, 100]) {
      // (roads wander: a circle of this size comes to about the right length by them)
      for (let r = length / (2 * Math.PI * 1.25), tries = 0; tries < 3 && asked < MOST; tries++) {
        const towards = turn + w.seed * 137.508, middle = destination(start, r, towards), ring = [90, 180, 270].map((x) => destination(middle, r, towards + 180 + x)); asked++;
        const got = await askAgain(a, [start, ...ring, start], profile, false); if (!drew(got)) { if (got.no === 'road' || got.no === 'outside') break; if (best && best.error <= FURTHEST) return { loops: [best.loop], off }; throw failed(got.no); }
        const snap = metresBetween(start, got.coords[0]!); if (snap > NEAR) throw noRoad(0); off = Math.round(snap);
        const track = loopOf(start, got.coords, Math.min(1000, length / 2)); if (!track) break; const roads = roadsOf(got.feature, w.by), quality = qualityOf(got.coords), error = Math.abs(track.metres - length) / length, bad = error * 2 + quality.overlap;
        if (rideable(roads, w) && (!best || bad < best.bad)) best = { loop: { ...track, roads, quality, hints: got.feature.properties?.voicehints }, error, bad }; if (error < GOOD) break;
        r *= Math.min(2.5, Math.max(.3, length / track.metres));
      }
      if (best && best.error < .08 && best.bad < .3 || asked >= MOST) break;
    }
  } catch (e) { if (!(e instanceof Refused) || e.code !== 'slow_down' || !best || best.error > FURTHEST) throw e; }
  if (!best) throw new Refused('cannot', NO_LOOP, { field: 'loop' }); if (best.error > FURTHEST) throw noLoop(best.loop.metres); return { loops: [best.loop], off };
}
