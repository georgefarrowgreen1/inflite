// What the older InFlite sends them that's in none of the areas: the morning summary, and rain, warnings and the sun on their panels. Where the
// diary has to come (./must.ts) the first comes over by itself, and where Weather has to the others do, once its places are here: as soon as a
// device here can really be told, and never before the older one is known to have stopped, so that nobody has both, or neither. What they've
// said themselves of either, already, stands. (./morning.ts does the one, and core the others: services/core/src/weather/choices.ts)
import { MoveId, Refused, TryLater, type Actor } from '@inflite/contract';
import { mayMove, moverOf, rowsIn, stir, type Hands } from '../moving.ts';
import { AWAY, actorOf, asking, backoff, broke, isAway, system } from '../types.ts';
import { canTell } from './diary.ts';
import { isMust } from './must.ts';

/** Its timer is `move:notices`. */
export const NOTICES = 'notices';
const HOUR = 36e5, FAILS = 'fails:notices', NEXT = 'next:notices', comes = (h: Hands, area: MoveId, actor?: Actor) => isMust(h.env, area) && (!actor || mayMove(h.env, area, actor));
/** They're here, or a device can be told now, or Weather has just come. (As they open InFlite, once an hour is often enough: what they've since turned on there comes then too) */
export function ringNotices(h: Hands, visitor?: Actor, after = 0): void {
  if (!comes(h, 'diary', visitor) && !comes(h, 'weather', visitor) || visitor && (!visitor.gen1 && !visitor.gen1gone || Number(h.recall(NEXT) ?? 0) > h.d.now())) return; h.ring(`move:${NOTICES}`, h.d.now() + after);
}
/** When to try again. Null: it's done, or it's as well to wait until something changes. */
export async function notices(h: Hands): Promise<number | null> {
  const actor = await actorOf(h.env, h.account, 'connector'); if (!actor || !await canTell(h.env, h.account)) return null; let next = Infinity, wait = 0, failed = false, off = false, most = AWAY;
  const go = async (area: MoveId, work: () => Promise<number | null>) => {
    if (!comes(h, area, actor)) return; try { next = Math.min(next, await work() ?? Infinity); } catch (e) { h.signal.throwIfAborted(); failed = true; if (!isAway(e)) most = 3600; if (e instanceof TryLater) wait = Math.max(wait, e.seconds); else if (e instanceof Refused) wait = Math.max(wait, e.extra.retry ?? 0); else broke('move', e, { area: NOTICES }); }
  };
  await go('diary', () => h.morning(actor)); h.signal.throwIfAborted(); await go('weather', async () => { off = !await sky(h, actor); return null; });
  if (!failed) { h.remember(FAILS, null); /* (and what's off here may be on by the next time they're here) */ h.remember(NEXT, off ? null : String(h.d.now() + HOUR)); return next === Infinity ? null : next; }
  const fails = Number(h.recall(FAILS) ?? 0) + 1; h.remember(FAILS, String(fails)); h.remember(NEXT, null); return Math.min(next, h.d.now() + 1000 * Math.max(wait, backoff(fails, h.d.random(), 60, most)));
}
/** Rain, warnings and the sun, once their places are here. False: weather's notices are off here, so they'd be told by nobody, and the older one goes on. */
async function sky(h: Hands, actor: Actor): Promise<boolean> {
  if (!actor.gen1 || !(await rowsIn(h.env, h.account, 'weather')).some((r) => r.state === 'moved')) return true; if ((await asking(h.env.IDENTITY, system(h.account), 'me.get')).body.off.includes('weather')) return false;
  const { touched } = await asking(h.env.CORE, actor, 'weather.bring', { body: { yes: true, itself: true } }); if (!touched.length) return true; await h.spread(touched);
  // (what it says stayed there is asked again, now that these haven't)
  const m = moverOf(h.d, 'weather'); if (m) stir(h, 'weather', m.parts); return true;
}
