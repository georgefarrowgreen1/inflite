// The morning summary, brought here from the first generation by a tap and never by itself: Today's, Weather's and
// Fitness's go quiet there together, since turning off Today's alone starts the other two.
import { notYet, type Handlers } from '@inflite/server';
import type { Deps, Env } from '../types.ts';

export const morningViews = (_d: Deps): Pick<Handlers<'live', Env>, 'notices.older' | 'morning.bring' | 'morning.leave'> => ({ 'notices.older': notYet, 'morning.bring': notYet, 'morning.leave': notYet });
