// A message exactly as it came, to keep: always as a download, and never shown.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export const originalViews: Pick<Handlers<'mail', Env>, 'mail.original'> = { 'mail.original': notYet };
