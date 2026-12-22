// The chat service. (The only file here that needs Cloudflare's own modules.)
import { service } from '@inflite/server/service.ts';
import type { Env } from './env.ts';
import { handlers } from './handlers.ts';
import { tick } from './timer.ts';

export default class Chat extends service<'chat', Env>('chat', handlers) {
  /** the crontab: every minute */
  override scheduled(t: ScheduledController) { return tick(this.env as Env, Math.max(t.scheduledTime, Date.now())); }
}
