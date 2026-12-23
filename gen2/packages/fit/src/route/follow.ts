// Following a route: from where someone is, a fix at a time, how far along they are, what's next, and whether they've left it. Pure, and the
// same for the page and for the recorder. The iPhone app says "off the route" by itself while it's locked, by the same rule: ios/Fixtures/follow.json holds both to it.
import { heightAt, climbs, type Climb } from './climb.ts';
import { alongs, apart, bearing, flat, upTo, wrap, type Line, type Point } from './line.ts';
import { stopSaid } from './notes.ts';
import type { RouteWay, Stop, Way } from './route.ts';

/** Where someone was: `at` in ms, `near` how close that is in metres, `speed` in metres a second. */
export interface Fix { at: number; lat: number; lon: number; near: number; speed?: number }
/** What to show. All in metres, and measured as the route is, so that `left` begins as the length it's said to be. */
export interface State {
  /** `before`: not on it yet. `off`: left it, and `along` is where. `done`: at its end. */ on: 'before' | 'on' | 'off' | 'done'; along: number; left: number;
  /** climbing left, or null when its heights aren't known */ up: number | null;
  next?: { turn: Way; in: number }; /** the climb they're on, `in` being 0, or the next. `up` and `left`: to its top. `grade`: per cent, for what's left of it */ climb?: { in: number; left: number; up: number; grade: number };
  stop?: { label: string; kind: Stop['kind']; in: number };
  /** The way to it, in degrees from north, and how far. Before, to its start; off it, to the nearest of it. */ back?: { bearing: number; metres: number };
  /** They're on it and going the other way. */ against?: true;
  /** Its own memory: hand it back as it came. */ mind: Mind;
}
interface Course { line: Line; along: number[]; all: number; loop: boolean; heights: number[] | null; /** climbing from each height on */ rest: number[] | null; climbs: Climb[]; turns: [at: number, way: Way][]; stops: Stop[] }
interface Mind { course: Course; /** the last fix that was believed */ last: Fix | null; /** where the last one found on the line was */ found: Fix | null; /** fixes in a row that weren't, and when the first was */ missed: number; since: number;
  /** where they turned to face the way they're going, and that way */ from: Point | null; facing: number | null; /** as near as it takes to be following it, once */ met: boolean; /** how much further along it they've got by riding, so that waiting about comes to nothing */ ridden: number; /** whether they're going back along it, and the furthest they'd got before, or have gone back since */ wrong: boolean; mark: number }

/** Metres. A fix worse than `ROUGH` says nothing, nor does one below zero, which is an iPhone's way of saying it has none; `REACH` is near enough to begin, `CLOSE` to be back on it. */
const ROUGH = 50, REACH = 100, OFF = 40, CLOSE = 25, BEHIND = 50, AHEAD = 500, /** back along it by so much is the other way, and on again by so much isn't */ TURNED = 100, AGAIN = 30, /** km/h, more than anyone rides */ FASTEST = 100, FIXES = 3, SECONDS = 10;

export function begin(way: RouteWay): State {
  const measured = alongs(way.line), k = measured.at(-1)! ? way.distance / measured.at(-1)! : 1, along = measured.map((m) => m * k), all = way.distance, h = way.heights;
  // (what's climbed is counted from each height to the end by the rule the whole was, then made to come to what the route says)
  let rest: number[] | null = null; if (h && h.length > 1) { rest = h.map(() => 0); let from = h[0]!, sum = 0; const got = h.map((x) => { if (Math.abs(x - from) >= 3) { if (x > from) sum += x - from; from = x; } return sum; }), scale = sum && way.climb !== null ? way.climb / sum : 1; rest = got.map((g) => (sum - g) * scale); }
  const course: Course = { line: way.line, along, all, loop: apart(way.line[0]!, way.line.at(-1)!) < 150, heights: h, rest, climbs: h ? climbs(h, all) : [], turns: [...way.turns ?? []].sort((a, b) => a[0] - b[0]), stops: [...way.stops ?? []].sort((a, b) => a.at - b.at) };
  return said(course, 'before', 0, { course, last: null, found: null, missed: 0, since: 0, from: null, facing: null, met: false, ridden: 0, wrong: false, mark: 0 });
}

interface Found { along: number; off: number; /** going the other way there, or much the same way */ against: boolean; same: boolean; to: Point }
/** The best place on the line between two distances: near it, near where they'd be by now, and the way they're facing. */
function find(c: Course, p: Point, from: number, to: number, facing: number | null, cost: (along: number) => number): Found | null {
  let best: Found | null = null, least = Infinity;
  for (let i = upTo(c.along, from) + 1; i < c.line.length && c.along[i - 1]! <= to; i++) {
    const a = c.along[i - 1]!, long = c.along[i]! - a; if (!long) continue; const [x, y] = flat(p, c.line[i - 1]!), [u, v] = flat(p, c.line[i]!), dx = u - x, dy = v - y, l = dx * dx + dy * dy || 1;
    const t = Math.min((to - a) / long, 1, Math.max((from - a) / long, 0, -(x * dx + y * dy) / l)), east = x + t * dx, north = y + t * dy, off = Math.hypot(east, north), here = a + long * t, round = facing === null ? 90 : Math.abs(wrap(Math.atan2(dx, dy) * 180 / Math.PI - facing)), against = round > 120, all = off + cost(here) + (against ? 60 : 0);
    if (all < least) { least = all; const line = c.line[i - 1]!, end = c.line[i]!; best = { along: here, off, against, same: round < 60, to: [line[0] + (end[0] - line[0]) * t, line[1] + wrap(end[1] - line[1]) * t] }; }
  }
  return best;
}

export function step(was: State, fix: Fix): State {
  const m = was.mind, c = m.course, p: Point = [fix.lat, fix.lon]; if (was.on === 'done' || !(fix.near >= 0 && fix.near <= ROUGH) || !Number.isFinite(fix.lat + fix.lon + fix.at) || m.last && fix.at <= m.last.at) return was;
  // (somewhere they can't have got to by now. What's left to doubt in each fix is given to them)
  const moved = m.last ? apart([m.last.lat, m.last.lon], p) : 0; if (m.last && (moved - fix.near - m.last.near) / ((fix.at - m.last.at) / 1000) * 3.6 > FASTEST) return was;
  const mind: Mind = { ...m, last: fix }; if (!mind.from) mind.from = p; else if (apart(mind.from, p) >= Math.max(20, fix.near)) { mind.facing = bearing(mind.from, p); mind.from = p; }
  const seen = OFF + fix.near / 2, gone = m.found ? apart([m.found.lat, m.found.lon], p) : 0, on = (f: Found): State => {
    const by = f.along - was.along, far = Math.abs(by) > AHEAD + gone || was.on !== 'on', best = m.wrong ? Math.min(m.mark, f.along) : Math.max(m.mark, f.along), turned = !far && Math.abs(f.along - best) >= (m.wrong ? AGAIN : TURNED), wrong = far ? false : m.wrong !== turned;
    const there: Mind = { ...mind, found: fix, missed: 0, met: mind.met || f.off <= OFF, ridden: m.ridden + (far || m.wrong ? 0 : Math.max(0, f.along - m.mark)), wrong, mark: far || turned ? f.along : best };
    // (the end is only the end for someone who's ridden there: a loop's is where it begins, and some set off from the wrong end)
    if (f.along >= c.all * .95 && apart(p, c.line.at(-1)!) <= 50 && !wrong && there.ridden >= Math.min(c.loop ? AHEAD : REACH, c.all / 2)) return said(c, 'done', c.all, there); return { ...said(c, 'on', f.along, there), ...(wrong && { against: true as const }) };
  };
  /** Anywhere on it: sooner a little further on than a long way, sooner on than back, and never from a loop's start to its end. */
  const anywhere = () => find(c, p, 0, c.loop && m.ridden < AHEAD && was.along < AHEAD ? Math.max(c.all / 2, c.all - AHEAD) : c.all, mind.facing, (a) => Math.abs(a - was.along) / c.all * 10 + (a < was.along - BEHIND ? 15 : 0));

  if (was.on === 'before') { const f = anywhere(); return f && f.off <= REACH ? on(f) : { ...said(c, 'before', 0, mind), back: to(p, c.line[0]!) }; }
  // (as far on as they've gone since, or a tunnel would lose them)
  let f = find(c, p, Math.max(0, was.along - BEHIND), Math.min(c.all, was.along + AHEAD + gone), null, (a) => Math.abs(a - was.along - gone) / 10);
  if (was.on === 'on' && f && f.off <= (m.met ? seen : REACH)) {
    // (there and back on one road, and they're on the other half of it: the only sign is that they're riding it the wrong way, and the other the right one)
    const now = on(f); if (!now.against) return now; const other = anywhere(); return other && other.same && other.off <= CLOSE && Math.abs(other.along - f.along) > TURNED ? on(other) : now;
  }
  if (was.on === 'on' && !m.met) { const again = anywhere(); return again && again.off <= REACH ? on(again) : { ...said(c, 'before', 0, mind), back: to(p, c.line[0]!) }; }
  mind.missed = m.missed + 1; mind.since = m.missed ? m.since : fix.at; const back = was.on === 'off'; if (mind.missed < FIXES && !back) return { ...was, mind };
  if (!f || f.off > (back ? CLOSE : seen)) f = anywhere(); if (f && f.off <= (back ? CLOSE : seen)) return on(f);
  if (!back && fix.at - mind.since < SECONDS * 1000) return { ...was, mind }; return { ...said(c, 'off', was.along, mind), ...(f ? { back: to(p, f.to) } : {}) };
}
const to = (p: Point, q: Point) => ({ bearing: Math.round(bearing(p, q)) % 360, metres: Math.round(apart(p, q)) });

function said(c: Course, on: State['on'], along: number, mind: Mind): State {
  const left = c.all - along, turn = c.turns.find(([a]) => a > along), stop = c.stops.find((s) => s.at > along), climb = c.climbs.find((k) => k.to > along + 1), out: State = { on, along: Math.round(along), left: Math.round(left), up: c.rest && Math.round(heightAt(c.rest, c.all, along)), mind }; if (on === 'done') return out;
  if (turn) out.next = { turn: turn[1], in: Math.round(turn[0] - along) }; if (stop) out.stop = { label: stopSaid(stop), kind: stop.kind, in: Math.round(stop.at - along) };
  if (climb) { const from = Math.max(climb.from, along), up = Math.max(0, heightAt(c.heights!, c.all, climb.to) - heightAt(c.heights!, c.all, from)), long = climb.to - from; out.climb = { in: Math.round(from - along), left: Math.round(long), up: Math.round(up), grade: Math.round(up / long * 1000) / 10 }; }
  return out;
}
