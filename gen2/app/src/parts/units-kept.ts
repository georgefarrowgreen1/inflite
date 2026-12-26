// The units someone reads figures in: which they are, and nothing of how they're said (./words.ts, which gives these too). By itself, as it's all the first
// load needs of them.
import { signal } from '@preact/signals';
import type { UnitsKept } from '@inflite/contract';

export type Units = UnitsKept;
/** The usual ones, for anyone who's never chosen. */
export const METRIC: Units = { temp: 'c', speed: 'kmh', rain: 'mm', distance: 'km', pressure: 'hpa' };
/** What they've chosen, or METRIC itself until they have (./chosen-units.ts sees to it). Everything that says a figure (./words.ts) says it in these unless it's given others, so a screen that shows one follows them. */
export const units = signal<Units>(METRIC);
const KINDS: { [K in keyof Units]: readonly Units[K][] } = { temp: ['c', 'f'], speed: ['kmh', 'mph', 'ms', 'kn'], rain: ['mm', 'in'], distance: ['km', 'mi'], pressure: ['hpa', 'inhg', 'mmhg'] };
/** What a device kept, with the usual for anything it can't make sense of. Before there was one for distance, it went with the wind's. */
export function unitsFrom(kept: string | null): Units {
  let x: Partial<Units> = {}; try { x = JSON.parse(kept ?? '{}') as Partial<Units> ?? {}; } catch { /* the usual, then */ }
  const pick = <K extends keyof Units>(k: K, or: Units[K]): Units[K] => KINDS[k].includes(x[k] as Units[K]) ? x[k] as Units[K] : or; return { temp: pick('temp', 'c'), speed: pick('speed', 'kmh'), rain: pick('rain', 'mm'), distance: pick('distance', x.speed === 'mph' ? 'mi' : 'km'), pressure: pick('pressure', 'hpa') };
}
