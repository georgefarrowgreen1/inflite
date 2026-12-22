// The first generation's old addresses, once they're opened here. Until there's a page to show (2.5's doors), everything is
// passed on to the first generation just as it came, so an address given to this too early is as it was.
import type { OldApp } from '@inflite/contract/old.ts';

interface Door { fetch(r: Request): Promise<Response> }
export interface Env {
  /** the first generation: its apps, its Mail, and its own front */
  APPS: Door; EMAIL: Door; TODAY: Door;
  /** how many times each thing happened in a day, and nothing about whom */
  DB: D1Database;
  /** where InFlite is now */
  HOME: string;
  /** each address and the app it was for, `chat.inflite.ai=chat`, comma separated */
  HOSTS: string;
}
/** The app an address was for, or null when it isn't one of these. */
export const appAt = (env: Pick<Env, 'HOSTS'>, host: string): OldApp | null => (env.HOSTS.split(',').map((x) => x.trim().split('=')).find(([h]) => h === host)?.[1] as OldApp | undefined) ?? null;
/** Which of the first generation's Workers has that app. */
export const behind = (env: Pick<Env, 'APPS' | 'EMAIL' | 'TODAY'>, app: OldApp): Door => app === 'mail' ? env.EMAIL : app === 'today' ? env.TODAY : env.APPS;
/** If the first generation doesn't answer, there's still a way to InFlite. Never kept: a browser that kept it would go on doing it after going back. */
const away = (env: Pick<Env, 'HOME'>) => new Response(null, { status: 302, headers: { location: env.HOME, 'cache-control': 'no-store' } });

export default {
  async fetch(r: Request, env: Env): Promise<Response> {
    const app = appAt(env, new URL(r.url).hostname); if (!app) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
    return behind(env, app).fetch(r).catch((e: unknown) => { console.error(JSON.stringify({ where: 'doors', app, why: (e as Error | null)?.name ?? 'unknown' })); return away(env); });
  },
};
