// What someone has done, whoever recorded it, as one kind of item. A figure that can't be right is left out rather than
// shown: a ride with no distance is better than one of a million miles.
import type { Found } from '@inflite/contract';
import { titled } from './text.ts';
import { iso } from './time.ts';

export type Sport = 'ride' | 'run' | 'swim' | 'walk' | 'strength' | 'other';
const SPORTS: Sport[] = ['ride', 'run', 'swim', 'walk', 'strength'];
export const sportOf = (s: string | undefined) => SPORTS.find((x) => x === s) ?? 'other';
export interface Done { ref: string; title?: string; sport: Sport; start: number; seconds?: unknown; metres?: unknown; climb?: unknown; load?: unknown; watts?: unknown; heart?: unknown; indoor?: boolean; notes?: string; page?: string; updated?: string }
/** A number, or the words for one, between nothing and `most`. */
export const figure = (v: unknown, most: number) => { const n = typeof v === 'string' && v.trim() ? Number(v) : v; return typeof n === 'number' && n >= 0 && n <= most ? Math.round(n * 10) / 10 : undefined; };
export const only = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as { [K in keyof T]?: Exclude<T[K], undefined> };
export function done(a: Done): Found[] {
  if (!Number.isFinite(a.start) || a.start <= 0 || a.start > 4e12) return []; const s = figure(a.seconds, 172800);
  return [{ type: 'activity', ref: a.ref, title: titled(a.title, 'Activity'), readonly: true, starts: iso(a.start), ...(s ? { ends: iso(a.start + s * 1000) } : {}), ...(a.updated ? { updated: a.updated } : {}), data: { sport: a.sport, planned: false, done: true, ...only({ minutes: s === undefined ? undefined : Math.round(s / 60), distance: figure(a.metres, 1e7), climb: figure(a.climb, 1e5), load: figure(a.load, 5000), power: figure(a.watts, 3000), heart: figure(a.heart, 260), indoor: a.indoor, notes: a.notes, outside: a.page }) } }];
}
