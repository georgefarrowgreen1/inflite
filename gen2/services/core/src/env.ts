import type { Actor, ServiceBinding } from '@inflite/contract';
import { faultOf, type Context, type Gen1Env } from '@inflite/server';
export interface Env extends Gen1Env {
  DB: D1Database;
  /** what people's files are kept in */
  FILES: R2Bucket;
  /** live, which reads and keeps files in someone's own Google Drive (./drive.ts). Asked for nothing else */
  LIVE?: ServiceBinding;
  /** GB of files each person has room for */
  ROOM_GB?: string;
  /** where prices and rates come from, for tests and for staging, and `yes` for a company’s news beside its price */
  PRICES_URL?: string; RATES_URL?: string; PRICES_NEWS?: string;
}
/** What the store needs of a call, so that a rule or a plan can make a change just as a person does. */
export type Ctx = { env: Env; actor: Actor } & Pick<Context<'items.make', Env>, 'now' | 'touch' | 'tell' | 'later'>;
export const broke = (where: string, e: unknown) => console.error(JSON.stringify({ service: 'core', where, ...faultOf(e) }));
