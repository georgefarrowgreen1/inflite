// The Weather in the first InFlite: what it still tells someone of, and changing that. Nothing else there is ever changed.
import type { Actor, AnswerOf } from '@inflite/contract';
import { notYet } from '@inflite/server';
import type { Env } from '../env.ts';

type Spot = { name: string; lat: number; lon: number };
/** What it tells someone of, and where, as it keeps it. */
export interface OldNotify { places: (Spot & { rain: boolean; warn: boolean })[]; brief: Spot | null; briefAt: string; email: { warn: boolean; brief: boolean } }
/** (whether they said to leave it so is kept here, by choices.ts) */
export type Older = Omit<NonNullable<AnswerOf<'weather.choices'>['older']>, 'left'> | null;

/** What it still tells them of rain and warnings, in words to show; null when that's nothing, or it's told from here now. */
export async function olderOf(_env: Env, _actor: Actor, _now: number): Promise<Older> { return null; }
/** Changes what it tells them, and gives what that was, for putting back. `change` is given it as it is now, perhaps more than once, and answers with only what's to be different. */
export const oldNotify: (env: Env, actor: Actor, change: (now: OldNotify) => Partial<OldNotify>) => Promise<OldNotify> = notYet;
