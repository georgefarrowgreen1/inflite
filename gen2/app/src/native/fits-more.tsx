// What only some of Fitness's seven pages ask for, and only once one of them is open: their bests, the races, and the last ride's own samples. And what's pressed on those.
import type { AnswerOf, FitActivity, FitBrief, Fitness } from '@inflite/contract';
import type { Got, Records } from '../screens/fitness/says.ts';
import type { FitsId } from './parts-fits.ts';
// (pure, so that the pages it's asked by can be tried by themselves)
export { agreed } from './fits-shape.ts';

/** Null: not known yet, or it isn't wanted by the page that's open. */
export interface FitsMore {
  /** what their bests are of: riding, or running for somebody with no power. Null until the year's in, or with neither */ by: 'ride' | 'run' | null; /** three months of it */ lately: Got | null; /** twelve months of running, where that's what it is */ runs: Got | null; ever: Records | null;
  workouts: AnswerOf<'workouts.list'>['workouts'] | null; /** the week after this one */ next: AnswerOf<'fitness.week'> | null; race: AnswerOf<'races.get'>['race'] | null; /** the one Ride's of, whole */ ride: FitActivity | null;
}
/** Pressed on Power, and on Ride: a workout put on a day, which can be undone, and how that ride felt. */
export type MorePress = { add: { day: string; workout: string } } | { feltRide: string };
const NONE: FitsMore = { by: null, lately: null, runs: null, ever: null, workouts: null, next: null, race: null, ride: null };
export function useFitsMore(_: { on: boolean; open: FitsId; f: Fitness | undefined; done: FitBrief[] | null; owner: boolean; today: string }): FitsMore { return NONE; }
/** Does it, and throws what went wrong. `value`: how it felt. */
export async function pressMore(_: MorePress, __?: string): Promise<void> { /* (part of Power and of Ride) */ }
