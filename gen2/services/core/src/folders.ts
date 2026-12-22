// Folders inside folders: never one inside itself, never too deep, and one removed with all that's in it.
import { notYet } from '@inflite/server';
import type { Ctx } from './env.ts';
import type { Done, Row, Why } from './store.ts';

/** How deep folders go. */
export const DEEP = 16;
/** Refuses a folder that would be inside itself, or too deep, and gives what checks it again in the same batch. */
export async function fits(_c: Ctx, _was: Row, _now: Row): Promise<D1PreparedStatement[]> { return []; }
/** Removes a folder and everything in it, all at one time. */
export async function removeAll(_c: Ctx, _was: Row, _because: Why): Promise<Done & { count: number }> { return notYet(); }
