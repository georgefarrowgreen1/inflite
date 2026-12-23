// How the route planner is: whether InFlite's own router answers at all.
import type { AnswerOf } from '@inflite/contract';
import { iso, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';

const WAIT = 3000, WHAT = 'Planning routes';
/** It's asked for a way between two places in the sea, which it refuses before it wakes what plans: asked every few minutes, that would never
 *  sleep. So this finds the router gone, and not a way that can't be planned. Where there's no router, as in practice, nothing's wrong. */
export async function healthy(env: Env, now: number): Promise<AnswerOf<'routes.health'>> {
  if (!env.ROUTER) return { ok: true, numbers: [] };
  let up = false; try { const r = await env.ROUTER.fetch(new Request('https://routing.internal/route', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ mode: 'pins', profile: 'road-paved', lonlats: '0,0|1,1' }).toString(), signal: AbortSignal.timeout(WAIT) })); r.body?.cancel().catch(() => {}); up = r.status < 500; } catch { /* it isn't answering */ }
  return { ok: up, numbers: [], jobs: up ? [] : [{ name: WHAT, at: iso(now), ok: false, say: 'The route planner isn’t answering.' }] };
}
export const healthViews: Pick<Handlers<'routes', Env>, 'routes.health'> = { 'routes.health': (c) => healthy(c.env, +c.now) };
