// What Fitness's copy asks of the files beside it, in one place, so that a test can stand in for any of them.
import { replan } from '../fitness/plan.ts';
import type { Ctx } from '../env.ts';
import type { Write } from '../store.ts';
import { bringOutings, readOutings } from './outings.ts';
import * as route from './route.ts';
import type { Carried } from './run.ts';

type Back = (c: Ctx, row: Carried) => Promise<{ writes: Write[]; row: Carried }>;
export const hands = { route: { ...route } as typeof route & { backRoute?: Back }, outings: { readOutings, bringOutings }, replan };
