// What's due without anyone asking: the night's plan, a reminder, sums to do again, bytes nobody named. Asked again a few seconds after
// anything here changes, so one with nothing due writes nothing and touches nothing.
import { FIGURES } from '@inflite/fit';
import { iso, type Handlers } from '@inflite/server';
import { broke, type Ctx, type Env } from '../env.ts';
import { DAY, HOUR, MIN, addDays, dayAt, instantOn, zoneOr } from '../views/when.ts';
import { tidyLoose } from './bytes.ts';
import { personOf, replan } from './plan.ts';
import { sessionsOf } from './sessions.ts';
import { remindOf } from './tell.ts';
import { workOut } from './work.ts';

/** When the day's plan is made: late enough that it's nobody's evening. (Where the clocks skip it that night, or have it twice, it's still made once.) */
const NIGHT = '03:10', LATE = 2 * HOUR, LOT = 20, RETRY = 15 * MIN;
/** True for whoever asks first today, of everybody. */
const first = async (c: Ctx, key: string) => !!await c.env.DB.prepare("INSERT INTO cache (key, value, until) VALUES (?1, '1', ?2) ON CONFLICT (key) DO UPDATE SET until = excluded.until WHERE cache.until <= ?3 RETURNING key").bind(key, +c.now + DAY, +c.now).first();

export const tickViews: Pick<Handlers<'core', Env>, 'fitness.tick'> = {
  async 'fitness.tick'(c) {
    const db = c.env.DB, me = c.actor.account, now = +c.now, zone = zoneOr(c.actor.zone), today = dayAt(zone, now), night = instantOn(zone, today, NIGHT), next: number[] = [now < night ? night : instantOn(zone, addDays(today, 1), NIGHT)];
    const p = await personOf(db, me), had = p?.planned?.day ?? '';
    if (p?.due != null || had < today && now >= night) try { await replan(c, today); } catch (e) { broke('tick.replan', e); next.push(now + RETRY); }
    const at = p?.settings.remind ? instantOn(zone, today, p.settings.remind) : null; if (at !== null) { next.push(now < at ? at : instantOn(zone, addDays(today, 1), p!.settings.remind!)); if (now >= at && now < at + LATE && p?.told.remind?.day !== today) try { await remindOf(c, today, await sessionsOf(c, today, addDays(today, 1))); } catch (e) { broke('tick.remind', e); } }
    // (figures that were left to be done again: when a service goes, or when how they're worked out has changed)
    const { results } = await db.prepare('SELECT a.item FROM fit_activities a JOIN items i ON i.id = a.item WHERE a.account = ?1 AND a.worked < ?2 AND i.deleted IS NULL ORDER BY a.updated, a.item LIMIT ?3').bind(me, FIGURES, LOT + 1).all<{ item: string }>(), lot = results.slice(0, LOT); let did = 0, stuck = 0;
    for (const { item } of lot) try { if (await workOut(c, [item])) did++; else break; } catch (e) { broke('tick.work', e); stuck++; }
    if (did + stuck < lot.length) next.push(now + 5 * MIN); else if (results.length > LOT && did) next.push(now + MIN); else if (stuck) next.push(now + 6 * HOUR);
    if (await first(c, 'fit:loose')) await tidyLoose(c.env, now).catch((e) => broke('tick.loose', e)); return { next: iso(Math.min(...next)) };
  },
};
