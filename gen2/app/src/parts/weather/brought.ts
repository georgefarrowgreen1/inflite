// The first generation's Weather places in words, and which of them are news to whoever's here. Nothing here reads anything.
import { spotsIn, type Spot } from '../../left/spots.ts';
import { near } from '../sky.ts';
import { listOf } from '../words.ts';

/** "Leeds, Lisbon and Girona"; the first five of more than six. */
export const placesSaid = (names: string[]) => listOf(names.length > 6 ? [...names.slice(0, 5), `${names.length - 5} more`] : names);
/** All there are on this device: home, its own, and what the older Weather kept. None is ever left out, as what's offered is what goes from here. */
export const allOf = (here: { home: Spot | null; places: Spot[] }, old?: Spot[] | null) => spotsIn([here.home, ...here.places, ...old ?? []], Infinity);
/** Without those they have already. */
export const newTo = (all: Spot[], has: { lat: number; lon: number }[]) => all.filter((s) => !has.some((h) => near(s, h)));
