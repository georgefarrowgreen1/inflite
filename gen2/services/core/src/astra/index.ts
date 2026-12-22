// Astra, all of it but the riding itself (that's live's: services/live/src/world.ts). One object from each file here.
// Until someone's Astra is here, `astra.home` says where it is and every other route says it hasn't moved.
import { Refused } from '@inflite/contract';
import { iso, notYet, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { companyViews } from './company.ts';
import { eventViews } from './events.ts';
import { keptViews } from './kept.ts';
import { progressViews } from './progress.ts';
import { roadViews } from './road.ts';
import { timeViews } from './times.ts';

type Core = Handlers<'core', Env>; type Any = (c: { env: Env; actor: { account: string } }) => Promise<unknown>;
/** Its row in `crossings` says: on, it's here, and since when; being copied, moving; anything else, still in the older InFlite. */
export async function astraHome(db: D1Database, account: string): Promise<{ home: 'here' | 'moving' | 'older'; since: number | null }> {
  const r = await db.prepare("SELECT state, switched FROM crossings WHERE account = ?1 AND area = 'astra'").bind(account).first<{ state: string; switched: number | null }>();
  return r?.state === 'on' ? { home: 'here', since: r.switched } : { home: r && r.state !== 'back' ? 'moving' : 'older', since: null };
}
/** (one nobody has built yet is left as it is) */
const onceHere = <V extends Partial<Core>>(views: V): V => Object.fromEntries(Object.entries(views).map(([n, f]) => [n, (f as unknown) === notYet ? f : async (c: Parameters<Any>[0]) => { if ((await astraHome(c.env.DB, c.actor.account)).home !== 'here') throw new Refused('cannot', 'Astra hasn’t moved here yet.'); return (f as unknown as Any)(c); }])) as V;
export const astraViews = {
  ...onceHere({ ...keptViews, ...roadViews, ...timeViews, ...eventViews, ...companyViews, ...progressViews }),
  async 'astra.home'(c) { const { home, since } = await astraHome(c.env.DB, c.actor.account); return { home, since: since === null ? null : iso(since), kept: [], road: null, times: [], events: [] }; },
} satisfies Partial<Core>;
