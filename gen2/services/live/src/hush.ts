// What the first generation tells people, turned off as each area moves here and back on if it goes back, so that nobody
// is told twice. What was on is written down once, in `moves.was`, before anything there is changed.
import type { Actor } from '@inflite/contract';
import { notYet } from '@inflite/server';
import type { Deps, Env } from './types.ts';

/** An area that has something to quieten. Reminders aren't here: the diary does them one at a time. */
export type Loud = 'weather' | 'money' | 'mail' | 'chat' | 'fitness' | 'morning';
/** Turns off what's said there about an area. False: it couldn't be done yet, or nothing here would tell them instead, so ask again. */
export async function quietOlder(_env: Env, _d: Deps, _actor: Actor, _area: Loud): Promise<boolean> { return notYet(); }
/** Puts back what was on. False: ask again. */
export async function wakeOlder(_env: Env, _d: Deps, _actor: Actor, _area: Loud): Promise<boolean> { return notYet(); }
