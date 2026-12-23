// What someone else sees of something you've done, once you've shared it: core makes it here, and so does the page that asks before it's shared,
// so what's shown there is what they get. Never when it began or where, a heart rate, power, a load or a note.
import type { Sport } from './load.ts';

/** What's known of it. Anything more it has is left behind. */
export interface ShownFrom { title: string; sport: Sport; day: string; minutes: number; /** metres */ distance?: number | null; climb?: number | null; indoor: boolean; /** where it went, as an encoded polyline to five places */ line?: string | null }
/** All that others get. `shape` is there when it was asked for: an SVG path in a box of 100, or null when there's none to show. */
export interface Shown { name: string; sport: Sport; day: string; minutes: number; distance?: number; climb?: number; indoor: boolean; shape?: string | null }
export const shownOf = (a: ShownFrom, shape: boolean): Shown => ({ name: plainName(a.title, a.sport), sport: a.sport, day: a.day, minutes: Math.round(a.minutes), ...(a.distance == null ? {} : { distance: Math.round(a.distance) }), ...(a.climb == null ? {} : { climb: Math.round(a.climb) }), indoor: a.indoor, ...(shape ? { shape: outlineOf(a.line) } : {}) });

const PLAIN: Record<Sport, string> = { ride: 'Ride', run: 'Run', swim: 'Swim', walk: 'Walk', row: 'Row', strength: 'Strength', other: 'Activity' };
/** Strava's own names begin with the time of day and so do ours, and Garmin's with the town. A person's rarely have all these capitals, or stop there. */
const PART = '(?:(?:early|late) )?(?:morning|lunch|lunchtime|midday|afternoon|evening|night) ', DID = 'ride|run|swim|walk|hike|row|cycle|workout|activity|strength|weight training|yoga|cycling|biking|running|swimming|walking|hiking|rowing';
const WHEN = [new RegExp(`^${PART}(?=(?:(?:e-?bike|mountain bike|gravel|road|virtual|indoor|trail|track|treadmill|pool|open water) )?(?:${DID})$)`, 'i'), /^(?:(?:Early|Late) )?(?:Morning|Lunch|Lunchtime|Midday|Afternoon|Evening|Night) (?=\p{Lu}\S*(?: \p{Lu}\S*){0,2}$)/u];
const WHERE = /^\p{Lu}.*? (?=(?:(?:Road|Gravel|Mountain|Indoor|Virtual|Trail|Street|Track|Treadmill|Pool|Open Water) )?(?:Cycling|Biking|Running|Walking|Hiking|Swimming|Rowing)$)/u;
const KIND = /^(?:Road|Gravel|Mountain|Indoor|Virtual|Trail|Street|Track|Treadmill|Pool|Open Water) $/;
/** A file's name, or anything else with a date and a time in it, or that says it was at one. */
const CLOCK = /\d{4}[-_ .]?\d\d[-_ .]?\d\d[-_ .T]*\d\d[-_:.]?\d\d|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\D{1,4}\d{1,2}[:.]\d\d|\d{1,2}[:.]\d\d ?[ap]\.?m\b|\bat \d{1,2}[:.]\d\d\b/i;
/** Its name, less what a machine put in it of when or where it began. */
export function plainName(title: string, sport: Sport): string {
  const t = title.trim(); if (!t || CLOCK.test(t)) return PLAIN[sport]; const place = WHERE.exec(t)?.[0];
  if (place && !KIND.test(place)) return t.slice(place.length); const when = WHEN.map((w) => w.exec(t)?.[0]).find(Boolean), rest = t.slice(when?.length ?? 0); return when ? rest[0]!.toUpperCase() + rest.slice(1) : t;
}

/* ---- its outline ---- */
type Line = [lat: number, lon: number][];
/** Nothing nearer than this to either end is ever drawn, in metres. */
const NEAR = 500, POINTS = 48, DEGREE = 111_195;
function read(s: string): Line {
  const out: Line = []; let i = 0, lat = 0, lon = 0; const take = () => { let v = 0, by = 0, c: number; do { c = s.charCodeAt(i++) - 63; if (!(c >= 0 && c < 64) || by > 25) return NaN; v |= (c & 31) << by; by += 5; } while (c >= 32); return v & 1 ? ~(v >> 1) : v >> 1; };
  while (i < s.length) { lat += take(); lon += take(); if (!(Math.abs(lat) <= 9e6 && Math.abs(lon) <= 18e6)) return []; out.push([lat / 1e5, lon / 1e5]); } return out;
}
/** Two numbers from 0 to 1 that only the whole line gives, the part that's left out included. */
function dice(s: string): [number, number] { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ h >>> 15, 2246822507); h ^= h >>> 13; return [(h & 65535) / 65536, (h >>> 16) / 65536]; }
interface P { x: number; y: number; /** metres along */ d: number }
/** The longest unbroken stretch that's well away from both ends: an eighth of the way in at least, more than an eighth of its whole width from each, and never within NEAR of either. */
function middle(line: string): { all: P[]; back: (p: P) => Line[number] } | null {
  const pts = read(line), first = pts[0]; if (pts.length < 2 || !first) return null; const k = Math.cos(pts.reduce((t, p) => t + p[0], 0) / pts.length * Math.PI / 180) || 1e-6;
  const flat: P[] = []; let d = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { const x = ((p[1] - first[1] + 540) % 360 - 180) * DEGREE * k, y = (p[0] - first[0]) * DEGREE, was = flat.at(-1); if (was) d += Math.hypot(x - was.x, y - was.y); flat.push({ x, y, d }); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  // (ends always cut at one distance from a door would between them point at it, so how much more goes is different for each ride)
  const [u, v] = dice(line), wide = Math.max(NEAR, Math.max(x1 - x0, y1 - y0) * 12 / 88), a = flat[0]!, z = flat.at(-1)!, ends = [{ at: a, more: 1 + u / 2 }, { at: z, more: 1 + v / 2 }] as const;
  const well = (p: P) => ends.every((e) => Math.hypot(p.x - e.at.x, p.y - e.at.y) >= wide * e.more && Math.abs(p.d - e.at.d) >= d / 8 * e.more);
  // (a straight road may be two points with a door between them, so it's walked a little at a time)
  const step = Math.max(20, d / 4000); let best: P[] = [], run: P[] = []; const long = (r: P[]) => r.length ? r.at(-1)!.d - r[0]!.d : 0, meet = (p: P) => { if (well(p)) run.push(p); else { if (long(run) > long(best)) best = run; run = []; } };
  meet(a); for (let i = 1; i < flat.length; i++) { const p = flat[i - 1]!, q = flat[i]!, n = Math.ceil((q.d - p.d) / step); for (let j = 1; j < n; j++) { const f = j / n; meet({ x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, d: p.d + (q.d - p.d) * f }); } meet(q); } meet(z);
  return { all: long(run) > long(best) ? run : best, back: (p) => [first[0] + p.y / DEGREE, first[1] + p.x / DEGREE / k] };
}
/** What of the line may be drawn at all, before it's made small. */
export function clearOf(line: string): Line { const m = middle(line); return m ? m.all.map(m.back) : []; }
/** Its outline, north up, in a box drawn round only what's left of it, so that an empty side can't say where the rest was. Null when too little is. */
export function outlineOf(line: string | null | undefined): string | null {
  const all = line ? middle(line)?.all ?? [] : [], a = all[0], z = all.at(-1); if (!a || !z || z.d - a.d < NEAR) return null;
  const n = Math.min(POINTS, all.length), some: P[] = []; for (let i = 0, j = 0; i < n; i++) { const to = a.d + (z.d - a.d) * i / (n - 1); while (j < all.length - 1 && all[j]!.d < to) j++; some.push(all[j]!); }
  const xs = some.map((p) => p.x), ys = some.map((p) => p.y), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], span = Math.max(x1 - x0, y1 - y0); if (!span) return null;
  const drawn = some.map((p) => `${Math.round(50 + (p.x - (x0 + x1) / 2) / span * 88)} ${Math.round(50 - (p.y - (y0 + y1) / 2) / span * 88)}`).filter((p, i, l) => p !== l[i - 1]);
  return new Set(drawn).size < 3 ? null : `M${drawn.join('L')}`;
}
