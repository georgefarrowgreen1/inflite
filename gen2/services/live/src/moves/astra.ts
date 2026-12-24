// Astra: the garage, a private road and best times, copied by core (services/core/src/carry/astra.ts). What's on a device comes
// when Astra first opens there. It goes only once their Fitness is here, as that's where a ride is saved: begun before, it waits.
import { copied } from '../carry.ts';
import { rowIn, type Mover, type Went } from '../moving.ts';
import { asking, broke, system, type Env } from '../types.ts';
import { bareOf } from './look.ts';

const PARTS = [{ id: 'garage', name: 'Garage' }, { id: 'road', name: 'Your road' }, { id: 'times', name: 'Best times' }] as const, FIRST = 'Your rides are saved in Fitness, so move that here first.';
const fitness = async (env: Env, account: string) => (await rowIn(env, account, 'fitness', 'activities'))?.state;
/** Where core says both are. Someone new has no row here for either, as neither was moved: they began there (services/core/src/carry/astra-new.ts). */
export const stands = async (env: Env, account: string) => (await asking(env.CORE, system(account), 'astra.new', { body: { open: false } })).body;
// (made when it's first asked for, as carry.ts and moving.ts load each other)
let made: Mover | undefined; const it = () => made ??= copied('astra', PARTS, { name: 'Astra', ends: true });

export const astra: Mover = {
  parts: PARTS, whole: true, name: 'Astra', quiet: true, bare: (h, actor) => bareOf('astra')(h, actor),
  async go(h, actor, r): Promise<Went> {
    // (what has moved stays, whatever becomes of Fitness)
    const at = r.state === 'moved' ? 'moved' : await fitness(h.env, h.account); if (at !== 'moved' && (await stands(h.env, h.account)).fitness !== 'here') return { state: 'waiting', note: FIRST, again: at === 'moving' || at === 'waiting' ? 300 : 3600, also: Object.fromEntries(PARTS.slice(1).map((p) => [p.id, { state: 'waiting', note: null }])) };
    return it().go(h, actor, r);
  },
  back: (h, actor, r) => it().back(h, actor, r),
  opens: async (env, actor) => (await asking(env.CORE, { ...actor, via: 'system' }, 'astra.new', { body: { open: true } })).body.astra === 'here',
  over: async (env, account) => await stands(env, account).then((is) => is.astra === 'here', () => false),
  // (what's said here is only of what could still move. When core can't say, nothing is: pressed, it's asked again)
  async before(env, account, actor) {
    const r = await rowIn(env, account, 'astra', PARTS[0].id); if (r && r.state !== 'back') return {}; const is = await stands(env, account).catch((e: unknown) => { broke('move:before', e); return null; });
    // (it began here, and they've an account there of their own that nobody knew of then: what's in it can still be brought)
    return is?.astra === 'here' ? actor.gen1own ? {} : null : !is || is.fitness === 'here' || await fitness(env, account) === 'moved' ? {} : Object.fromEntries([[PARTS[0].id, { note: FIRST }]]);
  },
};
