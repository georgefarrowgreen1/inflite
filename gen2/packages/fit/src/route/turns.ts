// The router's own turns, as they're kept. They're never worked out from the shape of the line: a bend isn't a junction, and a wrong turn said on a road is worse than none.
import { alongs, bearing, wrap, type Line } from './line.ts';
import type { Turns, Way } from './route.ts';

/** BRouter's numbers for them. What isn't here is left out: keep going (1), off the route (12), in a straight line (16), and any we've not met. */
const WAYS: { [command: number]: Way } = { 2: 'left', 3: 'slight-left', 4: 'sharp-left', 5: 'right', 6: 'slight-right', 7: 'sharp-right', 8: 'slight-left', 9: 'slight-right', 10: 'back', 11: 'back', 13: 'roundabout', 14: 'roundabout', 15: 'back', 17: 'slight-left', 18: 'slight-right' };
/** How far to look each way from a turn, and how far round the other way the line may go there before the turn isn't believed. */
const LOOK = 12, AGAINST = 10;

/** `line` is every point the router gave, before it's thinned or joined to another, and `hints` its `voicehints` as they came: rows of point, command, and more that
 * isn't used, as an exit's number can be short and the angle at a roundabout is anything. `from`: how far along this leg begins. None when it said nothing.
 * Where two junctions are a few metres apart it can say right where the road goes left, so one the line turns against is left out. This only ever takes a turn away. */
export function turnsOf(line: Line, hints: unknown, from = 0): Turns {
  if (!Array.isArray(hints)) return []; const along = alongs(line), out: Turns = [];
  for (const row of hints as unknown[]) {
    const [i, command] = Array.isArray(row) ? row as unknown[] : [], way = typeof command === 'number' ? WAYS[command] : undefined; if (!way || typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= line.length) continue;
    const side = way.endsWith('left') ? -1 : way.endsWith('right') ? 1 : 0; let a = i, b = i; while (a > 0 && along[i]! - along[a]! < LOOK) a--; while (b < line.length - 1 && along[b]! - along[i]! < LOOK) b++;
    if (side && a < i && b > i && wrap(bearing(line[i]!, line[b]!) - bearing(line[a]!, line[i]!)) * side < -AGAINST) continue;
    out.push([Math.round(from + along[i]!), way]);
  }
  return out.sort((x, y) => x[0] - y[0]);
}
