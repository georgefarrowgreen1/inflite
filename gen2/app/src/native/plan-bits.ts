// A session as the shape it is, for the app's pages of the plan and the workouts: the web's own steps and zones, and no more of them than can be seen. Pure.
import type { Workout } from '@inflite/contract';
import type { Used } from '@inflite/fit';
import { drawnOf } from '../parts/fit/workout.ts';
import type { Bits } from './parts-plan.ts';

const two = (n: number) => Math.round(n * 100) / 100;
/** How high each zone stands, so that two sessions beside each other can be told apart. */
const HIGH = [.2, .34, .52, .7, .86, 1, 1]; export const high = (zone: number) => HIGH[Math.min(7, Math.max(1, zone)) - 1]!;
/** Those that are next to each other are drawn as one where there are more than there's room for: the longest of them, or the hardest. */
export function thin<T>(all: T[], most: number, wide: (x: T) => number, hard: (x: T) => number, as: (x: T, wide: number) => T): T[] {
  const by = Math.ceil(all.length / most); if (by <= 1) return all;
  return Array.from({ length: Math.ceil(all.length / by) }, (_, i) => { const some = all.slice(i * by, (i + 1) * by), its = some.reduce((a, b) => wide(b) > wide(a) || wide(b) === wide(a) && hard(b) > hard(a) ? b : a); return as(its, some.reduce((n, x) => n + wide(x), 0)); });
}
/** (nothing for strength: it has no shape) */
export function bitsOf(w: Pick<Workout, 'sport' | 'steps'>, n: Used, most = 60): Bits {
  if (w.sport === 'strength') return []; const all = drawnOf(w, n).map((s): Bits[number] => { const zone = s.open ? 2 : s.level; return [two(s.minutes), high(zone), zone]; });
  return thin(all, most, (b) => b[0], (b) => b[1], (b, wide): Bits[number] => [two(wide), b[1], b[2]]);
}
/** The hardest it gets for a tenth of it or more: what it's coloured by. */
export function zoneIn(bits: Bits): number { const all = bits.reduce((n, b) => n + b[0], 0), by = new Map<number, number>(); for (const [wide, , zone] of bits) by.set(zone, (by.get(zone) ?? 0) + wide); return Math.max(0, ...[...by].filter(([, m]) => m >= all * .1).map(([z]) => z)); }
