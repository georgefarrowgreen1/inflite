// The first generation as a whole: whether it's joined to this InFlite at all, and bringing across the people in it.
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

/** How long the answer is believed: opening or stopping it is felt everywhere within this. */
const KEPT = 10e3;
const known = new WeakMap<D1Database, { at: number; shut: boolean }>();
/** What everything here is given. Once the owner has stopped the first generation (`settings.first`), it's as if it had never been bound: every use of it already copes with that. */
export async function joined(env: Env, now = Date.now()): Promise<Env> {
  if (!env.GEN1) return env; let k = known.get(env.DB);
  // (it can't be read: what it last said, or that it's joined, as it is until somebody says otherwise. That isn't kept, so it's asked again next time)
  if (!k || now - k.at >= KEPT) { const v = await env.DB.prepare("SELECT v FROM settings WHERE k = 'first'").first<string>('v').catch(() => undefined); if (v !== undefined) known.set(env.DB, k = { at: now, shut: v === 'shut' }); }
  return k?.shut ? { ...env, GEN1: undefined } : env;
}
/** It's just been changed, so it's read again. */
export const rejoined = (env: Env) => { known.delete(env.DB); };

export const first: Pick<Handlers<'identity', Env>, 'first.bring' | 'identity.join'> = { 'first.bring': notYet, 'identity.join': notYet };
