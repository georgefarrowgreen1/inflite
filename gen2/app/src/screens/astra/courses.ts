// Astra's public courses, for anything that lists them: no engine is loaded for this. courses-made.ts is worked out from its roads.
import { astraCourses } from '@inflite/astra/rules/courses.js'; import { venueOf } from '@inflite/astra/rules/race-rules.js';
import { CAFES, LAPS, ROADS } from './courses-made.ts';

/** What RouteLine is given, but for its words. No `to`: it ends where it starts. */
export interface CourseLine { d: string; w: number; h: number; from: [number, number]; to?: [number, number] }
export interface Course { id: string; name: string; /** what it's like, in a few words */ kind: string; metres: number; climb: number; /** a short one that's ridden round and round */ laps?: { n: number; metres: number }; line: CourseLine }

const NEAR = 6;
function lineOf(d: string): CourseLine {
  const n = d.match(/\d+/g)!.map(Number), from: [number, number] = [n[0]!, n[1]!], to: [number, number] = [n.at(-2)!, n.at(-1)!]; return { d, w: 700, h: 400, from, ...(Math.hypot(from[0] - to[0], from[1] - to[1]) > NEAR ? { to } : {}) };
}
/** Null for one that isn't Astra's own, as a road of someone's own isn't. `race`: a criterium, a track race and qualifying are each on laps of their own, whatever course the event says. */
export function courseOf(id: string, race = ''): Course | null {
  const v = venueOf(race); if (v) return { id, name: v.name === 'Kilometre qualifying' ? 'Astra Oval' : v.name, kind: 'Laps', metres: v.lap * v.laps, climb: 0, laps: { n: v.laps, metres: v.lap }, line: lineOf(LAPS[race] ?? LAPS.track!) };
  const r = Object.hasOwn(ROADS, id) && ROADS[id]; return r ? { id, name: r[0], kind: r[1], metres: astraCourses[id]!, climb: r[2], line: lineOf(r[3]) } : null;
}
export const COURSES: Course[] = Object.keys(ROADS).map((id) => courseOf(id)!);
/** Where a space can meet in Astra, by the road each café is on. */
export const cafes: { road: number; name: string }[] = Object.entries(CAFES).map(([road, name]) => ({ road: Number(road), name }));
