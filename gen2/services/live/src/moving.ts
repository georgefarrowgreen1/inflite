// Moving someone here from the first generation, an area at a time: the one machine every area uses, in their own object,
// and the only writer of `moves`. `MOVES` is the one switch: "diary:owner,files:ask,weather:all" offers an area to the
// owner, to everyone, or to everyone and does it by itself when they next open InFlite. Without it nothing is offered,
// and nothing here does anything.
import type { Actor, AnswerOf, MoveId } from '@inflite/contract';
import { notYet, type Handlers } from '@inflite/server';
import { chat } from './moves/chat.ts';
import { diary } from './moves/diary.ts';
import { files } from './moves/files.ts';
import { photo } from './moves/photo.ts';
import { weather } from './moves/weather.ts';
import type { Deps, Env } from './types.ts';

export type Move = AnswerOf<'moves.list'>['moves'][number];
/** A row of `moves`. `was` is JSON: what's needed to carry on, or to go back. */
export interface MoveRow { account: string; area: string; part: string; state: 'waiting' | 'moving' | 'moved' | 'returning' | 'back' | 'stuck'; step: string; there: number | null; here: number | null; late: number; held: number; left: number; note: string | null; was: string; started: number; done: number | null }
/** What the machine has to work with: one account's object, from outside it. */
export interface Hands { env: Env; d: Deps; account: string }
/** Where a step got to, to be written down, and the seconds until the next. Null: not until something asks. */
export type Went = Partial<Pick<MoveRow, 'state' | 'step' | 'there' | 'here' | 'late' | 'held' | 'left' | 'note' | 'was'>> & { again: number | null };
/** One area's own steps. Each may be stopped anywhere, and may be done twice. */
export interface Mover { /** in the order they move */ parts: readonly { id: string; name: string }[]; go(h: Hands, actor: Actor, row: MoveRow): Promise<Went>; back(h: Hands, actor: Actor, row: MoveRow): Promise<Went> }
export const movers: Partial<Record<MoveId, Mover>> = { diary, files, photo, weather, chat };

/** Whom an area may move for. Null: nobody. */
export function allows(env: Pick<Env, 'MOVES'>, area: MoveId): 'owner' | 'ask' | 'all' | null {
  for (const one of (env.MOVES ?? '').split(',')) { const [a, who] = one.trim().split(':'); if (a === area) return who === 'owner' || who === 'ask' || who === 'all' ? who : null; } return null;
}
/** (a guest has chats and nothing else to move) */
export const mayMove = (env: Pick<Env, 'MOVES'>, area: MoveId, actor: Pick<Actor, 'role'>) => { const who = allows(env, area); return who !== null && (who !== 'owner' || actor.role === 'owner') && (area === 'chat' || actor.role !== 'guest'); };

/* ---- in the account's object ---- */
export interface Asked { quiet?: true; without?: boolean; step?: 'copy' | 'switch' | 'again' | 'spare'; anyway?: true }
/** The timer `move:<area>`: does the next of it, and says when to look again. One for an area this version doesn't know is let go. */
export async function moveOn(_h: Hands, _area: string): Promise<number | null> { return null; }
export async function start(_h: Hands, _actor: Actor, _area: MoveId, _asked: Asked): Promise<Move> { return notYet(); }
export async function answer(_h: Hands, _actor: Actor, _area: MoveId, _part: string, _gone: 'keep' | 'remove'): Promise<Move> { return notYet(); }
export async function goBack(_h: Hands, _actor: Actor, _area: MoveId): Promise<Move> { return notYet(); }

export const moveViews = (_d: Deps): Pick<Handlers<'live', Env>, 'moves.list' | 'moves.start' | 'moves.answer' | 'moves.back' | 'moves.run'> => ({ 'moves.list': notYet, 'moves.start': notYet, 'moves.answer': notYet, 'moves.back': notYet, 'moves.run': notYet });
