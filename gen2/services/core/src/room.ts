// How much room someone's files take, and how much they have.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

/** Bytes for each person. The setting is in GB, and 1 without it. */
export const roomIn = (env: Env) => { const n = Number(env.ROOM_GB ?? 1); return Math.round((Number.isFinite(n) && n > 0 ? n : 1) * 1024 ** 3); };
export const roomViews: Pick<Handlers<'core', Env>, 'files.room'> = { 'files.room': notYet };
