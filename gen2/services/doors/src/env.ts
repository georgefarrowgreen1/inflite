// What the doors are given, and which of the first generation's Workers is behind each.
import type { OldApp } from '@inflite/contract/old.ts';

export interface Door { fetch(r: Request): Promise<Response> }
export interface Env {
  /** the first generation: its apps, its Mail, its own front, and the same front at next.inflite.ai, which has settings of its own */
  APPS: Door; EMAIL: Door; TODAY: Door; NEXT: Door;
  /** how many times each thing happened in a day, and nothing about whom */
  DB: D1Database;
  /** where InFlite is now */
  HOME: string;
  /** each address and the app it was for, `chat.inflite.ai=chat`, comma separated */
  HOSTS: string;
}
/** The app an address was for, or null when it isn't one of these. */
export const appAt = (env: Pick<Env, 'HOSTS'>, host: string): OldApp | null => (env.HOSTS.split(',').map((x) => x.trim().split('=')).find(([h]) => h === host)?.[1] as OldApp | undefined) ?? null;
/** Which of the first generation's Workers has that app, at that address. */
export const behind = (env: Pick<Env, 'APPS' | 'EMAIL' | 'TODAY' | 'NEXT'>, app: OldApp, host = ''): Door => host === 'next.inflite.ai' ? env.NEXT : app === 'mail' ? env.EMAIL : app === 'today' ? env.TODAY : env.APPS;
