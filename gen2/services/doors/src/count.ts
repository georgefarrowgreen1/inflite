// How often, and nothing else: a day, an address, what happened, and a number. Nothing about who asked is looked at here, let alone kept.
import type { Env } from './env.ts';

/** opened: the page that looks was given. on: it went straight on. waiting: it found something. older: a page of the first generation's was opened from there. worker: the stand-in was fetched. call: its /api came this way, which it doesn't once that part is left with it. */
export type What = 'opened' | 'on' | 'waiting' | 'older' | 'worker' | 'call';
/** A count that can't be written is let go: nobody waits for one. */
export const count = (env: Env, host: string, what: What, now = Date.now()): Promise<void> =>
  Promise.resolve().then(() => env.DB.prepare('INSERT INTO seen (day, host, what, n) VALUES (?, ?, ?, 1) ON CONFLICT (day, host, what) DO UPDATE SET n = n + 1').bind(new Date(now).toISOString().slice(0, 10), host, what).run()).then(() => {}, (e: unknown) => { console.error(JSON.stringify({ where: 'doors.count', what, why: (e as Error | null)?.name ?? 'unknown' })); });
