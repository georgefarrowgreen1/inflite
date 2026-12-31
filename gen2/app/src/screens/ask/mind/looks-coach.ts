// The coach: what Ask can look up, work out and lay out about their training. The figures, the limits and the reasons are InFlite's own; how it's
// said is up to whoever's talking. Each is in a file of its own beside this one, and what they share is in ./coach-reads.ts.
import { looking_back } from './coach-back.ts';
import { life_in_the_way } from './coach-life.ts';
import { make_plan } from './coach-plan.ts';
import { read_season, read_training } from './coach-read.ts';
import { after_ride, read_activity } from './coach-ride.ts';
import { make_session } from './coach-session.ts';
import { swap_days } from './coach-swap.ts';
import type { Look } from './types.ts';

export const COACH: readonly Look[] = [read_training, read_season, read_activity, life_in_the_way, after_ride, make_plan, make_session, looking_back, swap_days];
/** What to say, word for word, to somebody who should get help now: looked at before anything's made of what they typed. Null when nothing calls for it. */
export { CARE, helpNow } from './coach-care.ts';
/** For InFlite to offer by itself: today and tomorrow the other way round, or null. */
export { worthSwapping } from './coach-swap.ts';
