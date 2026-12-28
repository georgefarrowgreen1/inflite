// A way as an assistant is told of it, in figures; and as a route to keep, the same as if it had been planned in InFlite (app/src/screens/fitness/routes/draft.ts).
import type { AnswerOf, BodyOf, NewItem } from '@inflite/contract';
import { climbs, heightAt, minutesOf, type Pace } from '@inflite/fit/route/climb.ts';
import { decode } from '@inflite/fit/route/line.ts';
import { routeOf } from '@inflite/fit/route/route.ts';

type Way = AnswerOf<'routes.find'>['ways'][number]; type By = BodyOf<'routes.find'>['by']; type Spot = BodyOf<'routes.said'>['points'][number];
/** How many heights a picture of it needs. */
const DRAWN = 60;
export function saidOf(w: Way, by: By, o: { pace?: Pace; line?: true } = {}): AnswerOf<'routes.said'>['ways'][number] {
  const unpaved = w.ground.reduce((n, [from, on], i) => on === 'gravel' || on === 'rough' ? n + (w.ground[i + 1]?.[0] ?? w.distance) - from : n, 0);
  return { ...(w.name ? { name: w.name } : {}), distance: w.distance, climb: w.climb, minutes: minutesOf(w.distance, w.climb, by, o.pace), unpaved, busy: w.busy.reduce((n, [a, b]) => n + b - a, 0), through: w.through,
    heights: w.heights.length > 1 ? Array.from({ length: Math.min(DRAWN, w.heights.length) }, (_, i, all = Math.min(DRAWN, w.heights.length)) => Math.round(heightAt(w.heights, w.distance, w.distance * i / (all - 1)))) : [], climbs: climbs(w.heights, w.distance), ...(o.line ? { line: w.line } : {}) };
}
/** What it's called when nobody's said, as the planner calls one. */
function called(w: Way, points: Spot[], loop: boolean): string {
  const from = points[0]!, to = points.at(-1)!, round = loop || from.lat === to.lat && from.lon === to.lon, far = `${Math.round(w.distance / 1000)} km`;
  return round ? from.label ? `Loop from ${from.label}, ${far}` : `Loop, ${far}` : to.label ? from.label ? `${from.label} to ${to.label}` : `To ${to.label}` : from.label ? `From ${from.label}, ${far}` : `Route, ${far}`;
}
export function routeFrom(w: Way, points: Spot[], b: { loop?: number; by: By }, title?: string): NewItem {
  const { through: along } = w; return routeOf({ title: title?.trim() || called(w, points, !!b.loop), line: decode(w.line), even: w.heights.length > 1 ? w.heights : null, distance: w.distance, climb: w.climb, ground: w.ground, busy: w.busy, ...(w.turns?.length ? { turns: w.turns } : {}),
    by: b.by, made: 'planned', through: points.map((p, i) => ({ lat: p.lat, lon: p.lon, ...(p.label ? { label: p.label } : {}), ...(along[i] === undefined ? {} : { at: along[i] }) })) }) as NewItem;
}
