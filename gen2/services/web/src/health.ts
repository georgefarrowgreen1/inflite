// One public question: is each part of InFlite working? States and a version, and nothing of anyone's. The status page asks it.
import { notYet } from '@inflite/server';
import type { Special } from './env.ts';

export const health: Special = { health: () => notYet() };
