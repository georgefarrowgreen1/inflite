// Routes someone has kept: what's made from a file, one turned round, a ride planned with one, and a list of them in order. Pure.
import type { Item, NewItem } from '@inflite/contract';
import { minutesOf, type Pace } from '@inflite/fit/route/climb.ts'; import type { Read } from '@inflite/fit/route/gpx.ts'; import { decode, type Line, type Point } from '@inflite/fit/route/line.ts'; import { otherWay, routeOf, wayOf, type NewRoute, type RouteWay } from '@inflite/fit/route/route.ts';
import { finder } from '../../../parts/find.ts'; import { MIN, dayAt, instantOn } from '../../../parts/words.ts';
import { farFrom } from '../route.ts';

export type RouteItem = Extract<Item, { type: 'document' }>;
export const isRoute = (i: Item | null | undefined): i is RouteItem => i?.type === 'document' && i.data.kind === 'route';

/* ---- from a file ---- */
/** What's kept of one that was in a file. */
export const newFrom = (r: Read, title: string): NewRoute => routeOf({ title: title.trim() || r.title, line: r.line, heights: r.heights, distance: r.distance, climb: r.climb, turns: r.turns, stops: r.stops, made: r.ridden ? 'ridden' : 'file' });
/** It as it'll be once it's kept, to look at first. */
export const wayFrom = (r: Read): RouteWay => wayOf(newFrom(r, r.title))!;

/* ---- the other way round ---- */
const OF_IT = ['line', 'heights', 'distance', 'climb', 'by', 'through', 'ground', 'busy', 'turns', 'stops', 'made'] as const;
/** What changes to make it `to`: all of the route itself, with what `to` hasn't got taken away. */
export function patchTo(item: RouteItem, to: RouteWay): Record<string, unknown> { const { data } = routeOf({ ...to, heights: null, even: to.heights }); return Object.fromEntries(OF_IT.flatMap((k): [string, unknown][] => k in data ? [[k, data[k as keyof typeof data]]] : item.data[k] === undefined ? [] : [[k, null]])); }
/** Null when there's no line to turn. */
export const turned = (item: RouteItem): Record<string, unknown> | null => { const way = wayOf(item); return way && patchTo(item, otherWay(way)); };

/* ---- a ride with it ---- */
/** A ride on that day, as long as it's likely to take, that has this for its route. */
export const rideWith = (route: { id: string; title: string }, way: RouteWay, starts: string, title: string, pace?: Pace | null): NewItem => { const minutes = minutesOf(way.distance, way.climb, way.by, pace); return { type: 'activity', title: title.trim() || route.title, starts, ends: new Date(Date.parse(starts) + minutes * MIN).toISOString(), links: [route.id], data: { sport: 'ride', planned: true, done: false, minutes, distance: way.distance, ...(way.climb === null ? {} : { climb: way.climb }), route: route.id } }; };
/** Those that have this for their route: what's still to come first, the soonest at the top, then what's been done, the latest first. One with a day and no time is still to come until that day is over. */
export function usedFor(all: Item[], id: string, now: number, zone: string): { next: Extract<Item, { type: 'activity' }>[]; done: Extract<Item, { type: 'activity' }>[] } {
  const mine = all.filter((i): i is Extract<Item, { type: 'activity' }> => i.type === 'activity' && i.data.route === id), today = dayAt(zone, now), when = (i: Item) => i.starts ? Date.parse(i.starts) : i.allDay ? Date.parse(instantOn(zone, i.allDay, '00:00')) : 0, todo = (i: (typeof mine)[number]) => i.data.planned && !i.data.done && (i.allDay ? i.allDay >= today : when(i) + (i.data.minutes ?? 0) * MIN > now);
  return { next: mine.filter(todo).sort((a, b) => when(a) - when(b)), done: mine.filter((i) => !todo(i)).sort((a, b) => when(b) - when(a)) };
}

/* ---- the list ---- */
export type Sort = 'newest' | 'nearest' | 'length';
export interface Kept { item: RouteItem; /** metres to the nearest of it, when that's asked for and known */ far?: number }
const lines = new Map<string, { of: string; line: Line }>();
/** Where it goes, read once however often the list is drawn. */
export function lineOf(i: RouteItem): Line { const of = i.sealed ? '' : i.data.line ?? ''; let had = lines.get(i.id); if (had?.of !== of) { if (lines.size > 500) lines.clear(); lines.set(i.id, had = { of, line: of ? decode(of) : [] }); } return had!.line; }
/** Those whose name, or a place on them, has what's typed; in the order that's asked for. What that can't be said of comes last, the newest first: the last that was kept, not the last that was touched. */
export function inOrder(all: RouteItem[], q: string, by: Sort, from?: Point | null): Kept[] {
  const has = q.trim() ? finder(q) : () => true, out = all.filter((i) => has([i.title, ...(i.data.through ?? []).map((t) => t.label ?? ''), ...(i.data.stops ?? []).map((s) => s.label ?? '')].join('\n'))).map((item): Kept => { const line = by === 'nearest' && from ? lineOf(item) : []; return line.length > 1 ? { item, far: farFrom(line, from!) } : { item }; });
  const newest = (a: Kept, b: Kept) => b.item.created.localeCompare(a.item.created), of = (k: Kept) => (by === 'nearest' ? k.far : by === 'length' ? k.item.data.distance : undefined) ?? Infinity;
  return out.sort((a, b) => { const x = of(a), y = of(b); return x === y ? newest(a, b) : x - y; });
}
/** One that's here already and goes just the same way: the newest, when there are several. */
export const sameAs = (all: RouteItem[], line: string): RouteItem | undefined => all.reduce<RouteItem | undefined>((had, i) => !i.sealed && i.data.line === line && !(had && had.updated >= i.updated) ? i : had, undefined);
