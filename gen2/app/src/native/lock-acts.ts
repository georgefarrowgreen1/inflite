// The one way in that's said where something locked would have been, on whichever page that is: the app asks for their face, and everything's said again with it in.
import type { Does } from './made.ts';
import { openLock } from '../native.ts';
import { AREAS } from './locks.ts';
import { tried } from './wires.tsx';

export const opensLocks: Does = Object.fromEntries(AREAS.map((a) => [`lock:${a}`, () => tried(() => openLock(a))]));
