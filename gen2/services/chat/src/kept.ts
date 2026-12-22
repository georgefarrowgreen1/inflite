// What a device keeps here sealed to its own person: keys they trust, groups' lists, drafts.
import { notYet } from '@inflite/server';
import type { Views } from './env.ts';

export const keptViews: Views<'chat.keep'> = { 'chat.keep': notYet };
