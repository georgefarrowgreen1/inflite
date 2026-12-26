// The front door as a Worker. Everything it does is in modules that don't need a Worker to run, so tests can use them.
import * as library from '@cloudflare/workers-oauth-provider';
import { provider, ranOut, standsBy, type OAuth } from './apps.ts';
import { itself, post, say, send } from './calls.ts';
import { sweep, ties } from './across.ts';
import { check } from './checkup.ts';
import type { Env } from './env.ts';
import { keepOlder } from './older.ts';
import { jobsDue } from './jobs.ts';
import { handOver } from './owners.ts';
import { front, world } from './router.ts';

const NOWHERE = { waitUntil(p: Promise<unknown>) { p.catch(() => {}); } };
const made = new Map<string, OAuth>();
const oauthFor = (own: string) => {
  let o = made.get(own); if (!o) { if (made.size > 4) made.clear(); made.set(own, o = provider(library, own, async (env, grant) => standsBy((await send(world(env, NOWHERE, own, null), 'actor.resolve', null, { body: { token: grant } })).actor))); } return o;
};
export default {
  fetch: (r, env, ctx) => front(r, env, ctx, oauthFor),
  async scheduled(at, env, ctx) {
    const own = env.ORIGIN ?? 'https://inflite.ai', o = oauthFor(own);
    // (what identity has to say at a time of its own goes out with the answer, as with any call, and its letters after it)
    if (at.cron === '*/10 * * * *') {
      const w = world(env, ctx, own, o), now = async (what: string, go: () => Promise<unknown>) => { try { await go(); } catch (e) { say(what, { code: (e as { code?: string }).code ?? 'broken' }); } };
      // (what identity has to say at a time of its own goes out with the answer, as with any call. None of them waits for another. What was still only in the first generation is kept for the tools, which take an old answer for a bad one)
      await Promise.all([now('due', async () => { for (const l of (await send(w, 'identity.due', itself('acc_inflite'))).letters ?? []) post(w, l); }), now('check', () => check(w)), now('ties', () => ties(w)), now('older', () => keepOlder(w)), now('weather', () => send(w, 'weather.ahead', itself('acc_inflite'))), now('jobs', () => jobsDue(w))]); return;
    }
    // (each by itself: one that can't doesn't stop the other)
    const [gone, apps] = await Promise.allSettled([sweep(world(env, ctx, own, o)), env.OAUTH_KV ? o.tidy(env).then(() => ranOut(world(env, ctx, own, o))) : null, handOver(world(env, ctx, own, o))]);
    if (apps.status === 'rejected') say('apps weren’t tidied', { code: (apps.reason as { code?: string }).code ?? 'broken' });
    if (gone.status === 'rejected') say('sweep', { code: (gone.reason as { code?: string }).code ?? 'broken' }); else if (gone.value.removed || gone.value.failed) say('sweep', { ...gone.value });
  },
} satisfies ExportedHandler<Env>;
