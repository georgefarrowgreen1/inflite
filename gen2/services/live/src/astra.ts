// Riding together: who's out, and the way in to where they are (./world.ts). Someone's phone beside their own ride is ./pair.ts's.
import { Refused } from '@inflite/contract';
import { notYet, type Handlers } from '@inflite/server';
import { allows, rowsIn } from './moving.ts';
import { FREE, askRoom, eventRoom, openRoom, ridingFor } from './world.ts';
import { endPair, pairHandlers } from './pair.ts';
import { asking, broke, inside, type Deps, type Env } from './types.ts';

type Mine = 'astra.open' | 'astra.riding' | 'astra.world' | 'astra.pair' | 'astra.next' | 'astra.next.send' | 'astra.next.take';
export const astraHandlers = (d: Deps): Pick<Handlers<'live', Env>, Mine> => ({
  // (`MOVES` opens it, as it does moving: to InFlite's owner alone, or to everyone, for whom core looks at what's there first (services/core/src/carry/astra-new.ts). A guest rides here too, though they've nothing to move. Without it core isn't even asked)
  'astra.open': async (c) => {
    const who = allows(c.env, 'astra'); if (who === null || who === 'owner' && c.actor.role !== 'owner') return { home: 'older' };
    const { body, touched } = await asking(c.env.CORE, { ...c.actor, via: 'system' }, 'astra.new', { body: { open: true } }); for (const t of touched) c.touch(t.space, t.kind, t.seq);
    // (their account there went while it was coming, which stopped it: what had come is theirs by now, so Settings doesn't go on saying that it's stuck)
    if (body.astra === 'here' && c.actor.gen1gone && (await rowsIn(c.env, c.actor.account, 'astra')).some((r) => r.state === 'stuck')) await inside(c.env, c.actor.account, 'stir', 'astra').catch((e: unknown) => broke('astra:stir', e)); return { home: body.astra };
  },
  // (an app given only some of someone's spaces hears of nobody it would only know from another. What the room keeps is the person's own company, so it's sifted here)
  'astra.riding': async (c) => {
    if (!c.env.WORLD) return notYet(); const r = await ridingFor(c.env, c.actor); if (c.actor.spaces === undefined || !r.riders.length) return r;
    const near = new Set((await asking(c.env.CORE, { ...c.actor, via: 'system' }, 'astra.company')).body.with); return { ...r, riders: r.riders.filter((x) => near.has(x.account)) };
  },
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
