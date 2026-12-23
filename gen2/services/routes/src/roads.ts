// What a way is on, from what the map says of each road it takes: its surface, how busy it is, and whether a bike may go there at all.
import type { Busy, By, Ground } from '@inflite/fit/route/route.ts';
export type { By } from '@inflite/fit/route/route.ts';

/** What someone's asked for. `rough`: unpaved roads are all right on a road bike. */
export interface Riding { by: By; rough: boolean }
export type OffRoad = Extract<By, 'gravel' | 'mtb'>;
/** The least of a loop that has to be what was asked for, by the kind of bike that wants it. */
export const LEAST: Record<OffRoad, number> = { gravel: .18, mtb: .25 };
export const offRoad = (by: By): by is OffRoad => by === 'gravel' || by === 'mtb';

/** One way as the router gives it. It's another program's answer, so nothing in it is taken for granted. */
export interface Feature { geometry?: { type?: string; coordinates?: unknown }; properties?: { messages?: unknown; voicehints?: unknown } | null }
/** A stretch of what was asked for, in metres along by the router's own count. */
export interface Stretch { start: number; end: number }
/** Metres of it that are each thing. `sections`: what was asked for (gravel, or trails). `runs`: the same, with short gaps between them forgiven. */
export interface Roads {
  total: number; paved: number; gravel: number; unpaved: number; unknown: number; trail: number;
  main: number; busy: number; path: number; quietPath: number; traffic: number; longestBusy: number; blocked: number; difficultGravel: number; difficultMtb: number; mtbOnly: number;
  sections: Stretch[]; runs: (Stretch & { metres: number })[]; longest: number;
  /** each road in order: where it begins, what it's on, and whether it's a main one */
  each: { from: number; on: Ground[number][1]; busy: boolean }[];
}

const PAVED = new Set(['paved', 'asphalt', 'concrete', 'paving_stones', 'sett', 'cobblestone', 'metal']), GRAVEL = new Set(['gravel', 'fine_gravel', 'compacted', 'pebblestone']), GROUND = new Set(['ground', 'dirt', 'earth']);
const OTHER_UNPAVED = new Set(['unpaved', ...GROUND, 'grass', 'mud', 'sand', 'rock', 'stone', 'clay', 'grass_paver']), PATHS = new Set(['path', 'footway', 'track', 'bridleway']), BIKES = new Set(['yes', 'designated', 'permissive', 'official', 'mtb']);
const CLOSED = /^(no|private|destination|customers|agricultural|forestry|delivery|permit|military)$/, CYCLE_ROUTES = ['route_bicycle_lcn', 'route_bicycle_rcn', 'route_bicycle_ncn', 'route_bicycle_icn'];

/** From the router's `messages`: a row of names, then one for each road. Null when it didn't say. (1.0's own reading of them, and its loops are chosen by it.) */
export function roadsOf(feature: Feature, by: By): Roads | null {
  const [names, ...rows] = Array.isArray(feature.properties?.messages) ? feature.properties.messages as unknown[] : []; if (!Array.isArray(names)) return null;
  const long = names.indexOf('Distance'), says = names.indexOf('WayTags'); if (long < 0 || says < 0) return null;
  const all: Roads = { total: 0, paved: 0, gravel: 0, unpaved: 0, unknown: 0, trail: 0, main: 0, busy: 0, path: 0, quietPath: 0, traffic: 0, longestBusy: 0, blocked: 0, difficultGravel: 0, difficultMtb: 0, mtbOnly: 0, sections: [], runs: [], longest: 0, each: [] };
  let busyRun = 0;
  for (const row of rows as unknown[][]) {
    const metres = Number(row?.[long]); if (!Number.isFinite(metres) || metres <= 0) continue;
    const tags: { [tag: string]: string | undefined } = Object.create(null); for (const tag of String(row[says] ?? '').split(/\s+/)) { const i = tag.indexOf('='); if (i > 0) tags[tag.slice(0, i)] = tag.slice(i + 1); }
    const { highway = '', surface = '', bicycle = '', access = '', vehicle = '', tracktype = '', smoothness = '' } = tags, scale = tags['mtb:scale'] ?? '', path = PATHS.has(highway), paved = PAVED.has(surface);
    const hardForGravel = /^(very_bad|horrible|very_horrible|impassable|high_clearance)$/.test(smoothness) || /^grade[45]$/.test(tracktype) || /^(mud|sand|rock|stone)$/.test(surface) || /^(2\+?|[3-6][+-]?)$/.test(scale);
    const hardForAnyone = smoothness === 'impassable' || /^[3-6]/.test(scale) || tags['mtb:scale:uphill'] === '5';
    const gravel = !hardForGravel && (GRAVEL.has(surface) || (!surface || surface === 'unpaved') && tracktype === 'grade2' || GROUND.has(surface) && (/^(excellent|good|intermediate)$/.test(smoothness) || /^grade[12]$/.test(tracktype)));
    const unpaved = GRAVEL.has(surface) || OTHER_UNPAVED.has(surface) || !surface && /^grade[2-5]$/.test(tracktype), trail = (path || highway === 'cycleway') && !paved && !hardForAnyone && (unpaved || /^[0-2][+-]?$/.test(scale));
    // Whether a bike may. What's said of bikes themselves counts before what's said of everyone.
    const said = BIKES.has(bicycle), thisWay = tags[tags.reversedirection === 'yes' ? 'bicycle:backward' : 'bicycle:forward'] ?? '', onFoot = /^(footway|pedestrian)$/.test(highway) && !said && !CYCLE_ROUTES.some((k) => tags[k] === 'yes');
    const blocked = onFoot || /^(no|use_sidepath)$/.test(thisWay) || smoothness === 'impassable' || /^(motorway|motorway_link|steps|construction|proposed|abandoned)$/.test(highway) || /^(no|private|dismount|use_sidepath|destination|permit)$/.test(bicycle)
      || !said && (CLOSED.test(access) || CLOSED.test(vehicle)) || tags.motorroad === 'yes' || tags.route === 'ferry' || /^(yes|stepping_stones)$/.test(tags.ford ?? '');
    if (!blocked && (by === 'gravel' ? gravel : by === 'mtb' && trail)) { const last = all.sections.at(-1); if (last?.end === all.total) last.end += metres; else all.sections.push({ start: all.total, end: all.total + metres }); }

    const apart = highway === 'cycleway' || path && paved && said, road = /^(primary|trunk)(_link)?$/.test(highway) ? 1 : /^secondary(_link)?$/.test(highway) ? .5 : 0;
    const exposure = apart ? 0 : Math.max(road, Math.max(0, Math.min(1, (Number(tags.estimated_traffic_class) || 0) / 3 - 1))), busy = exposure >= .65;
    all.each.push({ from: all.total, on: paved ? 'paved' : !unpaved ? 'unknown' : gravel ? 'gravel' : 'rough', busy });
    all.total += metres; if (paved) all.paved += metres; else if (unpaved) { all.unpaved += metres; if (gravel) all.gravel += metres; } else all.unknown += metres;
    if (trail) all.trail += metres; if (/^(primary|secondary|tertiary)(_link)?$/.test(highway)) all.main += metres; if (road === 1) all.busy += metres; if (path) all.path += metres; if (path && apart) all.quietPath += metres;
    all.traffic += exposure * metres; busyRun = busy ? busyRun + metres : 0; all.longestBusy = Math.max(all.longestBusy, busyRun);
    if (blocked) all.blocked += metres; if (hardForGravel) all.difficultGravel += metres; if (hardForAnyone) all.difficultMtb += metres; if (bicycle === 'mtb') all.mtbOnly += metres;
  }
  for (const { start, end } of all.sections) { let run = all.runs.at(-1); if (!run || start - run.end > 180) all.runs.push(run = { start, end, metres: 0 }); run.end = end; run.metres += end - start; all.longest = Math.max(all.longest, run.metres); }
  return all.total ? all : null;
}

/** Whether all of it can be ridden, on that bike, by what's asked for. For a road bike, not knowing is no reason to say no. */
export function rideable(roads: Roads | null, r: Riding): boolean {
  if (roads && (roads.blocked > 0 || r.by !== 'mtb' && roads.mtbOnly > 0)) return false;
  return r.by === 'gravel' ? roads?.difficultGravel === 0 : r.by === 'mtb' ? roads?.difficultMtb === 0 : r.rough || !roads?.unpaved;
}
/** …and has enough of what's asked for. */
export const suits = (roads: Roads | null, metres: number, r: Riding): boolean => rideable(roads, r) && (!offRoad(r.by) || !!roads && (r.by === 'gravel' ? roads.gravel : roads.trail) >= Math.max(metres, roads.total) * LEAST[r.by]);

/** What it's on, from `from` metres along, for a stretch that's really `metres` long: the router counts its roads a little differently from its line. */
export const groundOf = (roads: Roads | null, metres: number, from = 0): Ground => roads ? roads.each.map((x) => [from + x.from * metres / roads.total, x.on]) : [[from, 'unknown']];
/** Where it's on main roads, however short, in the same way. */
export const busyOf = (roads: Roads | null, metres: number, from = 0): Busy => (roads?.each ?? []).flatMap((x, i, all) => x.busy ? [[from + x.from * metres / roads!.total, from + (all[i + 1]?.from ?? roads!.total) * metres / roads!.total]] : []);
