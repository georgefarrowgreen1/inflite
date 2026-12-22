// Weather's places, copied by core (services/core/src/carry/weather.ts), and what it tells people, once they say so.
import { notYet } from '@inflite/server';
import type { Mover } from '../moving.ts';

export const weather: Mover = { parts: [{ id: 'places', name: 'Places' }], go: notYet, back: notYet };
