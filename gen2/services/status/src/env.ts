// What the status page is given. It's bound to nothing of InFlite's: what it knows of it, anyone could ask.
import { faultOf } from '@inflite/server';

export interface Env {
  DB: D1Database;
  /** its stylesheet, script and icons, asked for only through here */
  ASSETS: { fetch(r: Request): Promise<Response> };
  /** Cloudflare's own sending, to the owner alone */
  EMAIL: { send(m: EmailMessageBuilder): Promise<{ messageId?: string } | void> };
  /** the most requests a minute from one address */
  RATE?: { limit(o: { key: string }): Promise<{ success: boolean }> };
  /** the InFlite it looks at, https://2.inflite.ai */ WATCHES: string;
  /** its own address, for links in what it sends */ OWN: string;
  /** where the owner's passkey may be used from, with commas between, and whose passkeys they are */ ORIGINS: string; RP_ID: string;
  /** who its emails are from, and who they're to */ FROM: string; OWNER_EMAIL: string;
  /** locks browsers' notification addresses at rest; at least 32 characters, and never changed */ KEEP_KEY: string;
}
export const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
/** What broke, for the log: never who was asking, or who was to be told. */
export const broke = (where: string, e: unknown) => console.error(JSON.stringify({ service: 'status', where, ...faultOf(e) }));
