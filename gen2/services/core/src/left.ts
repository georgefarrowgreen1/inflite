// Where something from the first generation is now, by the name it had there: for a link in an old message, and for what's
// left on a device. Someone else's is answered as if there were no such thing.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export const leftViews: Pick<Handlers<'core', Env>, 'left.find'> = { 'left.find': notYet };
