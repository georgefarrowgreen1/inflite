// Riding together: who's out, and the way in to where they are (./world.ts). Someone's phone beside their own ride is ./pair.ts's.
import { Refused } from '@inflite/contract';
import { notYet, type Handlers } from '@inflite/server';
import { FREE, askRoom, eventRoom, openRoom, ridingFor } from './world.ts';
import { endPair, pairHandlers } from './pair.ts';
import type { Deps, Env } from './types.ts';

type Mine = 'astra.riding' | 'astra.world' | 'astra.pair' | 'astra.next' | 'astra.next.send' | 'astra.next.take';
export const astraHandlers = (d: Deps): Pick<Handlers<'live', Env>, Mine> => ({
  'astra.riding': async (c) => c.env.WORLD ? ridingFor(c.env, c.actor) : notYet(),
  'astra.world': async (c) => {
    if (c.headers.upgrade?.toLowerCase() !== 'websocket') throw new Refused('bad_request', 'This is where people ride: open it as a WebSocket.'); if (!c.env.WORLD) return notYet();
    return openRoom(c.env, c.query.event ? eventRoom(c.query.event) : FREE, c.actor);
  },
  ...pairHandlers(d),
});

/** Sign-ins have ended, or with no list all of them but `keep`: so have their rides with others. ('free' tells the races they've opened) */
export async function endRiding(env: Env, account: string, access?: string[], keep?: string): Promise<void> {
  const all = { account, access, keep }, both = await Promise.allSettled([endPair(env, account, access, keep), env.WORLD ? askRoom(env, FREE, 'end', all).catch(() => askRoom(env, FREE, 'end', all)) : null]), bad = both.find((x) => x.status === 'rejected'); if (bad) throw bad.reason;
}
/** Who they ride with may have changed: core's asked again at once, and while it's slow to say nobody sees them, or is seen. */
export async function heedRiding(env: Env, account: string): Promise<void> { if (!env.WORLD) return; await askRoom(env, FREE, 'heed', { account }).catch(() => askRoom(env, FREE, 'heed', { account })); }
