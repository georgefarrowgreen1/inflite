// What a planner's in the middle of: where it starts, what it goes through and what sort of roads; what's asked for them, and what came back, in words.
// Pure. The screen is ./plan.tsx, and the way back from each step is ./undo.ts.
import type { AnswerOf, BodyOf, Item } from '@inflite/contract'; import { same as alike } from '@inflite/client';
import type { At } from '@inflite/ui/map/map.tsx';
import { alongs, apart, decode, encode, flat, type Line } from '@inflite/fit/route/line.ts';
import { routeOf, wayOf, type By, type NewRoute, type RouteWay, type Stop } from '@inflite/fit/route/route.ts'; import { places as placesAlong } from '@inflite/fit/route/sample.ts';
import { distance } from '../../../parts/words.ts';

/** `label`: what it's called, when it's somewhere with a name. `near`: a name close by, when it was put on the map. `here`: where someone was standing, which is a name for nowhere. */
export interface Place { id: string; lat: number; lon: number; label?: string; near?: string; here?: true }
/** `places`: the start first. A loop has only that, and keeps any others for if they change their mind. `metres`: how long a loop, or null while what's written isn't one. `paved`: unpaved roads avoided. */
export interface Draft { sort: 'loop' | 'to'; places: Place[]; back: boolean; metres: number | null; by: By; paved: boolean; /** what they've called it, once they have */ title?: string; /** somewhere to stop, by how far along the way it had then */ stops?: Stop[] }
/** The service's own, but for one that's kept: nobody may know how much climbing it has. */
export type Way = Omit<AnswerOf<'routes.find'>['ways'][number], 'climb'> & { climb: number | null };
/** `of`: what it was asked for (`keyOf`). `ids`: which places those were. `pick`: the one of them that's chosen. */
export interface Found { of: string; ids: string[]; ways: Way[]; pick: number; again: number; credit?: string }
/** Why there isn't one. `place`: it's about that one; `far`: it's about how far. */
export interface Refused { of: string; say: string; place?: string; far?: true }
type Spot = { lat: number; lon: number }; type Named = Spot & { label?: string };

export const MOST = 25, NEAR = 8000; const six = (n: number) => Number(n.toFixed(6)), gap = (a: Spot, b: Spot) => apart([a.lat, a.lon], [b.lat, b.lon]);
export const begin = (x: Partial<Draft>): Draft => ({ sort: 'loop', places: [], back: true, metres: null, by: 'quiet', paved: true, ...x });
/** The service takes these for one place. */
export const sameSpot = (a: Spot, b: Spot) => gap(a, b) < 10;
/** The nearest place they know to it, when that's near enough to say. */
export const near = (p: Spot, known: readonly Named[]): string | undefined => known.filter((k) => k.label).map((k) => [gap(p, k), k.label!] as const).filter(([m]) => m < NEAR).sort((a, b) => a[0] - b[0])[0]?.[1];
export const labelOf = (p: Place) => p.label ?? (p.near ? `On the map near ${p.near}` : 'On the map');

/* ---- the places, each step giving a new draft ---- */
/** Whether there's room for another. */
export const may = (d: Draft) => d.places.length < MOST - (d.back ? 1 : 0);
const made = (d: Draft, p: Named & { near?: string; here?: true }): Place => ({ id: `p${1 + Math.max(0, ...d.places.map((x) => Number(x.id.slice(1)) || 0))}`, lat: six(p.lat), lon: six(p.lon), ...(p.label ? { label: p.label } : p.near ? { near: p.near } : {}), ...(p.here ? { here: true as const } : {}) });
const put = (d: Draft, i: number, p: Place): Draft => ({ ...d, places: d.places.toSpliced(i, 0, p) });
export const add = (d: Draft, p: Parameters<typeof made>[1]): Draft => may(d) ? put(d, d.places.length, made(d, p)) : d;
/** Where someone pressed, or chose: the next place, or for a loop where it starts. */
export const atPlace = (d: Draft, p: Parameters<typeof made>[1]): Draft => d.sort === 'to' ? add(d, p) : { ...d, places: [made(d, p), ...d.places.slice(1)] };
export const move = (d: Draft, from: number, to: number): Draft => { const p = d.places[from]; return !p || from === to || to < 0 || to >= d.places.length ? d : { ...d, places: d.places.toSpliced(from, 1).toSpliced(to, 0, p) }; };
export const out = (d: Draft, id: string): Draft => ({ ...d, places: d.places.filter((p) => p.id !== id) });
export const first = (d: Draft, id: string): Draft => move(d, d.places.findIndex((p) => p.id === id), 0);
/** Only a little, and it's still the place it was. */
export function moveTo(d: Draft, id: string, [lat, lon]: At, known: readonly Named[] = []): Draft {
  return { ...d, places: d.places.map((p) => { if (p.id !== id) return p; const to = { lat: six(lat), lon: six(lon) }, far = gap(p, to); if (far < 150) return { ...p, ...to }; const by = near(to, [...known, ...(p.here ? [] : [p])]) ?? (far < 3000 ? p.near : undefined); return { id, ...to, ...(by ? { near: by } : {}) }; }) };
}

/* ---- asking ---- */
/** What's sent, or null while there isn't enough to ask. */
export function bodyOf(d: Draft, again = 0): Required<BodyOf<'routes.find'>> | Omit<Required<BodyOf<'routes.find'>>, 'loop'> | null {
  const spot = ({ lat, lon }: Spot) => ({ lat, lon }), s = d.places[0], how = { by: d.by, rough: !d.paved && (d.by === 'road' || d.by === 'quiet'), again }; if (!s) return null;
  if (d.sort === 'loop') return d.metres ? { points: [spot(s)], loop: Math.round(d.metres), ...how } : null;
  const points = [...d.places, ...(d.back ? [s] : [])].map(spot); return d.places.length < 2 || points.length > MOST ? null : { points, ...how };
}
/** The same for anything that would be answered the same. */
export const keyOf = (d: Draft): string | null => { const b = bodyOf(d); return b && JSON.stringify(b); };
export const matches = (f: Found | null, d: Draft): boolean => !!f && f.of === keyOf(d);
/** Whether to look again by itself: a way through places, once there's been one. The first is asked for, and so is every loop, which can take a minute. */
export const nextOf = (d: Draft, f: Found | null, refused: string | null): boolean => { const k = keyOf(d); return d.sort === 'to' && !!f && !!k && k !== f.of && k !== refused; };
export const asked = (d: Draft) => d.sort === 'loop' ? 'Find a loop' : 'Find the way';
export const wrongAt = (d: Draft, e: { message: string; field?: string }): Omit<Refused, 'of'> => { const m = /^points\.(\d+)$/.exec(e.field ?? ''), i = m ? Number(m[1]) : -1, place = i >= 0 ? i === d.places.length && d.back ? d.places[0]?.id : d.places[i]?.id : undefined; return { say: e.message, ...(place ? { place } : {}), ...(e.field === 'loop' ? { far: true as const } : {}) }; };

/* ---- a line that's been taken hold of ---- */
export const lineOf = (w: Way): Line => decode(w.line);
/** The point of a line that's nearest to a place, and so where in it that place would go. */
export const indexBy = (line: Line, p: Spot): number => line.reduce((best, x, i) => { const m = apart(x, [p.lat, p.lon]); return m < best[1] ? [i, m] : best; }, [0, Infinity])[0]!;
/** With a new place where the line was let go of, in the order the way goes. `index`: the point of the chosen line it was held by. Null when there's no room. A loop that's pulled about is the places it goes through from then on. */
export function insert(d: Draft, f: Found, index: number, [lat, lon]: At, known: readonly Named[] = [], label?: string): Draft | null {
  const w = f.ways[f.pick]; if (!w || !d.places[0]) return null; const line = lineOf(w), all = alongs(line), along = all[index] ?? 0, by = near({ lat, lon }, known), it = { lat, lon, ...(label ? { label } : by ? { near: by } : {}) };
  if (d.sort === 'loop') {
    const total = all.at(-1)!, start = d.places[0], some = placesAlong(line, 6).filter((p) => p.at > 0 && p.at < total - 1 && Math.abs(p.at - along) > total / 14 && !sameSpot(p, start)), n = some.findIndex((p) => p.at > along);
    return some.toSpliced(n < 0 ? some.length : n, 0, { ...it, at: along }).reduce<Draft>((x, p) => { const label = near(p, known); return add(x, p === it ? it : { lat: p.lat, lon: p.lon, ...(label ? { near: label } : {}) }); }, { ...d, sort: 'to', back: true, places: [start] });
  }
  if (!may(d)) return null; const next = w.through.findIndex((m, k) => k > 0 && m > along), at = next < 0 ? -1 : f.ids.slice(next).map((id) => d.places.findIndex((p) => p.id === id)).find((i) => i > 0) ?? -1; return put(d, at > 0 ? at : d.back ? d.places.length : Math.max(1, d.places.length - 1), made(d, it));
}
/** Straight lines to what's new since a way was found, until there's another. */
export function dottedOf(d: Draft, f: Found | null): At[][] {
  if (d.sort === 'loop') return []; const a = (p: Spot): At => [p.lat, p.lon], now = [...d.places, ...(d.back && d.places.length > 1 ? [d.places[0]!] : [])], was = f ? (JSON.parse(f.of) as { points: Spot[] }).points : [], legs = new Set(was.slice(1).map((p, i) => `${a(was[i]!)} ${a(p)}`)), out: At[][] = [];
  // (what a loop's been turned into is mostly where it went already: only what isn't on it is new)
  const line = f && was.length < 2 && f.ways[f.pick] ? lineOf(f.ways[f.pick]!) : null, off = (p: Spot) => !line || nearest(line, p).off > 30; let last = false;
  for (let i = 1; i < now.length; i++) { const p = now[i - 1]!, q = now[i]!, fresh = !legs.has(`${a(p)} ${a(q)}`) && (!line || off(p) || off(q)); if (fresh) { if (last) out.at(-1)!.push(a(q)); else out.push([a(p), a(q)]); } last = fresh; } return out;
}
/** How far along the line comes closest to a spot, and how close that is. Where it goes by more than once, the time nearest to `about`. */
function nearest(line: Line, p: Spot, about = 0): { at: number; off: number } {
  const along = alongs(line), all = line.slice(1).map((b, i) => { const a = line[i]!, [x, y] = flat(a, b), [px, py] = flat(a, [p.lat, p.lon]), l = x * x + y * y, t = l ? Math.min(1, Math.max(0, (px * x + py * y) / l)) : 0; return { at: along[i]! + (along[i + 1]! - along[i]!) * t, off: Math.hypot(px - x * t, py - y * t) }; }), least = Math.min(...all.map((x) => x.off));
  return all.filter((x) => x.off <= least + 30).sort((a, b) => Math.abs(a.at - about) - Math.abs(b.at - about))[0] ?? { at: 0, off: Infinity };
}

/* ---- keeping one, and changing one that's kept ---- */
const nameOf = (p: Place | undefined) => p && !p.here ? p.label : undefined;
/** What it's called until they say otherwise. */
export function called(d: Draft, metres: number): string {
  const a = nameOf(d.places[0]), z = nameOf(d.places.at(-1)), far = distance(metres), back = d.back ? ' and back' : ''; if (d.sort === 'loop') return a ? `Loop from ${a}, ${far}` : `Loop, ${far}`;
  return z ? `${a ? `${a} to` : 'To'} ${z}${back}` : a ? d.back ? `Out from ${a} and back, ${far}` : `From ${a}, ${far}` : `Route, ${far}`;
}
/** Whether it's still the line of one that said nothing of the places it goes through. */
const asItCame = (w: Way, was: RouteWay | null | undefined): was is RouteWay => !!was && !was.through && encode(was.line) === w.line;
/** What came back, as anything that draws a kept one or says what it's like reads it (../route.ts, ./shown.tsx). That nobody has looked at its roads is said over the planner already. */
export const wayIn = (w: Way, was?: RouteWay | null): RouteWay => ({ title: was?.title ?? '', line: lineOf(w), heights: w.heights.length > 1 ? w.heights : null, distance: w.distance, climb: w.climb, busy: w.busy, ...(w.ground.length ? { ground: w.ground } : {}), ...(asItCame(w, was) && was.made !== 'planned' ? {} : { made: 'planned' as const }) });
/** Throws a `NotARoute`, in words, when it can't be ridden. */
export function newRoute(d: Draft, f: Found, title: string, was?: RouteWay): NewRoute {
  const w = f.ways[f.pick]!, all = d.sort === 'loop' ? d.places.slice(0, 1) : [...d.places, ...(d.back ? [d.places[0]!] : [])], line = lineOf(w), file = asItCame(w, was);
  return routeOf({ title, line, even: w.heights.length > 1 ? w.heights : null, distance: w.distance, climb: w.climb, ground: w.ground, busy: w.busy, ...(w.turns?.length ? { turns: w.turns } : {}), ...(d.stops?.length ? { stops: stopsOn(line, d.stops) } : {}),
    // (one nobody has changed is still from a file, and goes through nowhere they chose)
    ...(file ? { ...(was.made ? { made: was.made } : {}), ...(was.by ? { by: was.by } : {}) } : { by: d.by, made: 'planned' as const, through: all.map((p, i) => ({ lat: p.lat, lon: p.lon, ...(nameOf(p) ? { label: nameOf(p) } : {}), ...(w.through[i] === undefined ? {} : { at: w.through[i] }) })) }) });
}
/** Those that are still beside it, by how far along they are now. */
const stopsOn = (line: Line, stops: Stop[]): Stop[] => stops.flatMap((s) => { const n = nearest(line, s, s.at); return n.off > 500 ? [] : [{ ...s, at: Math.round(n.at) }]; });
const PARTS = ['line', 'distance', 'heights', 'climb', 'by', 'made', 'through', 'ground', 'busy', 'turns', 'stops'] as const;
/** Whether it goes another way now, or stops elsewhere, than when somebody began to change it. What it's called is a change of its own, and goes beside theirs. */
export const movedOn = (was: Route, now: Route): boolean => PARTS.some((k) => !alike((was.data as Partial<NewRoute['data']>)[k], (now.data as Partial<NewRoute['data']>)[k]));
/** What's written to a kept one. `was`: it as they began. `same`: it goes where it went, so only what it's called is. What the new way hasn't got is taken off, or it would have the old one's turns. */
export function patchOf(d: Draft, f: Found, title: string, was: RouteWay, same = false): { title?: string; data?: { [K in keyof NewRoute['data']]?: NewRoute['data'][K] | null } } {
  if (same) return { title }; const n = newRoute(d, f, title, was), none = Object.fromEntries((['heights', 'climb', 'by', 'through', 'ground', 'busy', 'turns', 'stops'] as const).map((k) => [k, null])); return { ...(title === was.title ? {} : { title: n.title }), data: { ...none, ...n.data } };
}
/** One that's kept, as a draft of itself, with what it is already found. `file`: it said nothing of the places it goes through, so there are some along it now. */
export function fromRoute(way: RouteWay): { draft: Draft; found: Found; file: boolean } {
  const had = way.through, file = !had, spots: (Named & { at?: number })[] = had ?? placesAlong(way.line, 8), loop = had?.length === 1, back = spots.length > 2 && gap(spots[0]!, spots.at(-1)!) < 150, mine = (back ? spots.slice(0, -1) : spots).slice(0, MOST);
  const draft = mine.reduce<Draft>((d, p) => ({ ...d, places: [...d.places, made(d, p)] }), begin({ sort: loop ? 'loop' : 'to', back: loop || back, by: way.by ?? 'quiet', metres: loop ? Math.min(300_000, Math.max(1000, way.distance)) : null, ...(way.stops ? { stops: way.stops } : {}) }));
  // (what it was called by itself goes on being that, or it would say how long it was)
  if (way.title !== called(draft, way.distance)) draft.title = way.title;
  const ways: Way[] = [{ distance: way.distance, climb: way.climb, line: encode(way.line), heights: way.heights ?? [], through: spots.map((p) => Math.round(p.at ?? nearest(way.line, p).at)), off: [], ground: way.ground ?? [], busy: way.busy ?? [], ...(way.turns ? { turns: way.turns } : {}) }]; return { draft, found: { of: keyOf(draft) ?? '', ids: draft.places.map((p) => p.id), ways, pick: 0, again: 0 }, file };
}
/** The same places from the other end: a round ride goes the other way round from the same start. Nothing's found for it yet. */
export function turned(d: Draft, w: Way): Draft {
  if (d.sort === 'loop') { const line = lineOf(w), all = alongs(line).at(-1)!, some = placesAlong(line, 6).filter((p) => p.at > 0 && p.at < all - 1 && !sameSpot(p, d.places[0]!)).reverse(); return some.reduce<Draft>((x, p) => add(x, { lat: p.lat, lon: p.lon }), { ...d, sort: 'to', back: true, places: d.places.slice(0, 1) }); }
  const [a, ...rest] = d.places; return { ...d, places: d.back ? a ? [a, ...rest.reverse()] : [] : [...d.places].reverse() };
}
/** What's left on this device by going away: one for each account. `for`: the ride it's for; `change`: the kept route it's a change to, and `held`: that as it was when they began. `at`: when, in ms. */
export interface Left { at: number; draft: Draft; found: Found | null; for?: string; change?: string; held?: Route }
type Route = Extract<Item, { type: 'document' }>;
const wayIs = (w: Partial<Way> | null) => !!w && typeof w.line === 'string' && typeof w.distance === 'number' && [w.heights, w.through, w.off, w.ground, w.busy].every(Array.isArray);
/** Null when there's nothing there worth going back to, or it can't be read. */
export function drawnFrom(x: unknown): Left | null {
  const l = x as Partial<Left> | null | undefined, d = l?.draft; if (!l || typeof l.at !== 'number' || !d || !Array.isArray(d.places) || !d.places.length || !d.places.every((p) => typeof p?.id === 'string' && Number.isFinite(p.lat) && Number.isFinite(p.lon))) return null;
  const f = l.found, good = !!f && typeof f.of === 'string' && Array.isArray(f.ids) && Array.isArray(f.ways) && f.ways.length > 0 && f.ways.every(wayIs) && !!f.ways[f.pick]; const held = l.held; return { at: l.at, draft: d, found: good ? f : null, ...(l.for ? { for: l.for } : {}), ...(l.change ? { change: l.change } : {}), ...(l.change && held?.id === l.change && held.data && wayOf(held) ? { held } : {}) };
}

/* ---- what came back, in words ---- */
/** Each place, for the list. How far along it is only while the way is the way through them. */
export function rowsOf(d: Draft, f: Found | null, no: Refused | null): { id: string; name: string; detail?: string; wrong?: string }[] {
  const key = keyOf(d), w = f && matches(f, d) ? f.ways[f.pick] : undefined;
  return (d.sort === 'loop' ? d.places.slice(0, 1) : d.places).map((p, i) => { const off = w?.off[i] ?? 0, along = w?.through[i], detail = [i ? along === undefined ? '' : `${distance(along)} in` : 'Where it starts', off > 150 ? `${distance(off)} from the nearest road`.replace(/^0\.(\d) km/, () => `${Math.round(off / 10) * 10} m`) : ''].filter(Boolean).join(', '); return { id: p.id, name: labelOf(p), ...(detail ? { detail } : {}), ...(no?.place === p.id && no.of === key ? { wrong: no.say } : {}) }; });
}
/** Who found it, for the foot of the map, which says whose map it is for itself. It's the answer's to say: on staging they're made up for practice. */
export const foundBy = (credit?: string) => (credit ?? '').replace(/^© OpenStreetMap contributors\.?\s*/, '').replace(/\.$/, '') || 'Routes by BRouter';
