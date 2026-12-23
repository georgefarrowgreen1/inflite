// Bikes and shoes, and how far they've been.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';

export const gearViews: Pick<Handlers<'core', Env>, 'gear.list' | 'gear.set' | 'gear.remove'> = { 'gear.list': notYet, 'gear.set': notYet, 'gear.remove': notYet };
