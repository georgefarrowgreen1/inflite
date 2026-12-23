// The first generation's Weather places in words, and which of them are news to whoever's here. Nothing here reads anything.
import type { Spot } from '../../left/places.ts';
import { near } from '../sky.ts';
import { listOf } from '../words.ts';

/** "Leeds, Lisbon and Girona"; the first five of more than six. */
export const placesSaid = (names: string[]) => listOf(names.length > 6 ? [...names.slice(0, 5), `${names.length - 5} more`] : names);
/** Without those they have already. */
export const newTo = (all: Spot[], has: { lat: number; lon: number }[]) => all.filter((s) => !has.some((h) => near(s, h)));
