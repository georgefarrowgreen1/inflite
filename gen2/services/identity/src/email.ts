// Changing the address someone signs in and is written to by: a code goes to the new one, and the old one is told, with a
// way back for seven days. And how anyone here may be reached.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export const email: Pick<Handlers<'identity', Env>, 'email.change' | 'email.confirm' | 'email.cancel' | 'email.undo' | 'identity.reach'> = { 'email.change': notYet, 'email.confirm': notYet, 'email.cancel': notYet, 'email.undo': notYet, 'identity.reach': notYet };
