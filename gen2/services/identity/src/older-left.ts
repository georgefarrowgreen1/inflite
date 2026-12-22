// What identity itself still needs the first generation for, and everyone whose things may still be there. Asked by the front
// door, which asks the rest of everybody's parts (packages/contract/src/older.ts).
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export const olderLeft: Pick<Handlers<'identity', Env>, 'identity.older'> = { 'identity.older': notYet };
