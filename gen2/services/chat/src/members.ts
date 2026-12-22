// Groups: made, named, added to, left, and what fades in a chat. A group's own list goes up by one with every change.
import { notYet } from '@inflite/server';
import type { Views } from './env.ts';

export const memberViews: Views<'chat.group' | 'chat.change' | 'chat.add' | 'chat.out' | 'chat.end' | 'chat.fade'> = { 'chat.group': notYet, 'chat.change': notYet, 'chat.add': notYet, 'chat.out': notYet, 'chat.end': notYet, 'chat.fade': notYet };
