// What Fitness asks InFlite for. This is the only file of it that names a route, so that a change to one is a change here.
import { useHome, type Home } from '../../parts/rooms.tsx';

/** Where their Fitness lives: here, or still in the older InFlite. */
export const useFitnessHome = (): Home => useHome('fitness.get');
