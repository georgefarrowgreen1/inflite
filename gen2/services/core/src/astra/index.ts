// Astra, all of it but the riding itself (that's live's: services/live/src/world.ts). One object from each file here.
// Until someone's Astra is here, `astra.home` says where it is and every other route says it hasn't moved.
import { Refused, type AstraKept } from '@inflite/contract';
import { iso, notYet, together, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { companyViews } from './company.ts';
import { eventViews, nextFew } from './events.ts';
import { keptViews } from './kept.ts';
import { progressViews } from './progress.ts';
import { roadViews } from './road.ts';
import { lookBack } from './step.ts';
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
  ...onceHere({ ...keptViews, ...roadViews, ...timeViews, ...eventViews, ...companyViews }),
  // (a race's own, and not any one rider's)
  ...progressViews,
  async 'astra.home'(c) {
    const db = c.env.DB, me = c.actor.account, { home, since } = await astraHome(db, me), none = { home, since: since === null ? null : iso(since), kept: [], road: null, times: [], events: [] }; if (home !== 'here') return none;
    await lookBack(c); const [kept, road, times] = await together(db, [db.prepare('SELECT what, version FROM astra_kept WHERE account = ?1 ORDER BY what').bind(me), db.prepare('SELECT version, size, hash FROM astra_roads WHERE account = ?1 AND key IS NOT NULL').bind(me), db.prepare('SELECT course, seconds, scope, made FROM astra_times WHERE account = ?1 ORDER BY course').bind(me)]) as unknown as [D1Result<{ what: AstraKept; version: number }>, D1Result<{ version: number; size: number; hash: string }>, D1Result<{ course: string; seconds: number; scope: 'me' | 'friends'; made: number }>];
    return { ...none, kept: kept.results, road: road.results[0] ?? null, times: times.results.map((t) => ({ ...t, made: iso(t.made) })), events: await nextFew(c) };
  },
} satisfies Partial<Core>;
