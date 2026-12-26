// What someone has chosen for looking ahead, whether they're told each evening, and whether that may say how much.
import { Refused, type AnswerOf } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { mayWrite } from '../spaces.ts';

type Plan = AnswerOf<'money.plan'>; interface Kept { goal: number | null; adding: number; reinvest: number; growth: number | null; evening: number; amounts: number }
const shown = (r: Kept | null): Plan => r ? { goal: r.goal, adding: r.adding, reinvest: !!r.reinvest, growth: r.growth, evening: !!r.evening, ...(r.amounts ? { amounts: true } : {}) } : { goal: null, adding: 0, reinvest: true, growth: null, evening: false };
/** Someone's, or what it is before they've said anything: no goal, as one of ours would look like advice. */
export const planOf = async (db: D1Database, account: string): Promise<Plan> => shown(await db.prepare('SELECT goal, adding, reinvest, growth, evening, amounts FROM money_plans WHERE account = ?1').bind(account).first<Kept>());

export const planViews: Pick<Handlers<'core', Env>, 'money.plan'> = {
  async 'money.plan'(c) {
    const db = c.env.DB, me = c.actor.account; if (!mayWrite(c.actor, 'money')) throw new Refused('not_allowed', 'That key isn’t allowed to do this.'); if (!Object.values(c.body).some((v) => v !== undefined)) return planOf(db, me);
    // (it's what a locked phone may show: nothing they've let in, and nothing that runs by itself, says yes to that for them)
    if (c.body.amounts && c.actor.via !== 'session') throw new Refused('not_allowed', 'Only you can turn on amounts in notifications, in InFlite’s Settings.');
    // (only what's said is changed, in one go, so two devices that each change something keep both. Null clears it, and isn't the same as not said)
    const r = await db.prepare(`INSERT INTO money_plans (account, goal, adding, reinvest, growth, evening, amounts, updated)
      VALUES (?1, json_extract(?2, '$.goal'), coalesce(json_extract(?2, '$.adding'), 0), coalesce(json_extract(?2, '$.reinvest'), 1), json_extract(?2, '$.growth'), coalesce(json_extract(?2, '$.evening'), 0), coalesce(json_extract(?2, '$.amounts'), 0), ?3)
      ON CONFLICT (account) DO UPDATE SET goal = CASE WHEN json_type(?2, '$.goal') IS NULL THEN goal ELSE excluded.goal END, adding = coalesce(json_extract(?2, '$.adding'), adding), reinvest = coalesce(json_extract(?2, '$.reinvest'), reinvest),
        growth = CASE WHEN json_type(?2, '$.growth') IS NULL THEN growth ELSE excluded.growth END, evening = coalesce(json_extract(?2, '$.evening'), evening), amounts = coalesce(json_extract(?2, '$.amounts'), amounts), updated = ?3 RETURNING goal, adding, reinvest, growth, evening, amounts`).bind(me, JSON.stringify(c.body), +c.now).first<Kept>();
    // (their other devices ask again, and live looks at when to tell them next)
    c.touch(c.mine); return shown(r);
  },
};
