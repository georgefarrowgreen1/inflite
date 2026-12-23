// The owner's side: signing in with their own passkey when nothing else answers, and saying what's happening.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

/** What only InFlite's front door may ask. */
export const inside: Handlers<'status', Env> = { 'status.owners': notYet };
