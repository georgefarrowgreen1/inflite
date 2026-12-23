// How far someone's read, that they're looking, and that they're typing, which is written nowhere.
import { notYet } from '@inflite/server';
import type { Views } from './env.ts';

export const readViews: Views<'chat.read' | 'chat.here' | 'chat.mine'> = { 'chat.read': notYet, 'chat.here': notYet, 'chat.mine': notYet };
