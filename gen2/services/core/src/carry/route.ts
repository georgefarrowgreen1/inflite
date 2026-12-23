// The one route someone had planned in the first generation, which comes with their Fitness. Fitness's own copy calls these
// four and nothing else does: it's counted, switched and gone back from with the rest.
import type { NewItem } from '@inflite/contract';
import { notYet } from '@inflite/server';
import type { Ctx } from '../env.ts';
import type { Write } from '../store.ts';
import type { Carried } from './run.ts';

/** What's there, asked as the person. null: no plan. It throws when the first generation didn't answer, which isn't the same. */
export async function readRoute(_c: Ctx): Promise<{ ref: string; version: string; raw: string } | null> { return notYet(); }
/** What it would become, compared with the original. Writes nothing. */
export function checkRoute(_raw: string): { item: NewItem; day: string; time: string; tz: string } | { say: string } { throw new Error('not yet'); }
/** At the switch: the route, and the ride it's for if that's still to come, for the caller's own commit. `hold`: the ride the plan must leave alone. */
export async function bringRoute(_c: Ctx, _row: Carried): Promise<{ writes: Write[]; row: Carried; hold?: string }> { return notYet(); }
/** After the switch, from the hourly look: another route planned there since, or null. `had`: every row of this kind they have. */
export async function laterRoute(_c: Ctx, _had: Carried[]): Promise<{ writes: Write[]; row: Carried } | null> { return notYet(); }
