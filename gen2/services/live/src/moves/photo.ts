// Someone's photo, copied by core (services/core/src/carry/photo.ts).
import { notYet } from '@inflite/server';
import type { Mover } from '../moving.ts';

export const photo: Mover = { parts: [{ id: 'photo', name: 'Your photo' }], go: notYet, back: notYet };
