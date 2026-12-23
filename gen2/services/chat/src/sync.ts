// What a device asks to be right again: what's changed since, or all of it. A page never parts one thing.
import { notYet } from '@inflite/server';
import type { Views } from './env.ts';

export const syncViews: Views<'chat.sync' | 'chat.older'> = { 'chat.sync': notYet, 'chat.older': notYet };
