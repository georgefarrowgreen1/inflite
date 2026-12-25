// The route planner's own turns, as they're kept. They're never worked out from the shape of the line: a bend isn't a junction, and a wrong turn said on a road is worse than none.
import { alongs, bearing, wrap, type Line } from './line.ts';
import type { Turns, Way } from './route.ts';

/** How far to look each way from a turn, and how far round the other way the line may go there before the turn isn't believed. */
const LOOK = 12, AGAINST = 10;

/** `line` is every point the planner gave, before it's thinned or joined to another, and `turns` which of them each turn is at. Where two junctions are a few metres apart it can
 * say right where the road goes left, so one that the line turns against is left out. This only ever takes a turn away. */
export function turnsOf(line: Line, turns: readonly (readonly [point: number, way: Way])[]): Turns {
  if (!turns.length) return []; const along = alongs(line), out: Turns = [];
  for (const [i, way] of turns) {
    if (!(i >= 0 && i < line.length)) continue; const side = way.endsWith('left') ? -1 : way.endsWith('right') ? 1 : 0; let a = i, b = i; while (a > 0 && along[i]! - along[a]! < LOOK) a--; while (b < line.length - 1 && along[b]! - along[i]! < LOOK) b++;
    if (side && a < i && b > i && wrap(bearing(line[i]!, line[b]!) - bearing(line[a]!, line[i]!)) * side < -AGAINST) continue; out.push([Math.round(along[i]!), way]);
  }
  return out.sort((x, y) => x[0] - y[0]);
}
