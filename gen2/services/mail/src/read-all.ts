// Many conversations at once: marked as read, or removed for good from the Bin or Spam. Each goes by a time given, so that
// what's come since is left alone.
import type { AnswerOf } from '@inflite/contract';
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

/** How much is unread among people's and among updates, and who the newest updates are from. Undefined when it isn't worth saying. */
export async function splitOf(_env: Env, _account: string): Promise<AnswerOf<'mail.list'>['split']> { return undefined; }

export const readAllViews: Pick<Handlers<'mail', Env>, 'mail.read' | 'mail.empty' | 'mail.erase'> = { 'mail.read': notYet, 'mail.empty': notYet, 'mail.erase': notYet };
