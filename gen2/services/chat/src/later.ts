// What's to be said later: locked now, said by the clock.
import { notYet } from '@inflite/server';
import type { Views } from './env.ts';

export const laterViews: Views<'chat.later.put' | 'chat.later.drop'> = { 'chat.later.put': notYet, 'chat.later.drop': notYet };
