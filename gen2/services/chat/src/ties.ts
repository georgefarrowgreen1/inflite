// What core has still to hear of: who's friends, and who has blocked whom.
import { notYet } from '@inflite/server';
import type { Views } from './env.ts';

export const tieViews: Views<'chat.ties' | 'chat.ties.told'> = { 'chat.ties': notYet, 'chat.ties.told': notYet };
