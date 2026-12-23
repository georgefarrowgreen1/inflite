// Blocking. Nobody's told, and nothing they say or are sent gives it away.
import { notYet } from '@inflite/server';
import type { Views } from './env.ts';

export const blockViews: Views<'chat.blocks' | 'chat.block' | 'chat.unblock'> = { 'chat.blocks': notYet, 'chat.block': notYet, 'chat.unblock': notYet };
