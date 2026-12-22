// Fitness is copied, by core (services/core/src/carry/fitness.ts), with a planned route and what's still to come. This only
// asks, says how it's going, and quietens the older one (../hush.ts).
import { notYet } from '@inflite/server';
import type { Mover } from '../moving.ts';

export const fitness: Mover = { parts: [{ id: 'gen1-fitness', name: 'Fitness' }], go: notYet, back: notYet };
