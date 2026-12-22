// The plan, made here: 14 days ahead, or to the end of a programme. The first week is firm. What a person did stands.
import { notYet, type Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';

/** Makes the plan again from `today`, and writes only what's different. */
export async function replan(_c: Ctx, _today: string): Promise<{ changed: string | null }> { return notYet(); }
export const planViews: Pick<Handlers<'core', Env>, 'plan.get' | 'plan.preview'> = { 'plan.get': notYet, 'plan.preview': notYet };
