// What the first generation left unsent on someone's device: sent on to it as them, and how that went on each device, in
// numbers. And which of our addresses someone is sent back to by a service they've signed in to.
import { notYet, type Handlers } from '@inflite/server';
import type { Deps, Env } from './types.ts';

const HERE = 'https://2.inflite.ai';
/** The address they left from, when it's one of ours; otherwise the one there's always been. What asked is only ever compared, never believed. */
export function homeOf(env: Pick<Env, 'ORIGIN' | 'ORIGINS'>, origin: string): string { return (env.ORIGINS ?? '').split(',').some((o) => o.trim() === origin && origin !== '') ? origin : env.ORIGIN ?? HERE; }

export const leftViews = (_d: Deps): Pick<Handlers<'live', Env>, 'left.send' | 'left.seen'> => ({ 'left.send': notYet, 'left.seen': notYet });
