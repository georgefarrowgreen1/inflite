// Fitness's two timers: what's due there, and the recordings behind what services listed. A service is asked for one at a
// time, a few seconds a turn, behind everything that has to be on time.
import { Refused, type Actor, type Api, type Connector, type Touched } from '@inflite/contract';
import { actorOf, asking, type Deps, type Env, type Tell } from './types.ts';

const MIN = 60e3;
type Spread = (touched: Touched[], tell: Tell[]) => Promise<void>;
/** The timer `fitness`: the night's plan, a reminder, sums to do again. Says when to ask next, or null when their Fitness isn't here (core refuses then), which is what starts and stops it for everyone. */
export async function fitnessTime(env: Env, d: Deps, account: string, spread: Spread): Promise<number | null> {
  const actor = await actorOf(env, account, 'system'); if (!actor) return null;
  try { const r = await asking(env.CORE, actor, 'fitness.tick'), now = d.now(); await spread(r.touched, r.tell); return Math.min(r.body.next === null ? Infinity : Math.max(Date.parse(r.body.next), now + MIN), now + 360 * MIN); } catch (e) { if (e instanceof Refused && ['cannot', 'not_found'].includes(e.code)) return null; throw e; }
}
/** One connection, in someone's hands: signed in, and `signal` says it's been paused or ended. */
export interface Lent { connector: Connector; actor: Actor; api: Api; signal: AbortSignal }
export interface Rider {
  env: Env; d: Deps; account: string;
  /** Null: it isn't on, a sync has it, or it needs them to sign in again, which they've been told. `TryLater` comes through: ask again then. */
  lend<T>(id: string, work: (o: Lent) => Promise<T>): Promise<T | null>;
  spread: Spread;
}
/** The timer `rides`: for each connection that can, what core wants fetched and sent. Says when to go on, or null when there's nothing more to do until something asks. */
export async function rides(_r: Rider): Promise<number | null> { return null; }
