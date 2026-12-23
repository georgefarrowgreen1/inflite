// Who mail comes from: where each sender's belongs, whether their pictures show, and whom this person writes to.
import type { AnswerOf } from '@inflite/contract';
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export type About = NonNullable<AnswerOf<'mail.thread'>['about']>;
/** Who a conversation is from, and what's been decided about them. Null when nobody but this person has written in it. */
export async function aboutOf(_env: Env, _account: string, _thread: string): Promise<About | null> { return null; }

export const senderViews: Pick<Handlers<'mail', Env>, 'mail.sender' | 'mail.known'> = { 'mail.sender': notYet, 'mail.known': notYet };
