// The status page's two ways in. What's at its address is only its own table (packages/contract/src/status.ts) and its pages. What
// InFlite's front door may tell it, the owner's public keys, comes by `Inside`, which nobody can reach but the front door:
// `{ "binding": "STATUS", "service": "inflite2-status", "entrypoint": "Inside" }`. (The only file here that needs Cloudflare's own modules.)
import { service } from '@inflite/server/service.ts';
import type { Env } from './env.ts';
import { tick } from './look.ts';
import { inside } from './owner.ts';
import { answer } from './routes.ts';

export class Inside extends service<'status', Env>('status', inside) {}
export default {
  fetch: (r, env, ctx) => answer(r, env, ctx),
  /** the crontab: every minute */
  scheduled: (t, env) => tick(env, Math.max(t.scheduledTime, Date.now())),
} satisfies ExportedHandler<Env>;
