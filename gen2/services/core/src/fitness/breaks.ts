// A stretch that isn't like the rest: away, busy, ill or hurt. The plan goes round it, and comes back from it in steps
// (packages/fit's plan.ts and season.ts have how). What hurts, and that they're ill, is told to nobody but whose it is.
import { Refused, type FitSettings, type Sport, type Stretch } from '@inflite/contract';
import type { Break, PlanBreak } from '@inflite/fit';
import { together, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { addDays, dayAt, daysFrom, zoneOr } from '../views/when.ts';
import { again, planDue, type Asking } from './form.ts';

type Kept = { id: string; account: string; kind: Stretch['kind']; day: string; last: string | null; data: string; revision: number };
const MOST = 200, FAR = 550, /** the plan's still coming back from one for so long after it */ AFTER = 21;
const from = (r: Kept): Stretch => ({ id: r.id, revision: r.revision, kind: r.kind, from: r.day, ...(r.last ? { to: r.last } : {}), ...JSON.parse(r.data) as Partial<Stretch> });
/** Theirs that touch these days, soonest first. */
export async function breaksOf(c: Asking, first: string, last: string): Promise<Stretch[]> {
  return (await c.env.DB.prepare('SELECT id, account, kind, day, last, data, revision FROM fit_breaks WHERE account = ?1 AND day <= ?3 AND (last IS NULL OR last >= ?2) ORDER BY day, id').bind(c.actor.account, first, last).all<Kept>()).results.map(from);
}
/** Those the plan has to know of. */
export const breaksFor = async (c: Asking, today: string): Promise<PlanBreak[]> => (await breaksOf(c, addDays(today, -AFTER), addDays(today, 60))).map(planned);
export const planned = (b: Omit<Stretch, 'id' | 'revision'> & { id?: string }): PlanBreak => ({ id: b.id ?? 'new', kind: b.kind, from: b.from, ...(b.to ? { to: b.to } : {}), ...(b.asks ? { asks: b.asks } : {}), share: b.kind === 'away' ? b.share ?? 0 : b.kind === 'busy' ? b.share ?? .5 : 0, ...(b.sports?.length ? { sports: b.sports } : {}), ...(b.worse ? { worse: true } : {}) });
/** The same for the year, which knows of no sports: how much of the usual is left, with what else they could do. */
export function broken(b: Omit<Stretch, 'id' | 'revision'> & { id?: string }, s: FitSettings): Break {
  const p = planned(b), others = (['ride', ...s.run ? ['run' as const] : [], ...s.swim ? ['swim' as const] : []] as Sport[]).some((x) => p.sports && !p.sports.includes(x));
  return { id: p.id, kind: p.kind, from: p.from, ...(p.to ? { to: p.to } : {}), ...(p.asks ? { asks: p.asks } : {}), share: p.kind === 'ill' ? p.worse ? 0 : .3 : p.kind === 'hurt' ? others ? p.worse ? .7 : .9 : p.worse ? 0 : .6 : p.share };
}
/** What they're in the middle of, if anything: being ill or hurt says more than being away, and of two of a kind it's the one that stops the most. */
export const offNow = (all: Stretch[], today: string): Stretch | null => { const now = all.filter((b) => b.from <= today && (!b.to || b.to >= today)); return (['ill', 'hurt', 'away', 'busy'] as const).map((k) => { const its = now.filter((b) => b.kind === k); return its.find((b) => b.worse && !b.sports?.length) ?? its.find((b) => b.worse) ?? its[0]; }).find((b) => !!b) ?? null; };
/** Whether these days can be. `since`: when it began, for one that's here already: however long ago that was, it can be ended. */
export function right(b: { kind: Stretch['kind']; from: string; to?: string }, today: string, since?: string): void {
  const no = (field: string, say: string) => new Refused('bad_request', say, { field }); if (b.to && b.to < b.from) throw no('to', 'It ends before it begins. Choose a later day.'); if (b.from !== since && Math.abs(daysFrom(today, b.from)) > FAR || b.to && daysFrom(today, b.to) > FAR) throw no('from', 'Choose a day within a year and a half.');
  if ((b.kind === 'ill' || b.kind === 'hurt') && b.from > today) throw no('from', 'That day hasn’t come yet. Choose today, or one before it.'); if ((b.kind === 'away' || b.kind === 'busy') && !b.to) throw no('to', 'Say which day it’s until.');
}
export const breakViews: Pick<Handlers<'core', Env>, 'breaks.set' | 'breaks.remove'> = {
  async 'breaks.set'(c) {
    const db = c.env.DB, me = c.actor.account, { id } = c.params, { revision, kind, from: day, to, ...data } = c.body, today = dayAt(zoneOr(c.actor.zone), +c.now);
    const had = await db.prepare('SELECT * FROM fit_breaks WHERE id = ?1').bind(id).first<Kept>(), json = JSON.stringify(data), stale = () => new Refused('changed_elsewhere', undefined, { current: had?.revision ?? 0 }); if (had && had.account !== me) throw new Refused('bad_request', 'That id is taken.', { field: 'id' }); right(c.body, today, had?.day);
    // (sent twice, or nothing changed: there it is)
    if (had && had.kind === kind && had.day === day && had.last === (to ?? null) && had.data === json) return { stretch: from(had), changed: null }; if ((had?.revision ?? 0) !== revision) throw stale();
    if (!had && (await db.prepare('SELECT count(*) AS n FROM fit_breaks WHERE account = ?1').bind(me).first<number>('n'))! >= MOST) throw new Refused('cannot', `That’s ${MOST} already. Take out one you don’t need first.`);
    const now: Kept = { id, account: me, kind, day, last: to ?? null, data: json, revision: revision + 1 };
    const [r] = await together(db, [db.prepare('INSERT INTO fit_breaks (id, account, kind, day, last, data, revision, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) ON CONFLICT (id) DO UPDATE SET kind = excluded.kind, day = excluded.day, last = excluded.last, data = excluded.data, revision = excluded.revision, updated = excluded.updated WHERE fit_breaks.revision = ?9 AND fit_breaks.account = ?2').bind(id, me, kind, day, now.last, json, now.revision, +c.now, revision), planDue(db, me, +c.now)]); if (!r?.meta.changes) throw stale();
    c.touch(me, 'fitness'); return { stretch: from(now), changed: await again(c, today) };
  },
  async 'breaks.remove'(c) {
    const db = c.env.DB, me = c.actor.account, [r] = await together(db, [db.prepare('DELETE FROM fit_breaks WHERE id = ?1 AND account = ?2').bind(c.params.id, me), planDue(db, me, +c.now)]); if (!r?.meta.changes) throw new Refused('not_found', 'That isn’t here any more.'); c.touch(me, 'fitness'); return { changed: await again(c, dayAt(zoneOr(c.actor.zone), +c.now)) };
  },
};
