import type { Context, Gen1Env } from '@inflite/server';
import type { RouteName } from '@inflite/contract';
export interface Env extends Gen1Env {
  DB: D1Database;
  /** locks first-generation sign-ins at rest; at least 32 characters, and never changed */
  KEEP_KEY: string;
  /** whose passkeys these are: inflite.ai */
  RP_ID: string;
  /** the addresses a passkey may be used from, comma separated: https://inflite.ai */
  ORIGINS: string;
  /** the first-generation account that's InFlite's owner */
  OWNER_GEN1?: string;
}
export type C<N extends RouteName> = Context<N, Env>;
/** What handlers share, whichever route they're for. */
export type Any = Pick<Context<RouteName, Env>, 'env' | 'origin' | 'agent' | 'place' | 'now' | 'touch' | 'tell' | 'cookie' | 'later'>;
export const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const origins = (env: Env) => env.ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);
/** Where links go: the page that asked, if it's one of ours. */
export const homeOf = (env: Env, origin: string) => { const all = origins(env); return all.includes(origin) ? origin : all[0]!; };
/** How many of the times an app was given something are kept, for each: far more than anyone's would come to in the thirty days. What it changed is counted by itself, so that however much it reads, none of that goes. */
export const KEPT = 5000, CHANGED = "route IN ('plans.make', 'journal.undo')";
