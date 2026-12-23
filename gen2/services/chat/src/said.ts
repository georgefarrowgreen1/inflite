// Saying something, changing it, taking it back, and deleting it for oneself.
import { notYet } from '@inflite/server';
import type { Views } from './env.ts';

export const saidViews: Views<'chat.say' | 'chat.edit' | 'chat.back' | 'chat.hide'> = { 'chat.say': notYet, 'chat.edit': notYet, 'chat.back': notYet, 'chat.hide': notYet };
