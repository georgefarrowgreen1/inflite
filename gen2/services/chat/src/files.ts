// Files, sealed before they're sent up, and those to be seen once.
import { notYet } from '@inflite/server';
import type { Views } from './env.ts';

export const fileViews: Views<'chat.file.put' | 'chat.file.get' | 'chat.file.once'> = { 'chat.file.put': notYet, 'chat.file.get': notYet, 'chat.file.once': notYet };
