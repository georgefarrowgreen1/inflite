// Everything of someone's, to give them or to delete.
import { notYet } from '@inflite/server';
import type { Views } from './env.ts';

export const accountViews: Views<'chat.export' | 'chat.remove'> = { 'chat.export': notYet, 'chat.remove': notYet };
