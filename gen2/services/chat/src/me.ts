// Someone in Chat: the name they go by, their key, and what they let others see.
import { notYet } from '@inflite/server';
import type { Views } from './env.ts';

export const meViews: Views<'chat.start' | 'chat.set' | 'chat.enter'> = { 'chat.start': notYet, 'chat.set': notYet, 'chat.enter': notYet };
