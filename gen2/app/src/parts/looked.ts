// What a page outside Fitness knows of it. It asks as somebody who's only looking, and goes by whichever is newer: what it's told, or what
// this device had from Fitness itself. The two are kept apart, being asked differently, and say the same of whoever's Fitness is here.
import type { Fitness } from '@inflite/contract';
import { useHad, useRoute, type Read } from '../data.ts'; import { LOOK } from './home.ts';

export function useLooked(on: boolean, fresh: number): Read<Fitness> {
  // (what's here is looked for first, so that with no connection it's known before the asking has failed)
  const had = useHad('fitness.get', on ? {} : null), told = useRoute('fitness.get', on ? LOOK : null, { fresh });
  return had.data && (!told.data || had.at > told.at) ? { ...told, data: had.data, at: had.at, waiting: false } : told;
}
