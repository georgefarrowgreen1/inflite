// Moving the owner's mail here from the first generation. Nothing outside this folder knows how it's kept there, and only
// ./back.ts will ever write to it. Live asks for each step (`mail.cross`), so its `MOVES` is the one switch; but once
// the mailbox has moved, what's still arriving there is fetched from here whatever that says, or mail would be lost.
import type { Actor } from '@inflite/contract';
import { notYet, type Handlers } from '@inflite/server';
import { hasGen1 } from '../gen1box.ts';
import type { Env } from '../env.ts';

export type State = 'copying' | 'copied' | 'switching' | 'on' | 'going back' | 'back';
/** A row of `crossings`. Times are as the clock has them; what each is for is with the table. */
export interface Crossed { account: string; area: string; state: State; counted: string | null; stamp: string | null; error: string | null; tries: number; started: number; looked: number; switched: number | null; direct: number | null; old: number | null; quiet: number | null; spare: number; asked: number | null; told: number }
export const crossedOf = (db: D1Database, account: string) => db.prepare("SELECT * FROM crossings WHERE account = ?1 AND area = 'mail'").bind(account).first<Crossed>();
/** The first generation's Mail as it's kept. Null where there's none to read. */
export const olderOf = (env: Env) => env.OLD_DB && env.OLD_MAIL ? { db: env.OLD_DB, files: env.OLD_MAIL } : null;

const HERE = new Set<State>(['switching', 'on', 'going back']);
/** Whether someone's older mail is shown from there, beside what's here. Not once it has moved. */
export async function usesGen1(env: Env, a: Actor): Promise<boolean> { if (!hasGen1(env, a)) return false; const c = await crossedOf(env.DB, a.account); return !c || !HERE.has(c.state); }

/** Each minute: a switch, or going back, that was cut short is finished. */
export async function carriedOn(_env: Env, _now: number): Promise<void> {}
/** Each minute, once a mailbox has moved: what still comes by the old way is brought here. */
export async function stragglers(_env: Env, _now: number): Promise<void> {}
/** Every ten minutes: what a finished copy no longer needs is let go of. */
export async function cleared(_env: Env, _now: number): Promise<void> {}
/** Every ten minutes, after going back: whether the first generation has read in what it was given. */
export async function reread(_env: Env, _now: number): Promise<void> {}

export const crossViews: Pick<Handlers<'mail', Env>, 'mail.crossing' | 'mail.cross' | 'mail.crossed'> = { 'mail.crossing': notYet, 'mail.cross': notYet, 'mail.crossed': notYet };
