// What someone keeps at the top of their Library: theirs alone, even for something shared.
import type { Actor, Brief } from '@inflite/contract';
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

export async function pinned(_env: Env, _actor: Actor): Promise<Brief[]> { return []; }
export const pinViews: Pick<Handlers<'core', Env>, 'items.pin'> = { 'items.pin': notYet };
