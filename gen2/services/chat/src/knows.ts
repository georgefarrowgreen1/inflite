// Whose photo someone may see: one piece of SQL, for one person and for the list of them.
import { notYet } from '@inflite/server';
import type { Views } from './env.ts';

export const knowViews: Views<'chat.knows' | 'chat.known'> = { 'chat.knows': notYet, 'chat.known': notYet };
