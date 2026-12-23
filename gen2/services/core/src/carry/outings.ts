// Outings someone has said yes to there, and that are still to come: each is a date, so it's in their diary here.
import { notYet } from '@inflite/server';
import type { Ctx } from '../env.ts';
import type { Write } from '../store.ts';
import type { Carried } from './run.ts';

/** What they've joined or arranged there with a start ahead of now, each as its row in `carried`. Throws when it didn't answer. */
export async function readOutings(_c: Ctx): Promise<Carried[]> { return notYet(); }
/** At the switch: an event for each that isn't in the diary already, for the caller's own commit. */
export async function bringOutings(_c: Ctx, _rows: Carried[]): Promise<{ writes: Write[]; rows: Carried[] }> { return notYet(); }
