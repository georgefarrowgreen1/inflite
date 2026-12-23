// A saved route: the one way to make one, and the one way to read one. The planner, Astra, trips, the recorder and what's brought from the
// older InFlite all come here. A point is [lat, lon], as everywhere in InFlite 2; 1.0's sums want `LonLat`, the other way round.
import { sure } from './check.ts';
import { climbOf, heightAt } from './climb.ts';
import { tidyBusy, tidyGround } from './ground.ts';
import { apart, decode, evenly, keepable, lengthOf, type Line } from './line.ts';

export type { Line, Point } from './line.ts';
export type By = 'road' | 'quiet' | 'gravel' | 'mtb';
/** From how many metres along, and what it's on from there. */
export type Ground = [from: number, on: 'paved' | 'gravel' | 'rough' | 'unknown'][];
/** Stretches on main roads, in metres along. */
export type Busy = [from: number, to: number][];
export type Way = 'left' | 'right' | 'slight-left' | 'slight-right' | 'sharp-left' | 'sharp-right' | 'back' | 'roundabout';
/** Metres along, and which way. A roundabout's exit is never given: the router's count of them can be short, and nothing says when. */
export type Turns = [at: number, way: Way][];
export interface Through { lat: number; lon: number; label?: string; /** metres along */ at?: number }
export interface Stop { lat: number; lon: number; kind: 'cafe' | 'pub' | 'shop' | 'water' | 'toilet' | 'bike' | 'station' | 'other'; label?: string; at: number }
export interface Extras { by?: By; through?: Through[]; ground?: Ground; busy?: Busy; turns?: Turns; stops?: Stop[]; made?: 'planned' | 'file' | 'ridden' | 'older' }
/** `heights` are metres above the sea, one for each point of the line; or `even`, evenly along it, as the planner answers with. When there are neither, say how much climbing if
 * it's known: a shared outing's is. A `distance` that's given is believed, as everything that's metres along was measured with it. */
export interface RouteParts extends Extras { title: string; line: Line; heights?: readonly (number | null)[] | null; even?: readonly number[] | null; distance?: number; climb?: number | null }
/** What's sent to InFlite to keep it (the contract's `NewItem`). No `climb`: nobody knows. */
export interface NewRoute { type: 'document'; title: string; data: Extras & { kind: 'route'; line: string; heights?: number[]; distance: number; climb?: number } }
/** A route to ride, draw or measure. `heights` are evenly along it; null when it has none. `climb` is null when nobody knows it. */
export interface RouteWay extends Extras { title: string; line: Line; heights: number[] | null; distance: number; climb: number | null }

/** The most of each that's kept, as the contract has it. */
const HEIGHTS = 500, TURNS = 1000, STOPS = 40, PLACES = 25, WORDS = 100;
/** Without what can't be seen, and no longer than it may be. */
export const words = (s: string | undefined, most: number) => s?.replace(/[\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, most).replace(/[\ud800-\udbff]$/, '').trim() || undefined;
/** As many as are kept, from its start to its end. */
const atMost = (even: readonly number[]) => even.length <= HEIGHTS ? [...even] : Array.from({ length: HEIGHTS }, (_, i) => heightAt(even, HEIGHTS - 1, i));
const whole = (m: number, distance: number) => Math.min(distance, Math.max(0, Math.round(m)));

/** Joins and thins what's too long to be kept until it fits. Throws a `NotARoute`, in words, when the line isn't one that can be ridden. */
export function routeOf(p: RouteParts): NewRoute {
  const s = sure(p.line, p.heights), distance = Math.round(p.distance && p.distance > 0 ? p.distance : s.distance), inside = (x: { at?: number }) => x.at === undefined || Number.isFinite(x.at), label = (l?: string) => { const said = words(l, WORDS); return said ? { label: said } : {}; };
  // (a height every 20 m is as close as the ground is known, and evened before it's thinned, or a hill on a straight road would go)
  const even = p.even && p.even.length > 1 && p.even.every(Number.isFinite) ? atMost(p.even) : s.heights && evenly(s.line, s.heights, Math.min(HEIGHTS, Math.max(2, Math.ceil(s.distance / 20) + 1))), climb = p.climb ?? s.climb ?? (even && climbOf(p.even ?? even));
  const through = p.through?.filter(inside).slice(0, PLACES).map((t) => ({ lat: t.lat, lon: t.lon, ...label(t.label), ...(t.at === undefined ? {} : { at: whole(t.at, distance) }) })), stops = p.stops?.filter(inside).sort((a, b) => a.at - b.at).slice(0, STOPS).map((t) => ({ lat: t.lat, lon: t.lon, kind: t.kind, ...label(t.label), at: whole(t.at, distance) }));
  const ground = p.ground && tidyGround(p.ground, distance), busy = p.busy && tidyBusy(p.busy, distance), turns = p.turns?.filter(([at]) => at >= 0 && at <= distance).sort((a, b) => a[0] - b[0]).slice(0, TURNS).map(([at, way]): Turns[number] => [Math.round(at), way]);
  return { type: 'document', title: words(p.title, 500) ?? 'Route', data: { kind: 'route', line: keepable(s.line), distance, ...(climb === null || climb === undefined ? {} : { climb: Math.max(0, Math.round(climb)) }), ...(even ? { heights: even.map((h) => Math.round(h * 10) / 10) } : {}),
    ...(p.by && { by: p.by }), ...(p.made && { made: p.made }), ...(through?.length && { through }), ...(ground?.length && { ground }), ...(busy?.length && { busy }), ...(turns?.length && { turns }), ...(stops?.length && { stops }) } };
}
/** Null when it isn't a route, it's sealed, or it has no line that can be read. Whatever else is missing is only missing: one kept by an app that was left open has less. */
export function wayOf(item: { type: string; title: string; sealed?: boolean; data: object }): RouteWay | null {
  const d = item.data as Partial<NewRoute['data']> & { sealed?: string }; if (item.type !== 'document' || d.kind !== 'route' || item.sealed || d.sealed || typeof d.line !== 'string') return null; const line = decode(d.line); if (line.length < 2) return null;
  const list = <T>(x: T[] | undefined) => Array.isArray(x) && x.length ? x : undefined, heights = list(d.heights)?.every(Number.isFinite) && d.heights!.length > 1 ? d.heights! : null, distance = d.distance && d.distance > 0 ? d.distance : Math.round(lengthOf(line)); if (!distance) return null; const extras: Extras = { by: d.by, made: d.made, through: list(d.through), ground: list(d.ground), busy: list(d.busy), turns: list(d.turns), stops: list(d.stops) };
  return { title: item.title, line, heights, distance, climb: d.climb ?? (heights && climbOf(heights)), ...Object.fromEntries(Object.entries(extras).filter(([, v]) => v !== undefined)) };
}
/** The same way, ridden from its end to its start. Its turns aren't the others backwards, so it has none. Some roads may be one-way, and whoever shows it says so. */
export function otherWay(way: RouteWay): RouteWay {
  const { turns: _, ...rest } = way, d = way.distance, h = way.heights, back = (at: number) => whole(d - at, Math.round(d)), swap = <T extends { at?: number }>(all: T[]) => all.map((x) => x.at === undefined ? x : { ...x, at: back(x.at) }).reverse();
  // (what goes up one way comes down the other: the same climbing, but for how much higher it ends than it began. With no heights, only a loop is sure of that)
  const higher = h ? h.at(-1)! - h[0]! : apart(way.line[0]!, way.line.at(-1)!) < 150 ? 0 : null, climb = way.climb === null || higher === null ? null : Math.max(0, Math.round(way.climb - higher));
  return { ...rest, line: way.line.toReversed(), heights: h && h.toReversed(), climb,
    ...(way.through && { through: swap(way.through) }), ...(way.stops && { stops: swap(way.stops) }), ...(way.busy && { busy: way.busy.map(([a, b]): Busy[number] => [back(b), back(a)]).reverse() }),
    ...(way.ground && { ground: way.ground.map(([, on], i): Ground[number] => [back(way.ground![i + 1]?.[0] ?? d), on]).reverse() }) };
}
