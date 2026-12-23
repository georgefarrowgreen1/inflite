// A connected mailbox kept in step: what's read and archived here waits in `marks` until it's done there too, and what's
// done there is done here. What's done here wins, and Later, Spam and the Bin stay in InFlite.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

/** What's just been done to some conversations, as a mailbox would know it. */
export interface Wish { unread?: boolean; box?: 'inbox' | 'archive' }
/** Writes down what their mailboxes have to be told, for the batch that makes the change here. Nothing for a mailbox that isn't kept in step. */
export function wishes(_db: D1Database, _account: string, _threads: string[], _wish: Wish, _now: number): D1PreparedStatement[] { return []; }
/** Asks live to tell them, one job for each mailbox, a little later so that a quick Undo costs nothing. */
export async function wished(_env: Env, _account: string): Promise<void> {}
/** Every ten minutes: any still waiting after an hour are asked for again. */
export async function unsaid(_env: Env, _now: number): Promise<void> {}

export const markViews: Pick<Handlers<'mail', Env>, 'mail.marks' | 'mail.marked' | 'mail.seen'> = { 'mail.marks': notYet, 'mail.marked': notYet, 'mail.seen': notYet };
