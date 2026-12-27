// What should be running for someone, whenever they're here: a timer that was lost, or stopped while there was nobody to
// ask as, starts again. An area that has a timer of its own has a line here.
import type { Actor, MoveId } from '@inflite/contract';
import { notYet } from '@inflite/server';
import { movers, rowsIn } from './moving.ts';
import type { Env } from './types.ts';

/** The names of the timers this account should have. */
export async function goingOn(env: Env, account: string, actor: Actor): Promise<string[]> {
  const [rows, waits, tells] = await Promise.all([rowsIn(env, account), env.DB.prepare('SELECT 1 x FROM missed WHERE account = ?1 AND waits = 1 LIMIT 1').bind(account).first(),
    // (one that stopped by itself still counts, until the row that says so goes, a month later)
    env.DB.prepare('SELECT 1 x FROM devices WHERE account = ?1 UNION ALL SELECT 1 FROM lost WHERE account = ?1 LIMIT 1').bind(account).first()]);
  // (an area whose steps this version hasn't got would only be let go of again)
  const moving = rows.filter((r) => ['moving', 'waiting', 'returning'].includes(r.state) || r.state === 'moved' && r.step !== 'done').map((r) => r.area).filter((a) => Object.hasOwn(movers, a) && movers[a as MoveId]!.go !== notYet);
  return [...[...new Set(moving)].map((a) => `move:${a}`), ...waits ? ['held'] : [], ...actor.gen1 ? ['carry'] : [], ...tells ? ['weather'] : []];
}
