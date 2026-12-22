// What may reach someone's devices, and when. Whoever sends a notice says what kind it is; whether it comes now, waits
// until quiet hours or a ride are over, or doesn't come, is decided here and nowhere else.
import type { Actor, NoticeKind } from '@inflite/contract';
import { keep, notYet, reveal, type Handlers } from '@inflite/server';
import { enqueue } from './tell.ts';
import type { Deps, Env, Note } from './types.ts';

/** What someone has chosen, and whether they're out. `riding`: until when at the latest. */
export interface Them { zone: string; quiet: string | null; off: NoticeKind[]; ride: 'all' | 'apps' | 'none' | null; riding: number | null }
export type Judged = 'go' | 'drop' | { why: 'quiet' | 'ride'; until: number };
/** Sends a note to someone's devices, from inside live. */
export async function tell(env: Env, d: Deps, account: string, note: Pick<Note, 'title' | 'body' | 'url' | 'tag'>, how: Pick<Note, 'kind' | 'urgent' | 'until'>): Promise<void> { await enqueue(env, [{ body: { do: 'push', account, note: { ...note, ...how }, at: d.now() } }]); }
/** Whether a note goes now. */
export function judge(_note: Pick<Note, 'kind' | 'urgent' | 'until'>, _them: Them, _now: number): Judged { return 'go'; }
/** The timer `held`: judges what's waiting again, and says when to look next. */
export async function release(_env: Env, _d: Deps, _account: string): Promise<number | null> { return null; }
/** Until when an ordinary notice of this kind would wait, or null if it would go. */
export async function holds(_env: Env, _d: Deps, _account: string, _kind: NoticeKind): Promise<number | null> { return null; }
/** Lets go of notices still waiting that aren't so any more. */
export async function drop(_env: Env, _account: string, _tags: string[]): Promise<void> { /* 2.1's notices */ }
/** Quiet hours and rides as they'd chosen them in the first generation, where they haven't here. True once that's done for good. */
export async function bringChoices(_env: Env, _d: Deps, _actor: Actor): Promise<boolean> { return false; }
/** A note as `missed` keeps it: locked, since it's someone's words. */
export const keepNote = (env: Env, account: string, n: Note) => keep(env.KEEP_KEY, 'note', account, JSON.stringify(n));
export const openNote = async (env: Env, account: string, kept: string) => JSON.parse(await reveal(env.KEEP_KEY, 'note', account, kept)) as Note;

export const noticeViews = (_d: Deps): Pick<Handlers<'live', Env>, 'push.list' | 'push.test' | 'push.seen'> => ({ 'push.list': notYet, 'push.test': notYet, 'push.seen': notYet });
