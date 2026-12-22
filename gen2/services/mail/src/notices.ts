// Emails InFlite sends about someone's account, to an address of theirs elsewhere: a code, a way back, what's about to
// go. All of the words are here; whoever asks says only which it is, and what goes in it.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

/** Where a link in one leads: InFlite itself, and never an address that came with what was asked. */
export const linkTo = (env: Pick<Env, 'ORIGIN'>, path: string) => new URL(path, env.ORIGIN ?? 'https://2.inflite.ai').href;
export const noticeViews: Pick<Handlers<'mail', Env>, 'mail.notice' | 'mail.health'> = { 'mail.notice': notYet, 'mail.health': notYet };
