// "This isn't right": something found in a message goes, from Day too, and isn't looked for again from that sender.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export const wrongViews: Pick<Handlers<'mail', Env>, 'mail.wrong'> = { 'mail.wrong': notYet };
