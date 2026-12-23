// Astra: the garage, a private road and best times, copied by core (services/core/src/carry/astra.ts). What's on a device comes
// when Astra first opens there. It goes only once their Fitness is here, as that's where a ride is saved: begun before, it waits.
import { copied } from '../carry.ts';
import { rowIn, type Mover, type Went } from '../moving.ts';
import type { Env } from '../types.ts';

const PARTS = [{ id: 'garage', name: 'Garage' }, { id: 'road', name: 'Your road' }, { id: 'times', name: 'Best times' }] as const, FIRST = 'Your rides are saved in Fitness, so move that here first.';
const fitness = async (env: Env, account: string) => (await rowIn(env, account, 'fitness', 'activities'))?.state;
// (made when it's first asked for, as carry.ts and moving.ts load each other)
let made: Mover | undefined; const it = () => made ??= copied('astra', PARTS, { name: 'Astra' });

export const astra: Mover = {
  parts: PARTS, whole: true, name: 'Astra', quiet: true,
  async go(h, actor, r): Promise<Went> {
    // (what has moved stays, whatever becomes of Fitness)
    const at = r.state === 'moved' ? 'moved' : await fitness(h.env, h.account); if (at !== 'moved') return { state: 'waiting', note: FIRST, again: at === 'moving' || at === 'waiting' ? 300 : 3600, also: Object.fromEntries(PARTS.slice(1).map((p) => [p.id, { state: 'waiting', note: null }])) };
    return it().go(h, actor, r);
  },
  back: (h, actor, r) => it().back(h, actor, r),
  async before(env, account) { return Object.fromEntries(await fitness(env, account) === 'moved' ? [] : [['garage', { note: FIRST }]]); },
};
