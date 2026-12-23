// Astra is copied, by core (services/core/src/carry/astra.ts). What only a device has is brought by the app itself.
import { notYet } from '@inflite/server';
import type { Mover } from '../moving.ts';

export const astra: Mover = { parts: [{ id: 'astra', name: 'Astra' }], go: notYet, back: notYet };
