// Asking a sender to stop. Only ever in a way the message itself gives, from a sender that's proved, and only when it's
// pressed: anything less certain is a page for the person to open themselves.
import type { AnswerOf } from '@inflite/contract';
import { notYet, type Handlers } from '@inflite/server';
import type { Env, Row } from './env.ts';

export type MailStop = AnswerOf<'mail.unsubscribe'>['stop'];
/** How a message says to stop, as it's kept with it (`messages.stop`). `list`: its List-Id, or its sender. `url`: for press and page. */
export interface Way { way: MailStop['way']; list: string; to: string; subject?: string; url?: string }
/** What a message's own headers say, and whether its sender is proved. */
export interface Asked { unsubscribe: string | null; post: string | null; list: string | null; from: string; proved: boolean }
/** The best way there is. Null: none that's safe to offer. */
export function wayOf(_a: Asked): Way | null { return null; }
/** What to offer for a message, and how asking has gone. Null when there's nothing to offer. */
export async function stopFor(_env: Env, _account: string, _m: Row): Promise<MailStop | null> { return null; }
/** Every ten minutes: one that's had no answer for a day didn't work. */
export async function unanswered(_env: Env, _now: number): Promise<void> {}

export const stopViews: Pick<Handlers<'mail', Env>, 'mail.unsubscribe' | 'mail.stopping' | 'mail.stopped'> = { 'mail.unsubscribe': notYet, 'mail.stopping': notYet, 'mail.stopped': notYet };
