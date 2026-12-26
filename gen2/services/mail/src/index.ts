// The mail service. (The only file here that needs Cloudflare's own modules.)
import { service } from '@inflite/server/service.ts';
import { handlers } from './handlers.ts';
import { incoming } from './receive.ts';
import { tick } from './timer.ts';
import type { Env } from './env.ts';

export default class Mail extends service('mail', handlers) {
  /** Cloudflare's Email Routing, for every InFlite address */
  override email(m: ForwardableEmailMessage) { return incoming(this.env as Env, m, Date.now()); }
  /** the crontab: every minute */
  override scheduled(t: ScheduledController) { return tick(this.env as Env, Math.max(t.scheduledTime, Date.now())); }
}
