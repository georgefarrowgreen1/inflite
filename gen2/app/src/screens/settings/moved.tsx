// Moved from the older InFlite: one block for each thing that moves, whatever moves later. Its words are in ../../parts/moved.ts.
import type { Section, Told } from '../settings.tsx';

export const Moved: Section | null = null;
/** For its row in Settings. How it stands: 'Ready to move'. Null until it's known that there's something to move, as most people never have a row. */
export const useMoved = (_on: boolean): Told => null;
