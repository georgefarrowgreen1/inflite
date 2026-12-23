// What's made of following a route: the line of words that's read at arm's length, three figures, and what there is to hear. Where someone is on
// it is @inflite/fit/route/follow.ts's to say; this puts it in words, in what they read. Pure: ./followed.ts joins it to the recorder.
import type { AnswerOf } from '@inflite/contract';
import { minutesOf, type Pace } from '@inflite/fit/route/climb.ts';
import { begin, step, type Fix, type State } from '@inflite/fit/route/follow.ts';
import { at, decode, flat, upTo, wrap, type Line, type Point } from '@inflite/fit/route/line.ts';
import type { By, RouteWay, Way } from '@inflite/fit/route/route.ts';
import type { RideReading } from '@inflite/ui';
import { distance, height, units } from '../../../parts/words.ts';

/* ---- in words ---- */
/** How far, for a glance: every ten metres when it's near and every fifty further off, or it would never stand still. */
export function away(metres: number): string {
  const mi = units.value.distance === 'mi', n = mi ? metres / .9144 : metres, near = Math.max(10, n < 250 ? Math.round(n / 10) * 10 : Math.round(n / 50) * 50); return near >= (mi ? 440 : 1000) ? distance(metres) : `${near} ${mi ? 'yards' : 'm'}`;
}
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** Which way something is: by the way they're facing, or by the compass until they've moved enough for that to be known. */
export function sideOf(bearing: number, facing: number | null): string { if (facing === null) return COMPASS[Math.round(bearing / 45) % 8]!; const by = wrap(bearing - facing), far = Math.abs(by); return far <= 30 ? 'straight ahead' : far >= 150 ? 'behind you' : by < 0 ? 'to your left' : 'to your right'; }
/** (a roundabout's exit is never said: the router can be wrong about it, and nothing says when) */
const TURN: { [way in Way]: string } = { left: 'Left', right: 'Right', 'slight-left': 'Bear left', 'slight-right': 'Bear right', 'sharp-left': 'Sharp left', 'sharp-right': 'Sharp right', back: 'Turn round', roundabout: 'Roundabout' };
/** Metres: a turn that's this near is told of on a climb as well, one that's nearer is here, and an end that's further isn't worth saying. */
const SOON = 300, HERE = 15, END = 1000;

/** What's said of where they are. `over` and `under` are smaller; `turn` is drawn beside it. */
export interface Said { over?: string; main: string; under?: string; turn?: Way; off?: true }
/** A way back that was found, how far it still is to the route, and where they are on it. */
export interface Back { metres: number; state: State }
export function saidOf(s: State, back?: Back | null): Said {
  if (s.on === 'done') return { main: 'That’s the whole route.', under: 'Your recording goes on until you finish it.' };
  if (s.on === 'before') return s.back ? { main: `The route starts ${away(s.back.metres)} ${COMPASS[Math.round(s.back.bearing / 45) % 8]}.`, under: 'You can join it anywhere.' } : { main: 'Finding you', under: 'This is the whole route, until InFlite knows where you are.' };
  if (s.on === 'off') { const joins = `The dotted line joins the route in ${away(back?.metres ?? 0)}.`, next = back?.state.on === 'on' ? back.state.next : undefined; if (back) return { over: 'On your way back.', ...(next ? turning(next) : { main: 'Follow the dotted line.' }), under: joins, off: true }; return { over: 'You’re off the route.', main: s.back ? `It’s ${away(s.back.metres)} ${sideOf(s.back.bearing, s.mind.facing)}.` : 'It’s on the map.', off: true }; }
  if (s.against) return { over: 'You’re on the route.', main: 'You’re going the other way.' };
  const { next, climb, stop } = s, onIt = climb?.in === 0, near = (x: { in: number }) => !onIt || x.in <= SOON, all: [number, Said][] = [];
  if (next && near(next)) all.push([next.in, turning(next)]); if (stop && near(stop)) all.push([stop.in, { main: stop.in <= HERE ? `${stop.label} here` : `${stop.label} in ${away(stop.in)}` }]);
  if (climb) { const what = `${distance(climb.left)} at ${Math.max(1, Math.round(climb.grade))}%`; all.push([onIt ? SOON + 1 : climb.in, { main: onIt ? `Climb: ${what}` : `Climb in ${away(climb.in)}: ${what}` }]); }
  if (all.length) return all.reduce((a, b) => b[0] < a[0] ? b : a)[1];
  // (many a route has no turns that anyone knows of: that isn't the same as having none left)
  return s.mind.course.turns.length || s.left <= END ? { main: `The end in ${away(s.left)}` } : { main: 'Follow the line on the map.' };
}
const turning = (t: { turn: Way; in: number }): Said => ({ main: t.in <= HERE ? `${TURN[t.turn]} here` : `${TURN[t.turn]} in ${away(t.in)}`, turn: t.turn });

/** The three figures, for whoever has room for them. `by`: when it'll be done, as a clock says it, or null while nobody can say. */
export function figuresOf(s: State, by: string | null): RideReading[] {
  const parts = (x: string) => { const i = x.lastIndexOf(' '); return [x.slice(0, i), x.slice(i + 1)] as const; }, [go, far] = parts(distance(s.left)), [up, high] = parts(height(s.up ?? 0));
  return [{ value: go, unit: `${far} to go`, said: `${go} ${far} to go` }, s.up === null ? { value: '–', unit: `${high} to climb`, said: 'How much climbing is left isn’t known' } : { value: up, unit: `${high} to climb`, said: `${up} ${high} left to climb` }, by === null ? { value: '–', unit: 'finish, about', said: 'When you’ll finish isn’t known yet' } : { value: by, unit: 'finish, about', said: `You’ll finish at about ${by}` }];
}

/** Something that happened, for hearing: joined it, left it, back on it, and at its end. */
export type News = 'met' | 'off' | 'on' | 'done';
export function newsSaid(n: News, s: State): string { if (n !== 'off') return { met: 'You’re on the route.', on: 'You’re back on the route.', done: 'That’s the whole route.' }[n]; const { over, main } = saidOf(s); return over ? `${over} ${main}` : 'You’re off the route.'; }

/* ---- how long it'll be ---- */
/** What they've ridden of it, and in how long, standing still left out. */
export interface SoFar { ms: number; metres: number; up: number }
/** How much longer than by bike the same way takes, until there's enough of today to go by. */
const SLOWER: Record<string, number> = { ride: 1, run: 2.1, walk: 4.2 };
/** In minutes, getting to it first if they aren't on it: by their usual speed, and more and more by today's as there's more of it. The five minutes that are for junctions go with the way that's left. */
export function minutesLeft(s: State, { distance: all, by }: Pick<RouteWay, 'distance' | 'by'>, so: SoFar, sport: string, pace?: Pace | null): number {
  if (s.on === 'done') return 0; const usual = (metres: number, up: number) => Math.max(0, minutesOf(metres, up, by, sport === 'ride' ? pace : null) - 5) * (SLOWER[sport] ?? 1), wanted = usual(so.metres, so.up), today = Math.min(3, Math.max(.4, so.ms / 60e3 / (wanted || 1))), sure = wanted < 5 ? 0 : Math.min(1, wanted / 30);
  return Math.round(usual(s.left + (s.back?.metres ?? 0), s.up ?? 0) * (1 + (today - 1) * sure) + 5 * s.left / all);
}

/* ---- on the map ---- */
/** The way behind them and the way ahead, meeting at `along`. */
export function parted({ mind: { course: { line, along: list, all } } }: State, along: number): { behind: Line; ahead: Line } { if (along <= 0) return { behind: [], ahead: line }; if (along >= all) return { behind: line, ahead: [] }; const i = upTo(list, along), here = at(line, along, list); return { behind: [...line.slice(0, i + 1), here], ahead: [here, ...line.slice(i + 1)] }; }
/** From here to a kilometre past where they left it, so that nobody's sent back the way they came. */
export const pathBack = ({ along, mind: { course: c } }: State, here: Point): [Point, Point] => [here, at(c.line, Math.min(c.all, along + 1000), c.along)];
/** The planner's answer, as something that can be followed. */
export function wayFrom(w: AnswerOf<'routes.find'>['ways'][number], by: By): RouteWay | null { const line = decode(w.line); return line.length < 2 || !(w.distance > 0) ? null : { title: 'The way back', line, heights: w.heights.length > 1 ? w.heights : null, distance: w.distance, climb: w.climb, by, turns: w.turns }; }
/** How far along it first comes to the route, which is before its end: it goes on past where they left. */
export function joinsAt(back: RouteWay, route: Line): number {
  const off = (p: Point) => { let least = Infinity; for (let i = 1; i < route.length; i++) { const [x, y] = flat(p, route[i - 1]!), [u, v] = flat(p, route[i]!), dx = u - x, dy = v - y, t = Math.min(1, Math.max(0, -(x * dx + y * dy) / (dx * dx + dy * dy || 1))); least = Math.min(least, Math.hypot(x + t * dx, y + t * dy)); } return least; }, list = begin(back).mind.course.along, n = Math.min(400, Math.ceil(back.distance / 20));
  for (let i = 0; i <= n; i++) { const m = back.distance * i / n; if (off(at(back.line, m, list)) <= 25) return m; } return back.distance;
}

/* ---- a list of places, as it grows ---- */
/** ms: news older than this is what was missed, and nobody's told it. And the most places that are gone through at once: a day of them, after a reload, mustn't hold up a screen. */
const LATE = 20e3, MOST = 4000, /** away from it each of them looks at the whole line, so after the first so many there are fewer of those, and all of the last so many */ FEWER = 20, SOME = 60, /** ms: further apart, and what's between them wasn't ridden here */ APART = 15e3;
export interface Follower { readonly state: State; readonly so: SoFar; take(all: readonly Fix[], now: number): News | null }
export function follower(way: RouteWay): Follower {
  let s = begin(way), so: SoFar = { ms: 0, metres: 0, up: 0 }, n = 0, last = 0, prev: Fix | null = null;
  const one = (f: Fix, gap: number) => {
    const was = s, from = prev; s = step(s, f); prev = f; if (!from || was.on !== 'on' || s.on !== 'on' && s.on !== 'done' || s.against || f.at - from.at > gap) return; const by = s.along - was.along; if (by > 0 && by < 500) { so = { ...so, metres: so.metres + by, up: so.up + Math.max(0, (was.up ?? 0) - (s.up ?? 0)) }; }
    if (f.speed === undefined ? by > 0 : f.speed > .5) so = { ...so, ms: so.ms + f.at - from.at };
  };
  return { get state() { return s; }, get so() { return so; },
    /** Goes on from where it was, however many more there are. Begun again, or another list, is gone through from its start. Gives what's just happened, and nothing for what's read back. */
    take(all, now) {
      if (n && all[n - 1]?.at !== last) { s = begin(way); so = { ms: 0, metres: 0, up: 0 }; n = 0; prev = null; } const every = Math.max(1, Math.ceil((all.length - n) / MOST)); let news: News | null = null; const old = !n && all.length > 1; let off = 0;
      for (const z = all.length - 1; n <= z; n++) { if ((z - n) % (off > SOME && z - n > SOME * every ? every * FEWER : every)) continue; const f = all[n]!, was = s.on; one(f, APART * every); off = s.on === 'on' ? 0 : off + 1; if (s.on === was || old || now - f.at > LATE) continue; news = s.on === 'on' ? was === 'before' ? 'met' : 'on' : s.on === 'before' ? null : s.on; }
      last = all.at(-1)?.at ?? 0; return news;
    } };
}
