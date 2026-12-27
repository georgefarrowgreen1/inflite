// What someone has done, whoever recorded it, as one kind of item. A figure that can't be right is left out rather than
// shown: a ride with no distance is better than one of a million miles.
import { Refused, SignedOut, type Detail, type Found, type Recording } from '@inflite/contract';
import { clip, titled } from './text.ts';
import { iso } from './time.ts';

export type Sport = 'ride' | 'run' | 'swim' | 'walk' | 'row' | 'strength' | 'other';
const SPORTS: Sport[] = ['ride', 'run', 'swim', 'walk', 'row', 'strength'];
export const sportOf = (s: string | undefined) => SPORTS.find((x) => x === s) ?? 'other';
export interface Done { ref: string; title?: string; sport: Sport; start: number; seconds?: unknown; metres?: unknown; climb?: unknown; load?: unknown; watts?: unknown; heart?: unknown; indoor?: boolean; notes?: string; page?: string; updated?: string; /** what its list says that an item has no room for, as it says it */ detail?: { [K in keyof Detail]?: unknown } }
/** The most any of a detail's figures could be. */
const MOST = { seconds: 30 * 86400, moving: 30 * 86400, np: 3000, tss: 5000, garmin: 5000, maxPower: 5000, maxHeart: 260, cadence: 300, kcal: 1e5 } as const;
/** A number, or the words for one, between nothing and `most`. */
export const figure = (v: unknown, most: number) => { const n = typeof v === 'string' && v.trim() ? Number(v) : v; return typeof n === 'number' && n >= 0 && n <= most ? Math.round(n * 10) / 10 : undefined; };
export const only = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as { [K in keyof T]?: Exclude<T[K], undefined> };
/** (none of these is ever nothing: a service that hasn't a figure may say 0) */
function detailOf(d: NonNullable<Done['detail']>): Detail | undefined {
  const all: Detail = { ...Object.fromEntries(Object.entries(MOST).map(([k, most]) => [k, figure(d[k as keyof typeof MOST], most)]).filter(([, v]) => v)), ...only({ device: clip(d.device, 200) || undefined, trusted: typeof d.trusted === 'boolean' ? d.trusted : undefined }) };
  return Object.keys(all).length ? all : undefined;
}
export function done(a: Done): Found[] {
  if (!Number.isFinite(a.start) || a.start <= 0 || a.start > 4e12) return []; const s = figure(a.seconds, 172800), detail = a.detail && detailOf(a.detail);
  return [{ type: 'activity', ref: a.ref, title: titled(a.title, 'Activity'), readonly: true, starts: iso(a.start), ...(s ? { ends: iso(a.start + s * 1000) } : {}), ...(a.updated ? { updated: a.updated } : {}), data: { sport: a.sport, planned: false, done: true, ...only({ minutes: s === undefined ? undefined : Math.round(s / 60), distance: figure(a.metres, 1e7), climb: figure(a.climb, 1e5), load: figure(a.load, 5000), power: figure(a.watts, 3000), heart: figure(a.heart, 260), indoor: a.indoor, notes: a.notes, outside: a.page }) }, ...(detail ? { detail } : {}) }];
}

/* ---- the recording behind one ---- */
/** The most core reads of one, packed or not. */
const FILE = 25 * 1024 * 1024;
/** What a service answered when asked for one recording: null when it has none. A fault is this one's until several say the same (live's rides.ts), so it's an Error and not a wait. */
export function given(r: Response, who: string): Response | null {
  if (r.ok) return r; r.body?.cancel().catch(() => {}); if (r.status === 404) return null; if (r.status === 401) throw new SignedOut(); throw Object.assign(new Error(`${who} answered ${r.status}`), { status: r.status });
}
/** Its bytes, and what they are by how they begin, whatever its name says. */
export async function fileOf(r: Response): Promise<{ bytes: Uint8Array; kind: Recording }> {
  const parts: Uint8Array[] = [], read = r.body?.getReader(); let n = 0;
  for (;;) { const x = await read?.read(); if (!x || x.done) break; if ((n += x.value.byteLength) > FILE) { await read!.cancel().catch(() => {}); throw new Refused('too_big', 'Its recording is too big: 25 MB is the most InFlite can read.'); } parts.push(x.value); }
  const bytes = new Uint8Array(n); let at = 0; for (const p of parts) { bytes.set(p, at); at += p.byteLength; }
  const text = new TextDecoder('latin1').decode(bytes.subarray(0, 4096)), kind = text.startsWith('PK') ? 'zip' : text.slice(8, 12) === '.FIT' ? 'fit' : /<(?:\w+:)?gpx\b/i.test(text) ? 'gpx' : /<(?:\w+:)?TrainingCenterDatabase\b/i.test(text) ? 'tcx' : null;
  if (!kind) throw new Error('not a recording'); return { bytes, kind };
}
