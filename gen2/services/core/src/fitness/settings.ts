// What someone has told Fitness: the days they have, what they're aiming at, and which plan they follow.
import { Refused, type FitSettings } from '@inflite/contract';
import type { Handlers } from '@inflite/server';
import type { Ctx, Env } from '../env.ts';
import { said } from '../journal.ts';
import { byOf, journalled, type Entry } from '../store.ts';
import { dayAt, daysFrom, isDay, zoneOr } from '../views/when.ts';
import { outside } from './alone.ts';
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

const elsewhere = async (c: Ctx) => new Refused('changed_elsewhere', undefined, { current: (await settingsOf(c.env.DB, c.actor.account)).version });
/** Kept, if they're still what they were, and the plan made again when it goes by any of it. Whether there was anything to keep. */
async function putThese(c: Ctx, was: { settings: FitSettings; version: number }, next: FitSettings, clear?: true): Promise<boolean> {
  const db = c.env.DB, me = c.actor.account, now = +c.now, differs = (k: keyof FitSettings) => JSON.stringify(next[k]) !== JSON.stringify(was.settings[k]), plans = PLANNED.some(differs); if (!Object.keys(next).some((k) => differs(k as keyof FitSettings))) return false;
  const r = await db.prepare('INSERT INTO fit_people (account, data, version, plan_due, updated) SELECT ?1, ?2, 1, ?4, ?3 WHERE ?5 = 0 OR EXISTS (SELECT 1 FROM fit_people WHERE account = ?1) ON CONFLICT (account) DO UPDATE SET data = excluded.data, version = fit_people.version + 1, plan_due = coalesce(excluded.plan_due, fit_people.plan_due), updated = excluded.updated WHERE fit_people.version = ?5 RETURNING version').bind(me, JSON.stringify(next), now, plans ? now : null, was.version).first();
  if (!r) throw await elsewhere(c); c.touch(me, 'fitness'); if (plans) await replanned(c, dayAt(zoneOr(c.actor.zone), now), clear); return true;
}

/* ---- changed by a plan they said yes to: it has a line in the history, and so a way back ---- */
interface Moved { was: Partial<FitSettings>; now: Partial<FitSettings> }
/** A line that says what the plan goes by was changed. For journal.ts, which puts it back with `settingsBack`. */
export const settingsIn = (e: Pick<Entry, 'did' | 'before'>): Moved | null => e.did === 'said' && e.before ? (JSON.parse(e.before) as { settings?: Moved }).settings ?? null : null;
const partsOf = (s: FitSettings, of: object) => Object.fromEntries(Object.keys(of).map((k) => [k, s[k as keyof FitSettings]])) as Partial<FitSettings>, SAID = 'what your training plan goes by';
export async function changeSettings(c: Ctx, change: Partial<FitSettings>): Promise<string> {
  const was = await settingsOf(c.env.DB, c.actor.account), next = withThese(was.settings, change, dayAt(zoneOr(c.actor.zone), +c.now)), line: Entry = { ...said(c, c.actor.account, `Changed ${SAID}`, byOf(c.actor), c.actor.name), before: JSON.stringify({ type: 'activity', settings: { was: partsOf(was.settings, change), now: partsOf(next, change) } }) };
  await putThese(c, was, next); await c.env.DB.batch(journalled(c.env.DB, [line])); return line.id;
}
/** Puts them back, when nobody has changed them since. It marks that line undone and writes its own. */
export async function settingsBack(c: Ctx, e: Pick<Entry, 'id' | 'account' | 'did' | 'before'>): Promise<void> {
  const m = settingsIn(e), db = c.env.DB; if (!m || e.account !== c.actor.account) throw new Refused('cannot', 'There’s nothing to put back.'); if (outside(c.actor)) throw new Refused('not_allowed', 'That key isn’t allowed to do this.');
  const now = await settingsOf(db, e.account); if (JSON.stringify(partsOf(now.settings, m.now)) !== JSON.stringify(m.now)) throw new Refused('cannot', 'It’s been changed since.');
  await putThese(c, now, { ...now.settings, ...m.was }); await db.batch([db.prepare('UPDATE journal SET undone = ?2 WHERE id = ?1').bind(e.id, +c.now), ...journalled(db, [{ ...said(c, e.account, `Put ${SAID} back as it was`, byOf(c.actor), c.actor.name), undoes: e.id }])]);
}

export const settingViews: Pick<Handlers<'core', Env>, 'fitness.set'> = {
  async 'fitness.set'(c) {
    const was = await settingsOf(c.env.DB, c.actor.account), today = dayAt(zoneOr(c.actor.zone), +c.now); if (was.version !== c.body.version) throw await elsewhere(c);
    await putThese(c, was, withThese(was.settings, c.body.settings, today), c.body.clear);
    return fitnessNow(c);
  },
};
