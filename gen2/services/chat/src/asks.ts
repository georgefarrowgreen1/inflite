// Asking someone to chat, and links that ask for you. Being blocked, told no and not being there all look the same.
import { notYet } from '@inflite/server';
import type { Views } from './env.ts';

export const askViews: Views<'chat.find' | 'chat.ask' | 'chat.answer' | 'chat.unask' | 'chat.link' | 'chat.link.read' | 'chat.pair'> = { 'chat.find': notYet, 'chat.ask': notYet, 'chat.answer': notYet, 'chat.unask': notYet, 'chat.link': notYet, 'chat.link.read': notYet, 'chat.pair': notYet };
