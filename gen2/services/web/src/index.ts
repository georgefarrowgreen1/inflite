// The front door as a Worker. Everything it does is in modules that don't need a Worker to run, so tests can use them.
import * as library from '@cloudflare/workers-oauth-provider';
import { provider, type OAuth } from './apps.ts';
import { itself, say, send } from './calls.ts';
import { sweep } from './across.ts';
import { check } from './checkup.ts';
import type { Env } from './env.ts';
import { front, world } from './router.ts';

const NOWHERE = { waitUntil(p: Promise<unknown>) { p.catch(() => {}); } };
const made = new Map<string, OAuth>();
const oauthFor = (own: string) => {
  let o = made.get(own); if (!o) { if (made.size > 4) made.clear(); made.set(own, o = provider(library, own, async (env, grant) => !!(await send(world(env, NOWHERE, own, null), 'actor.resolve', null, { body: { token: grant } })).actor)); } return o;
};
export default {
  fetch: (r, env, ctx) => front(r, env, ctx, oauthFor),
  async scheduled(at, env, ctx) {
    const own = env.ORIGIN ?? 'https://2.inflite.ai', o = oauthFor(own);
    if (at.cron === '*/10 * * * *') {
      // (what identity has to say at a time of its own goes out with the answer, as with any call. The two don't wait for each other)
      await Promise.all([send(world(env, ctx, own, o), 'identity.due', itself('acc_inflite')).catch((e: unknown) => say('due', { code: (e as { code?: string }).code ?? 'broken' })), check(world(env, ctx, own, o)).catch((e: unknown) => say('check', { code: (e as { code?: string }).code ?? 'broken' }))]); return;
    }
    // (each by itself: one that can't doesn't stop the other)
    const [gone] = await Promise.allSettled([sweep(world(env, ctx, own, o)), env.OAUTH_KV ? o.tidy(env) : null]);
    if (gone.status === 'rejected') say('sweep', { code: (gone.reason as { code?: string }).code ?? 'broken' }); else if (gone.value.removed || gone.value.failed) say('sweep', { ...gone.value });
  },
} satisfies ExportedHandler<Env>;
