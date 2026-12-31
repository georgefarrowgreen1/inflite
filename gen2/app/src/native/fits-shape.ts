// Shape: how fit they are against how tired, over eight weeks, six months and a year, and what's to come where they've a plan. Pure.
import type { Fitness, Season } from '@inflite/contract';
import type { FitsAsk, FitsMade } from './fits-paper.ts';

/** Whether there's a plan they've made, and enough known to go by: only then is anything that's still to come drawn, on any of the seven. `season.get` always answers with weeks, plan or not. */
export const agreed = (f: Fitness, season: Season | null): boolean => f.settings.plan.is !== 'none' && !!season && !season.guessed;
export function shapeOf(_: FitsAsk): FitsMade { return { part: { id: 'shape', k: 'fitsShape', label: 'Shape', says: 'Shape', waits: true }, does: {} }; }
