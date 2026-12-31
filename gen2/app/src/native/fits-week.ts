// Week: seven days, easy and hard, done and still to come (packages/fit/src/hard.ts says which is which). Pure.
import type { Workout } from '@inflite/contract';
import { isHard, type Used } from '@inflite/fit';
import { drawnOf } from '../parts/fit/workout.ts';
import type { Bits } from './parts-plan.ts';
import { high, thin } from './plan-bits.ts';
import type { FitsAsk, FitsMade } from './fits-paper.ts';

/** A session as bars, coloured as the week counts it: a step that's hard by that is zone 4 at least, and one that doesn't say how hard is 0. (nothing for strength: it has no shape) */
export function fitBits(w: Pick<Workout, 'sport' | 'steps'>, n: Used, most = 48): Bits {
  if (w.sport === 'strength') return []; const all = drawnOf(w, n).map((s): Bits[number] => { const zone = s.open ? 0 : isHard(w.sport, (s.from + s.to) / 2) ? Math.max(4, s.level) : s.level; return [Math.round(s.minutes * 100) / 100, high(s.open ? 2 : zone), zone]; });
  return thin(all, most, (b) => b[0], (b) => b[1], (b, wide): Bits[number] => [Math.round(wide * 100) / 100, b[1], b[2]]);
}
export function weekOf(_: FitsAsk): FitsMade { return { part: { id: 'week', k: 'fitsWeek', label: 'Week', says: 'Week', waits: true }, does: {} }; }
