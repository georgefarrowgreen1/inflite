// What Fitness's copy asks of the files beside it, in one place, so that a test can stand in for any of them.
import { replan } from '../fitness/plan.ts';
import { bringOutings, readOutings } from './outings.ts';
import { backRoute, bringRoute, checkRoute, laterRoute, readRoute } from './route.ts';

// (each by name: these files come round to each other, and whichever is read first, its functions are there and nothing else is yet)
export const hands = { route: { readRoute, checkRoute, bringRoute, laterRoute, backRoute }, outings: { readOutings, bringOutings }, replan };
