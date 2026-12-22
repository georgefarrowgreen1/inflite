// Whose mail is still only in the first generation's Mail, which is one mailbox, for one person.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export const olderViews: Pick<Handlers<'mail', Env>, 'mail.stands'> = { 'mail.stands': notYet };
