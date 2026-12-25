// What someone has told Fitness: the days they have, what they're aiming at, and which plan they follow.
import { Refused, type FitSettings } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { dayAt, daysFrom, isDay, zoneOr } from '../views/when.ts';
import { fitnessNow } from './now.ts';
import { replanned } from './plan.ts';

/** For someone who hasn't said anything yet: no plan, so nothing is put in their diary until they ask for one. */
export const FRESH: FitSettings = { days: [0, 60, 0, 60, 0, 120, 90], at: [null, null, null, null, null, null, null], run: false, swim: false, aim: 'balanced', mode: 'build', level: 'some', plan: { is: 'none' }, nights: 'auto', strava: false, stravaNotes: false, remind: null, examples: false, maps: 'ask', ask: true };
/** What they've chosen, over what everyone starts with: a setting that came later than their row has its first answer. */
export const chosenIn = (data: string | null): FitSettings => ({ ...FRESH, ...JSON.parse(data ?? '{}') as Partial<FitSettings> });
export async function settingsOf(db: D1Database, account: string): Promise<{ settings: FitSettings; version: number }> {
  const r = await db.prepare('SELECT data, version FROM fit_people WHERE account = ?1').bind(account).first<{ data: string; version: number }>(); return { settings: chosenIn(r?.data ?? null), version: r?.version ?? 0 };
}
/** What the plan goes by. The rest changes nothing that's planned. */
const PLANNED = ['days', 'at', 'run', 'swim', 'aim', 'mode', 'level', 'plan', 'nights'] as const;
/** Settings as they'd be with these changed. A plan begins on a day that is one, and near enough to mean something. */
export function withThese(was: FitSettings, change: Partial<FitSettings>, today: string): FitSettings {
  const next = { ...was, ...Object.fromEntries(Object.entries(change).filter(([, v]) => v !== undefined)) } as FitSettings, p = next.plan, from = p.is === 'rhythm' ? p.since : p.is === 'programme' ? p.from : null;
  if (change.plan && from !== null && (!isDay(from) || daysFrom(today, from) > 366 || p.is === 'programme' && daysFrom(from, today) > 366)) throw new Refused('bad_request', 'Choose a day within a year of today.', { field: `settings.plan.${p.is === 'rhythm' ? 'since' : 'from'}` }); return next;
}

export const settingViews: Pick<Handlers<'core', Env>, 'fitness.set'> = {
  async 'fitness.set'(c) {
    const db = c.env.DB, me = c.actor.account, now = +c.now, today = dayAt(zoneOr(c.actor.zone), now), was = await settingsOf(db, me), elsewhere = async () => new Refused('changed_elsewhere', undefined, { current: (await settingsOf(db, me)).version }); if (was.version !== c.body.version) throw await elsewhere();
    const next = withThese(was.settings, c.body.settings, today), differs = (k: keyof FitSettings) => JSON.stringify(next[k]) !== JSON.stringify(was.settings[k]), plans = PLANNED.some(differs);
    if (Object.keys(next).some((k) => differs(k as keyof FitSettings))) {
      const r = await db.prepare('INSERT INTO fit_people (account, data, version, plan_due, updated) SELECT ?1, ?2, 1, ?4, ?3 WHERE ?5 = 0 OR EXISTS (SELECT 1 FROM fit_people WHERE account = ?1) ON CONFLICT (account) DO UPDATE SET data = excluded.data, version = fit_people.version + 1, plan_due = coalesce(excluded.plan_due, fit_people.plan_due), updated = excluded.updated WHERE fit_people.version = ?5 RETURNING version').bind(me, JSON.stringify(next), now, plans ? now : null, was.version).first();
      if (!r) throw await elsewhere(); c.touch(me, 'fitness'); if (plans) await replanned(c, today, c.body.clear);
    }
    return fitnessNow(c);
  },
};
