// Fitness is copied, by core (services/core/src/carry/fitness.ts), with a planned route and what's still to come. This only
// asks, says how it's going, and quietens the older one (../hush.ts).
import { notYet } from '@inflite/server';
import type { Mover } from '../moving.ts';

/** Everything that brings a ride, stopped while they're copied: one that came to both sides meanwhile would be two. */
export const STOPS = ['gen1-fitness', 'strava', 'garmin', 'wahoo', 'apple-health'] as const;
/** What the older one goes on telling them unless it's asked not to: today's session, from the plan as it was there. */
export const TOLD = { fitness: { morning: false } } as const;
export const fitness: Mover = { parts: [{ id: 'activities', name: 'Activities' }, { id: 'files', name: 'Files' }, { id: 'plan', name: 'Plan and numbers' }, { id: 'route', name: 'Planned route' }, { id: 'outings', name: 'Outings' }], name: 'training', go: notYet, back: notYet };
