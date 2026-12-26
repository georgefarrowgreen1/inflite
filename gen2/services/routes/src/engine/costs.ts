// What each kind of road costs each kind of rider: how many metres of the best road they'd go to keep off one metre of it. NEVER is one they aren't sent along at all.
// The words are the map's own (../../map/src/tags.rs), which has left out already every way a bike may not be on.
import { offRoad, type Riding } from '../roads.ts';

export const NEVER = Infinity;
/** Metres of riding that a metre up or down is worth, once it's steeper than FLAT. */
const HILL = { road: 30, quiet: 30, gravel: 20, mtb: 9 } as const, FLAT = .015;
const GRAVEL = new Set(['gravel', 'fine_gravel', 'compacted', 'pebblestone']), GROUND = new Set(['ground', 'dirt', 'earth']), PAVED = new Set(['paved', 'asphalt', 'concrete', 'paving_stones', 'sett', 'cobblestone', 'metal', 'wood']);
export type Tags = { [tag: string]: string | undefined };
export const tagsOf = (said: string): Tags => { const t: Tags = Object.create(null); for (const x of said.split(' ')) { const i = x.indexOf('='); if (i > 0) t[x.slice(0, i)] = x.slice(i + 1); } return t; };

const ROAD = { trunk: 9, primary: 1.5, secondary: 1.12, tertiary: 1, unclassified: 1.05, residential: 1.3, living_street: 1.4, service: 1.65, road: 1.6, cycleway: 1.15, pedestrian: 4, busway: 1.6 }, QUIET = { trunk: 12, primary: 2.3, secondary: 1.4, tertiary: 1.08, unclassified: 1, residential: 1.12, living_street: 1.15, service: 1.5, road: 1.5, cycleway: 1.05, pedestrian: 4, busway: 1.4 };
/** …and by how many vehicles a day are on it, in the map's eight steps. A road rider wants to get along, and minds only the worst. */
const BUSY = { road: [0, 0, 0, .04, .1, .3, .8, 1.6], quiet: [0, 0, .06, .4, .9, 1.7, 2.8, 4.5], gravel: [0, 0, 0, .3, .7, 1.2, 2, 3.4], mtb: [0, 0, 0, .3, .7, 1.2, 2, 3.4] } as const;

export function costOf(t: Tags, r: Riding): number {
  const highway = (t.highway ?? '').replace(/_link$/, ''), { surface = '', tracktype = '', smoothness = '' } = t, scale = Number(t['mtb:scale'] ?? -1), traffic = Number(t.estimated_traffic_class) || 0, signed = t.route_bicycle_ncn === 'yes';
  const path = highway === 'path' || highway === 'footway' || highway === 'bridleway' || highway === 'track', paved = PAVED.has(surface) || !surface && (tracktype === 'grade1' || !path && !tracktype), unpaved = GRAVEL.has(surface) || !!surface && !PAVED.has(surface) || !surface && /^grade[2-5]$/.test(tracktype);
  if (smoothness === 'impassable') return NEVER; if (t.bicycle === 'mtb' && r.by !== 'mtb') return NEVER;
  // a cycle lane takes the edge off a busy road, and a signed route's a little better than one that isn't. A track that may be private is only for when there's nothing else near
  let more: number = BUSY[r.by][Math.min(7, traffic)]!; if (t.cycleway === 'yes') more = Math.min(more, .5); const by = (n: number) => (n + more) * (signed && highway !== 'trunk' ? .95 : 1) * (t.right === 'unsure' ? 2.2 : 1) * (smoothness === 'bad' && r.by !== 'mtb' ? 1.3 : 1);

  if (offRoad(r.by)) {
    if (r.by === 'gravel') {
      if (/^(very_bad|horrible|very_horrible)$/.test(smoothness) || /^grade[45]$/.test(tracktype) || /^(mud|sand|rock|stone)$/.test(surface) || scale >= 2) return NEVER;
      const good = GRAVEL.has(surface) || (!surface || surface === 'unpaved') && tracktype === 'grade2' || GROUND.has(surface) && (/^(excellent|good|intermediate)$/.test(smoothness) || /^grade[12]$/.test(tracktype));
      return by(good ? 1 : highway === 'track' || highway === 'bridleway' ? paved && surface ? 1.55 : 1.4 : path || highway === 'cycleway' ? paved ? 1.6 : 1.7 : highway === 'unclassified' ? 1.75 : /^(residential|living_street|service|road)$/.test(highway) ? 1.95 : highway === 'tertiary' ? 2.2 : highway === 'secondary' ? 2.7 : highway === 'primary' ? 5 : 9);
    }
    if (scale >= 3 || t['mtb:scale:uphill'] === '5') return NEVER;
    return by(path && scale >= 0 ? 1 : path ? paved && surface ? 2.2 : 1.2 : highway === 'cycleway' ? unpaved ? 1.25 : 2.1 : highway === 'unclassified' ? 2.3 : /^(residential|living_street|service|road)$/.test(highway) ? 2.5 : highway === 'tertiary' ? 2.9 : highway === 'secondary' ? 3.6 : highway === 'primary' ? 6.5 : 10);
  }
  if (unpaved && !r.rough) return NEVER; if (/^(very_bad|horrible|very_horrible)$/.test(smoothness) || scale >= 1) return NEVER;
  // (nobody has said what a track or a path is made of: it's more likely mud than tarmac, so it's not for a road bike unless that's all there is)
  if (path) { if (unpaved) return by(surface === 'compacted' || surface === 'fine_gravel' || tracktype === 'grade2' ? 3.5 : /^grade[45]$/.test(tracktype) ? 25 : 12); return by(paved ? highway === 'track' ? 1.5 : 1.8 : highway === 'track' || highway === 'bridleway' ? 14 : 6); }
  const rough = unpaved ? 5 : surface === 'cobblestone' || surface === 'sett' ? 1 : 0; return by(((r.by === 'quiet' ? QUIET : ROAD) as { [k: string]: number })[highway] ?? 3) + rough;
}

/** Costs for one kind of riding, over the map's kinds of road. `towns`: what a street costs more, for a loop that's to keep out of them. */
export interface Costs { by: Riding['by']; of: Float32Array; busy: Uint8Array; rank: Uint8Array; hill: number }
const RANK: { [highway: string]: number } = { trunk: 7, primary: 6, secondary: 5, tertiary: 4, unclassified: 3, residential: 3, living_street: 2, road: 2, pedestrian: 1, cycleway: 1, service: 1, busway: 2 };
/** `keen`: so much more for a road, off-road, that a way goes well out of its way for what isn't one. */
export function costsFor(kinds: string[], r: Riding, keen = false): Costs {
  const had = known(kinds).costs, key = `${r.by}${r.rough}${keen}`, one = had.get(key); if (one) return one;
  const n = kinds.length, c: Costs = { by: r.by, of: new Float32Array(n), busy: new Uint8Array(n), rank: new Uint8Array(n), hill: HILL[r.by] };
  for (const [i, kind] of kinds.entries()) { const t = tagsOf(kind), x = costOf(t, r); c.of[i] = keen && offRoad(r.by) && x > 1.45 ? x * 2.2 : x; c.busy[i] = Number(t.estimated_traffic_class) || 0; c.rank[i] = RANK[(t.highway ?? '').replace(/_link$/, '')] ?? 0; } had.set(key, c); return c;
}
/** What's been worked out about a map's kinds of road. There are thousands, and they're asked about for every search. */
const KNOWN = new WeakMap<string[], { costs: Map<string, Costs>; less?: Record<1 | 2, Uint8Array> }>(), known = (kinds: string[]) => { let k = KNOWN.get(kinds); if (!k) KNOWN.set(kinds, k = { costs: new Map() }); return k; };
const STREET = /^(residential|living_street|service|pedestrian)$/, MAIN = /^(trunk|primary|secondary|tertiary|cycleway)(_link)?$/;
/** Which kinds a way does without where it's only passing (engine/ground.ts, `Passing`). A signed cycle route's always kept. */
export function passingBy(kinds: string[]): Record<1 | 2, Uint8Array> {
  const k = known(kinds); if (k.less) return k.less; const less = { 1: new Uint8Array(kinds.length), 2: new Uint8Array(kinds.length) };
  for (const [i, kind] of kinds.entries()) { const t = tagsOf(kind), h = t.highway ?? ''; if (t.route_bicycle_ncn === 'yes') continue; if (STREET.test(h)) less[1][i] = 1; if (!MAIN.test(h)) less[2][i] = 1; } return k.less = less;
}
export const hillOf = (metres: number, up: number, down: number, hill: number) => { const flat = metres * FLAT, over = Math.max(0, up - flat) + Math.max(0, down - flat); return over * hill / 2; };
