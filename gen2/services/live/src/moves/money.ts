// Investments. They're here already, through a connector, as the diary's are: what changes is where they live, and who
// says when a price is reached.
import { notYet } from '@inflite/server';
import type { Mover } from '../moving.ts';

export const money: Mover = { parts: [{ id: 'gen1-markets', name: 'Investments' }], name: 'investments', go: notYet, back: notYet };
