// How a route is drawn and said, wherever there's one: its shape, what it's on, its climbs, and what's typed for how far. Where one goes, and
// every sum about it, is @inflite/fit/route's; this only puts it in words, in what they read. Pure.
import type { ReadPiece, ReadPoint } from '@inflite/ui';
import type { MapPoint, MapLine } from '@inflite/ui/map/map.tsx';
import { NotARoute } from '@inflite/fit/route/check.ts'; import { climbs, heightAt, type Climb } from '@inflite/fit/route/climb.ts'; import { mainRoads, shares } from '@inflite/fit/route/ground.ts'; import { alongs, apart, at as spotAt, upTo, type Line, type Point } from '@inflite/fit/route/line.ts'; import type { RouteWay } from '@inflite/fit/route/route.ts';
import { stopSaid } from '@inflite/fit/route/notes.ts'; import type { Stop } from '@inflite/fit/route/route.ts'; import { cap, distance, height, listOf, longWay } from '../../parts/words.ts';

export type { Line } from '@inflite/fit/route/line.ts';
const rad = Math.PI / 180, LOOP = 150;
/** Whether it ends where it began, near enough. */
export const isLoop = (line: Line) => line.length > 1 && apart(line[0]!, line.at(-1)!) <= LOOP;

/* ---- its shape ---- */
export interface Drawn { d: string; w: number; h: number; from: [number, number]; to?: [number, number] }
/** The line in a box, north up and to scale. `to` is left out when it ends where it began. */
export function drawn(line: Line): Drawn | null {
  if (line.length < 2) return null; const W = 600, PAD = 24, k = Math.cos((line[0]![0] + line[line.length - 1]![0]) / 2 * rad), xs = line.map((p) => p[1] * k), ys = line.map((p) => -p[0]); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const x of xs) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); } for (const y of ys) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const w = x1 - x0 || 1e-9, h = y1 - y0 || 1e-9, H = Math.min(420, Math.max(220, (W - 2 * PAD) * h / w + 2 * PAD)), s = Math.min((W - 2 * PAD) / w, (H - 2 * PAD) / h), dx = (W - w * s) / 2, dy = (H - h * s) / 2;
  const pts = line.map((_, i): [number, number] => [+((xs[i]! - x0) * s + dx).toFixed(1), +((ys[i]! - y0) * s + dy).toFixed(1)]), a = pts[0]!, z = pts[pts.length - 1]!; let was = a;
  // (what's too near the last to be seen is left out: the last that was drawn, or one with a point every second would be left out whole)
  const kept = pts.filter((p, i) => { const on = !i || i === pts.length - 1 || Math.hypot(p[0] - was[0], p[1] - was[1]) > .4; if (on) was = p; return on; });
  return { d: kept.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(''), w: W, h: Math.round(H), from: a, ...(isLoop(line) ? {} : { to: z }) };
}
/** Its shape for a row, which is as large as a tile: as many corners as can be seen there. */
export function markOf(line: Line): Drawn | null { const each = Math.ceil(line.length / 120); return drawn(each > 1 ? line.filter((_, i) => i % each === 0 || i === line.length - 1) : line); }
/** Which way it goes, for someone who can't see it: "A loop of 48 km with 610 m of climbing, mostly to the south" */
export function lineSaid(line: Line, metres: number, climb: number | null): string {
  const a = line[0], z = line[line.length - 1]; if (!a || !z) return ''; const loop = isLoop(line), far = loop ? line.reduce((m, p) => apart(a, p) > apart(a, m) ? p : m, a) : z, turn = (Math.atan2((far[1] - a[1]) * Math.cos(a[0] * rad), far[0] - a[0]) / rad + 360) % 360, way = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(turn / 45) % 8]!;
  return `${loop ? 'A loop' : 'A ride'} of ${distance(metres)}${climb === null ? '' : ` with ${height(climb)} of climbing`}, ${loop ? `out to the ${way}` : `to the ${way}`}`;
}
/** The longest route there can be, in whichever they read. */
export const longest = () => Math.floor(300_000 / longWay().metres);
/** What's typed for how far, as metres: in what they read, unless it says which. Null when it isn't a distance a route can be. */
export const metresFrom = (s: string): number | null => { const m = /^\s*(\d{1,3})(?:\.(\d))?\s*(?:(km|kilomet(?:re|er)s?)|(mi|miles?))?\s*$/i.exec(s), n = m ? Math.round(Number(`${m[1]}.${m[2] ?? 0}`) * (m[3] ? 1000 : m[4] ? 1609.344 : longWay().metres)) : NaN; return n >= 1000 && n <= 300_000 ? n : null; };

/* ---- on a map ---- */
/** How far along each point of its line is, by the route's own count, which everything that's kept of it goes by. */
export function metresAlong(way: Pick<RouteWay, 'line' | 'distance'>): number[] { const along = alongs(way.line), k = way.distance / (along.at(-1) || 1); return along.map((m) => m * k); }
/** What it's on and where it's busy, as pieces of its line. Nothing's drawn of ground nobody knows, when that's all of it. */
export function piecesOf(way: RouteWay, along: number[]): MapLine['pieces'] {
  const at = (m: number) => upTo(along, m), end = along.length - 1, ground = known(way) ? way.ground!.map(([from, on], i, all) => ({ from: at(from), to: i + 1 < all.length ? at(all[i + 1]![0]) : end, tone: on })) : [];
  return [...ground, ...(way.busy ?? []).map(([a, b]) => ({ from: at(a), to: Math.min(end, at(b) + 1), tone: 'busy' as const }))].filter((p) => p.to > p.from);
}
/** Where it starts and ends, and the places between, numbered in the order they're reached. */
export function pointsOf(way: RouteWay): MapPoint[] {
  const { line, through = [] } = way, a = line[0]!, z = line.at(-1)!, loop = isLoop(line), named = (p: Point) => through.find((t) => apart([t.lat, t.lon], p) <= LOOP)?.label, between = through.filter((t) => apart([t.lat, t.lon], a) > LOOP && apart([t.lat, t.lon], z) > LOOP), from = named(a), to = named(z);
  return [{ id: 'start', at: a, kind: 'start', label: `${loop ? 'Start and finish' : 'Start'}${from ? `: ${from}` : ''}` }, ...between.map((t, i): MapPoint => ({ id: `place ${i}`, at: [t.lat, t.lon], kind: 'number', n: i + 1, label: `${i + 1}. ${t.label ?? 'A place on the way'}` })), ...(loop ? [] : [{ id: 'end', at: z, kind: 'end' as const, label: `Finish${to ? `: ${to}` : ''}` }])];
}
/** Where on its line so many metres along is. */
export const spotOn = (way: Pick<RouteWay, 'line' | 'distance'>, metres: number, along: number[]): Point => spotAt(way.line, metres, along);
/** How far a place is from the nearest of it. */
export const farFrom = (line: Line, to: Point): number => line.reduce((n, p) => Math.min(n, apart(p, to)), Infinity);

/* ---- up and down ---- */
const known = (way: Pick<RouteWay, 'ground'>) => !!way.ground?.some(([, on]) => on !== 'unknown'), UNDER = { paved: 'Tarmac', gravel: 'Gravel', rough: 'A rough track', unknown: 'Surface not known' };
/** How far in, to a tenth: for reading along it, where the next is only a little further. */
const near = (metres: number) => { const { metres: per, one, many } = longWay(), s = (metres / per).toFixed(1).replace(/\.0$/, ''); return `${s} ${one === 'km' || s === '1' ? one : many}`; };
/** "2.1 km at 6%" */
export const climbName = (c: Climb) => `${distance(c.to - c.from)} at ${Math.round(c.grade)}%`;
/** "4 km in, steepest 11%" */
export const climbSaid = (c: Climb) => `${c.from < 100 ? 'From the start' : `${near(c.from)} in`}, steepest ${Math.round(c.steepest)}%, ${height(c.up)} up`;
export interface Land { points: ReadPoint[]; pieces?: ReadPiece[]; marks: { at: number; label: string }[]; climbs: Climb[]; summary: string; /** which reading is nearest to so far along, and how far along one is */ indexAt(metres: number): number; metresAt(i: number): number }
/** The lie of the land along it, for a ReadChart that says each height, what it's on there and where each climb begins. Null when nobody knows how high it is. */
export function landOf(way: RouteWay): Land | null {
  const { heights, distance: all } = way; if (!heights || heights.length < 2 || !(all > 0)) return null; const n = Math.min(200, Math.max(24, heights.length)), metresAt = (i: number) => i / (n - 1) * all, indexAt = (m: number) => Math.min(n - 1, Math.max(0, Math.round(m / all * (n - 1)))), up = climbs(heights, all), half = Math.round((n - 1) / 2);
  const points = Array.from({ length: n }, (_, i): ReadPoint => { const m = metresAt(i), h = heightAt(heights, all, m); return { at: near(m), value: h, said: `${height(h)} high`, ...(i === 0 ? { tick: 'Start' } : i === half || i === n - 1 ? { tick: distance(m) } : {}) }; });
  const pieces = known(way) ? way.ground!.map(([from, as], i, g) => ({ from: indexAt(from), to: i + 1 < g.length ? indexAt(g[i + 1]![0]) : n - 1, as, label: UNDER[as] })).filter((p) => p.to > p.from) : undefined, low = Math.min(...heights), high = Math.max(...heights);
  return { points, pieces, climbs: up, indexAt, metresAt, marks: up.map((c, i) => ({ at: indexAt(c.from), label: `Climb ${i + 1}, ${climbName(c)}` })), summary: `Between ${height(low)} and ${height(high)} above the sea${up.length ? `, with ${up.length === 1 ? 'one climb' : `${up.length} climbs`}` : ''}` };
}

/* ---- in words ---- */
const ON = { paved: 'tarmac', gravel: 'gravel', rough: 'rough track', unknown: 'not known' };
/** "82% tarmac, 11% gravel, 7% not known." Nothing, when nobody knows. */
export function groundSaid(way: RouteWay): string { if (!known(way)) return ''; const all = Object.entries(shares(way.ground!, way.distance)).filter(([, n]) => n > 0) as [keyof typeof ON, number][]; return all.length === 1 ? `All on ${all[0]![0] === 'rough' ? 'a rough track' : ON[all[0]![0]]}.` : `${all.sort((a, b) => Number(a[0] === 'unknown') - Number(b[0] === 'unknown') || b[1] - a[1]).map(([on, n]) => `${n}% ${ON[on]}`).join(', ')}.`; }
/** "3.2 km on main roads, the longest 1.1 km." That there are none is only said of one planned here: nobody has looked at another's. */
export function roadsSaid(way: RouteWay): string { if (!way.busy?.length) return way.made === 'planned' && way.ground ? 'None of it is on main roads.' : ''; const { all, longest } = mainRoads(way.busy); return `${distance(all)} on main roads${way.busy.length > 1 ? `, the longest ${distance(longest)}` : ''}.`; }
/** What sort of route it was planned as. */
export const sortSaid = (by: RouteWay['by']): string => by === 'quiet' ? 'mostly quiet lanes' : by === 'gravel' ? 'gravel' : by === 'mtb' ? 'rough tracks' : '';
/** Where it came from, for one that InFlite didn't plan. */
export const madeSaid = (made: RouteWay['made']): string => made === 'file' ? 'From a file. Its roads haven’t been checked, so look before you go.' : made === 'ridden' ? 'From a ride you’ve done.' : '';
/** A row of them: "48 km, 610 m climbing, mostly quiet lanes" */
export const routeSaid = (d: { distance?: number; climb?: number | null; by?: RouteWay['by'] }): string => cap([d.distance === undefined ? '' : distance(d.distance), typeof d.climb === 'number' ? `${height(d.climb)} climbing` : '', sortSaid(d.by)].filter(Boolean).join(', '));
/** Why a file or a line isn't a route, in what they read. */
export function wrongSaid(e: unknown): string {
  const miles = longWay().one !== 'km'; if (!(e instanceof NotARoute)) return 'InFlite can’t read that file. Try GPX, FIT or TCX.'; const m = e.metres ?? 0;
  switch (e.is) { case 'gap': return `There’s a gap of ${distance(m)} in the middle of this.`; case 'short': return `This is too short to be a route. The least is ${miles ? '110 yards' : '100 m'}.`; case 'long': return `This is ${distance(m)} long. ${distance(500_000)} is the most for a route.`; default: return e.message; }
}
/** Its places by name, when they have them: "Through Fenwick, Harlow Green and Long Wood" */
export const throughSaid = (way: RouteWay): string => { const all = [...new Set((way.through ?? []).flatMap((t) => t.label ? [t.label] : []))]; return all.length ? `Through ${all.length > 5 ? `${all.slice(0, 5).join(', ')} and more` : listOf(all)}` : ''; };
/** "Café, 31 km in, 80 m from the route" */
export const whereSaid = (s: Stop & { off?: number }) => [...(s.label ? [stopSaid({ kind: s.kind })] : []), `${distance(s.at)} in`, ...(s.off === undefined ? [] : [s.off < 15 ? 'on the route' : `${height(Math.round(s.off / 10) * 10)} from the route`])].join(', ');
