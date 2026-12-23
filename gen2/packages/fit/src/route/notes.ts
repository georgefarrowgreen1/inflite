// What a route file says at points along the way, each way round: turns, places to stop and climbs, by the names and numbers a bike computer knows.
import type { Sure } from './check.ts';
import { climbs } from './climb.ts';
import { alongs, at, flat, upTo, type Line, type Point } from './line.ts';
import { words, type RouteWay, type Stop, type Turns, type Way } from './route.ts';

/** In words, then as FIT's number and TCX's name for it. Ten letters is all TCX has room for. The numbers over 23 came later, and an old computer may not know them, so none is written. */
const TURN: { [way in Way]: [say: string, fit: number, tcx: string] } = { left: ['Left', 6, 'Left'], right: ['Right', 7, 'Right'], 'slight-left': ['Bear left', 19, 'Left'], 'slight-right': ['Bear right', 21, 'Right'], 'sharp-left': ['Sharp left', 20, 'Left'], 'sharp-right': ['Sharp right', 22, 'Right'], back: ['Turn round', 23, 'Generic'], roundabout: ['Roundabout', 0, 'Generic'] };
const STOP: { [kind in Stop['kind']]: [say: string, fit: number, tcx: string] } = { cafe: ['Café', 4, 'Food'], pub: ['Pub', 4, 'Food'], shop: ['Shop', 4, 'Food'], water: ['Water', 3, 'Water'], toilet: ['Toilets', 0, 'Generic'], bike: ['Bike shop', 0, 'Generic'], station: ['Station', 0, 'Generic'], other: ['Stop', 0, 'Generic'] };
export interface Note { at: number; say: string; fit: number; tcx: string; /** where it is, when that's not on the line */ place?: Point }
/** The kind of place in words, for one that has no name of its own. */
export const stopSaid = (s: Pick<Stop, 'kind' | 'label'>): string => s.label || STOP[s.kind][0];

/** Everything to be told of along it, in order. */
export function notesOf(way: RouteWay): Note[] {
  const out: Note[] = (way.turns ?? []).map(([m, w]) => ({ at: m, say: TURN[w][0], fit: TURN[w][1], tcx: TURN[w][2] })); for (const s of way.stops ?? []) out.push({ at: s.at, say: stopSaid(s), fit: STOP[s.kind][1], tcx: STOP[s.kind][2] });
  for (const c of way.heights ? climbs(way.heights, way.distance) : []) out.push({ at: c.from, say: `${((c.to - c.from) / 1000).toFixed(1)} km at ${Math.round(c.grade)}%`, fit: 0, tcx: 'Generic' }, { at: c.to, say: 'Summit', fit: 1, tcx: 'Summit' });
  return out.sort((a, b) => a.at - b.at);
}

/** What another program, or ours, wrote at a point. `at` when it says how far along, `about` when it only says roughly, and `where` it is. `kind`: ours, in GPX. */
export interface Written { say: string | null; fit?: number | null; tcx?: string | null; kind?: string | null; at?: number | null; about?: number | null; where?: Point | null }
const SAYS = new Map<string, Way>([...Object.entries(TURN).map(([w, [say]]): [string, Way] => [say.toLowerCase(), w as Way]), ['slight left', 'slight-left'], ['slight right', 'slight-right'], ['sharp r', 'sharp-right'], ['turn left', 'left'], ['turn right', 'right'], ['u-turn', 'back'], ['u turn', 'back']]);
const NUMBER = new Map<number, Way>([...Object.entries(TURN).flatMap(([w, [, n]]): [number, Way][] => n ? [[n, w as Way]] : []), [16, 'slight-left'], [17, 'slight-right']]);
const KINDS = new Map(Object.entries(STOP).map(([k, [say]]) => [say.toLowerCase(), k as Stop['kind']])), FITS: { [n: number]: Stop['kind'] } = { 3: 'water', 4: 'cafe', 39: 'toilet', 41: 'bike', 48: 'shop' };
/** Tops, dips, straight on, and what a climb is worth: known from the heights, or nothing to do about them. */
const PASSED = new Set([1, 2, 8, 10, 11, 12, 13, 14, 15, 24, 25]), PASSED_TCX = /^(?:summit|valley|straight|sprint|.*category)$/i, CLIMB = /^(?:summit|valley|straight(?: on)?|[\d.]+ km at \d+%)$/i, /** further than this from the line, and it isn't on the way */ NEAR = 300, /** and this far along, either way, is as near as a moment says */ ROUGHLY = 500;

/** How far along the nearest part of the line is, no earlier than `after` if somewhere there is as near. `from`, `to`: the only part to look in. */
function nearest(line: Line, along: number[], p: Point, after: number, from = 0, to = Infinity): { at: number; off: number } {
  let best = { at: 0, off: Infinity }, later = best;
  for (let i = upTo(along, from) + 1; i < line.length && along[i - 1]! <= to; i++) { const a = line[i - 1]!, [x, y] = flat(p, a), [u, v] = flat(p, line[i]!), dx = u - x, dy = v - y, l = dx * dx + dy * dy, t = l ? Math.min(1, Math.max(0, -(x * dx + y * dy) / l)) : 0, off = Math.hypot(x + t * dx, y + t * dy), at = along[i - 1]! + (along[i]! - along[i - 1]!) * t; if (off < best.off) best = { at, off }; if (at >= after && off < later.off) later = { at, off }; }
  return later.off <= best.off + 20 ? later : best;
}
/** Turns and stops from what was written, in metres along the line it came with: as that was measured, since one that's been thinned is a little shorter. */
export function readNotes(all: readonly Written[], { line, distance: end }: Pick<Sure, 'line' | 'distance'>): { turns?: Turns; stops?: Stop[] } {
  const measured = alongs(line), k = end / measured.at(-1)!, along = measured.map((m) => m * k), turns: Turns = [], stops: Stop[] = []; let after = 0;
  for (const w of all) {
    const say = words(w.say ?? undefined, 100), said = say?.toLowerCase() ?? '', tcx = w.tcx?.toLowerCase(), ours = w.kind && Object.hasOwn(STOP, w.kind) ? w.kind as Stop['kind'] : undefined, known = ours ?? FITS[w.fit ?? -1] ?? (tcx === 'water' ? 'water' : tcx === 'food' ? 'cafe' : undefined);
    // (only by its name when its kind isn't known: there are pubs called the Summit)
    const way = known ? undefined : SAYS.get(said) ?? NUMBER.get(w.fit ?? -1) ?? (tcx === 'left' || tcx === 'right' ? tcx : undefined); if (!way && !known && (PASSED.has(w.fit ?? -1) || PASSED_TCX.test(tcx ?? '') || CLIMB.test(said) || w.kind === 'place')) continue;
    const by = w.at != null || !w.where ? null : w.about != null ? nearest(line, along, w.where, 0, w.about - ROUGHLY, w.about + ROUGHLY) : nearest(line, along, w.where, after); if (by && by.off > NEAR) continue; const m = w.at ?? by?.at ?? w.about; if (m == null || !(m >= 0 && m <= end + 1)) continue; if (w.at == null) after = m; const here = Math.round(Math.min(m, end));
    if (way) { turns.push([here, way]); continue; }
    const kind = ours ?? KINDS.get(said) ?? known ?? 'other', own = say && said !== STOP[kind][0].toLowerCase() ? { label: say } : {}; if (kind === 'other' && !('label' in own)) continue;
    const [lat, lon] = w.where ?? at(line, here, along); stops.push({ lat, lon, kind, ...own, at: here });
  }
  return { ...(turns.length && { turns: turns.sort((a, b) => a[0] - b[0]) }), ...(stops.length && { stops: stops.sort((a, b) => a.at - b.at).slice(0, 40) }) };
}

/* ---- what a course for a computer is timed by ---- */
/** Noon on 1 January 2020, in seconds: a course has to have times, and with these it's the same file each time it's made. */
export const BEGINS = Date.UTC(2020, 0, 1, 12) / 1000;
/** For each point of the line, whole seconds after that, always rising, that come to `minutes` or as near as a second for each point allows. */
export function secondsOf(along: readonly number[], minutes: number): number[] { const all = along.at(-1) || 1; let last = -1; return along.map((m) => last = Math.max(last + 1, Math.round(m / all * minutes * 60))); }
/** The first point of the line that's no earlier than so many metres along. */
export const reached = (along: number[], m: number): number => { const i = upTo(along, m); return along[i]! >= m ? i : Math.min(i + 1, along.length - 1); };
