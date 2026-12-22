// Back in with no passkey, no recovery key and nobody to ask: a code to an address that was proved, or a link from whoever
// runs InFlite. They're told when one's made, not when it's used, and what they're sent can stop it.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export const back: Pick<Handlers<'identity', Env>, 'signin.code' | 'signin.back' | 'signin.stop' | 'identity.help'> = { 'signin.code': notYet, 'signin.back': notYet, 'signin.stop': notYet, 'identity.help': notYet };
