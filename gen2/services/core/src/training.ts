// The steps of a plan that are about someone's training: a session with a workout of its own, how one went, a number and what the plan goes by. Each
// is done the way their own Fitness page does it, so it's checked and undone the same way. What's said of one is ./told.ts's.
import { Refused, may, type FitSettings, type NumberEntry, type Session, type Workout } from '@inflite/contract';
import type { Ctx } from './env.ts';
import { aimOf, changeGoal, goalNow } from './fitness/goals.ts';
import { fitnessHome } from './fitness/home.ts';
import { known } from './fitness/kept.ts';
import { numbersSaid } from './fitness/form.ts';
import { NUMBERS, checkNumber, numberViews } from './fitness/numbers.ts';
import { countedIn, replanned } from './fitness/plan.ts';
import { changeRace, dropRace, raceNow, saidOfRace } from './fitness/races.ts';
import { addSession, lastSaid, sessionFor, sessionNow, sessionViews, sessionsOf } from './fitness/sessions.ts';
import { changeSettings, settingsOf } from './fitness/settings.ts';
import type { Step } from './gone.ts';
import { type Why } from './store.ts';
import { trainingSaid, type Clock } from './told.ts';
import { addDays, dayAt, isDay, zoneOr } from './views/when.ts';

export type Training = NonNullable<Step['training']>;
const NONE = 'There’s no training in this InFlite yet. It begins once they’ve opened Fitness here.', SINCE = 'It’s been changed since this was suggested.';
/** What each was when it was put forward, so that a yes is to that and nothing else. */
interface Over { id: string; version: number; name: string }
const todayOf = (c: Ctx) => dayAt(zoneOr(c.actor.zone), +c.now), here = async (c: Ctx) => { if (await fitnessHome(c.env.DB, c.actor.account) !== 'here') throw new Refused('cannot', NONE); };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** A step that makes sense, with the workout whole and what it would take the place of. `others`: the ones before it in the plan. (`ours`: it's one of InFlite's own, word for word, so nobody else wrote anything in it) */
export async function trains(c: Ctx, s: Step, others: Step[]): Promise<Step> {
  const t = s.training; if (!t) throw new Refused('bad_request', 'A step about training needs to say what.', { field: 'training' }); if (!may(c.actor, 'rides:read')) throw new Refused('not_allowed'); await here(c);
  if (t.what === 'session') {
    if (isDay(t.day)) await countedIn(c, [t.day]); const f = await sessionFor(c, t), over: Over | null = f.there && { id: f.there.id, version: f.there.version, name: f.there.workout.name };
    if (others.some((o) => o.training?.what === 'session' && o.training.day === t.day && typeof o.training.workout !== 'string' && o.training.workout.sport === f.workout.sport)) throw new Refused('bad_request', 'There’s one session a day for each sport. Put them together, or on another day.', { field: 'day' });
    return { ...s, training: { ...t, workout: f.workout }, args: { over, ...f.is, ftp: f.ftp ?? null, starts: f.starts, ours: same(known(f.workout.id, f.ftp), f.workout) } };
  }
  if (t.what === 'went') { const was = s.target ? await sessionNow(c, s.target) : null; if (!was) throw new Refused('not_found', 'That session isn’t here any more.'); if (was.day > todayOf(c)) throw new Refused('cannot', 'That one’s still to come.', { field: 'id' }); return { ...s, args: { revision: was.revision, name: was.workout.name, day: was.day } }; }
  if (t.what === 'number') {
    const value = checkNumber(t.name, t.value, t.day, todayOf(c)), all = await numbersSaid(c), was = counts(all, t.name, t.day)?.value ?? null; if (was === value) throw new Refused('cannot', `Their ${NUMBERS[t.name].name} is that already.`); return { ...s, training: { ...t, value }, args: { was } };
  }
  if (t.what === 'goal') {
    const was = s.target ? await goalNow(c, s.target) : null; if (s.target && !was) throw new Refused('not_found', 'That goal isn’t here any more.'); const { what, ...g } = t, sum = g.kind !== 'ftp' && g.kind !== 'kilo', next = aimOf({ ...g, value: g.kind === 'kilo' ? Math.round(g.value * 100) / 100 : Math.round(g.value) });
    if (!sum && (next.per || next.sport)) throw new Refused('bad_request', 'That goal’s a number to reach, so it has no sport and isn’t for each week.', { field: next.per ? 'per' : 'sport' }); if (next.per && next.by) throw new Refused('bad_request', 'Give it a day to be done by, or say it’s for each week, month or year. Not both.', { field: 'by' });
    if (next.value <= 0) throw new Refused('bad_request', 'Choose something more than nothing.', { field: 'value' }); if (next.by && next.by < todayOf(c)) throw new Refused('bad_request', 'That day has gone. Choose one that’s still to come.', { field: 'by' }); if (was && same(was, next)) throw new Refused('cannot', 'That goal is that already.'); return { ...s, training: { what, ...next }, args: { was } };
  }
  if (t.what === 'race') {
    const now = s.target ? await raceNow(c, s.target) : null; if (s.target && !now) throw new Refused('not_found', 'That race isn’t here any more.'); if (now && now.day < todayOf(c)) throw new Refused('cannot', 'That race has been.', { field: 'id' }); const was = now && saidOfRace(now), { what, ...r } = t, day = r.starts ? dayAt(zoneOr(c.actor.zone), Date.parse(r.starts)) : r.day, next = saidOfRace({ ...r, day });
    if (day < todayOf(c)) throw new Refused('bad_request', 'That day has gone. Choose one that’s still to come.', { field: 'day' }); if (!next.matters && !was) throw new Refused('bad_request', 'Say how much it matters: main, some or fun.', { field: 'matters' }); if (was && same(was, next)) throw new Refused('cannot', 'That race is that already.'); return { ...s, training: { what, ...next }, args: { was, ...(now ? { revision: now.revision } : {}) } };
  }
  if (t.what === 'let-go') {
    if (!s.target) throw new Refused('bad_request', 'Say which one.', { field: 'of' }); if (t.of === 'goal') { const was = await goalNow(c, s.target); if (!was) throw new Refused('not_found', 'That goal isn’t here any more.'); return { ...s, args: { was } }; }
    const now = await raceNow(c, s.target); if (!now) throw new Refused('not_found', 'That race isn’t here any more.'); if (now.day < todayOf(c)) throw new Refused('cannot', 'That race has been.', { field: 'id' }); if (!now.item) throw new Refused('cannot', 'They’ve taken that race out of their diary already, so removing it is for them to do in InFlite.'); return { ...s, args: { was: saidOfRace(now), revision: now.revision } };
  }
  const { settings } = await settingsOf(c.env.DB, c.actor.account), { what: _, ...said } = t, next = Object.fromEntries(Object.entries(said).filter(([k, v]) => v !== undefined && !same(v, settings[k as keyof FitSettings]))) as Partial<FitSettings>;
  if (!Object.keys(next).length) throw new Refused('cannot', 'That’s how it is already.'); return { ...s, training: { what: 'settings', ...next } as Training, args: { was: wasOf(settings, next) } };
}
const counts = (all: NumberEntry[], name: string, day: string) => all.filter((e) => e.what === name && e.day <= day).sort((a, b) => a.day < b.day ? 1 : -1)[0], wasOf = (now: FitSettings, next: object) => Object.fromEntries(Object.keys(next).map((k) => [k, now[k as keyof FitSettings]]));
export const saidOf = (s: Step, c: Clock, today: string): string => trainingSaid(s.training!, s.args ?? {}, c, today);

/** Those whose session isn't as it was when it was put forward. Looked at before any is done, as the plan makes way for each and moves others about. */
export async function stale(c: Ctx, steps: Step[]): Promise<Set<string>> {
  const out = new Set<string>(); await countedIn(c, steps.flatMap((s) => s.do === 'training' && s.training?.what === 'session' ? [s.training.day] : [])); for (const s of steps) { const t = s.training; if (s.do !== 'training' || t?.what !== 'session') continue; const over = s.args?.over as Over | null, w = t.workout as Workout, now: Session | undefined = (await sessionsOf(c, t.day, addDays(t.day, 1))).find((x) => x.sport === w.sport && x.state === 'planned'); if ((now?.id ?? null) !== (over?.id ?? null) || now && now.version !== over!.version) out.add(s.id); }
  return out;
}
/** Does one, as the person. Answers with the session, when it's about one. */
export async function train(c: Ctx, s: Step, why: Why): Promise<string | undefined> {
  await here(c); const t = s.training!, db = c.env.DB, ours = (id: string | null | undefined) => id ? db.prepare('UPDATE journal SET plan = ?2, by = ?3, app = ?4, why = ?5 WHERE id = ?1').bind(id, why.plan ?? null, why.by ?? 'token', why.app ?? null, why.text ?? null).run() : null;
  if (t.what === 'session') { const { at, journal } = await addSession(c, { day: t.day, workout: t.workout, ...(t.starts ? { starts: t.starts } : {}) }); await ours(journal); return at; }
  if (t.what === 'went') {
    const id = s.target!, before = await lastSaid(c, id), { what: _, ...went } = t; await sessionViews['session.went']({ ...c, params: { id }, body: { ...went, revision: Number(s.args?.revision) } } as unknown as Parameters<typeof sessionViews['session.went']>[0]); const { results } = await db.prepare('SELECT id FROM journal WHERE item = ?1 ORDER BY at DESC, rowid DESC LIMIT 1').bind(id).all<{ id: string }>(); if (results[0]?.id !== before) await ours(results[0]?.id); return id;
  }
  if (t.what === 'number') {
    if ((counts(await numbersSaid(c), t.name, t.day)?.value ?? null) !== s.args?.was) throw new Refused('cannot', SINCE); await ours((await numberViews['fitness.number.set']({ ...c, params: { what: t.name, day: t.day }, body: { value: t.value } } as unknown as Parameters<typeof numberViews['fitness.number.set']>[0])).journal); return undefined;
  }
  // (its id is the step's own, so that a yes that's sent twice sets one goal and not two)
  const its = (kind: string) => s.target ?? `${kind}_${why.plan ?? crypto.randomUUID()}-${s.id}`.slice(0, 80);
  if (t.what === 'goal' || t.what === 'let-go' && t.of === 'goal') { if (!same(s.target ? await goalNow(c, s.target) : null, s.args?.was ?? null)) throw new Refused('cannot', SINCE); await ours(await changeGoal(c, its('goal'), t.what === 'goal' ? aimOf(t) : null)); return undefined; }
  if (t.what === 'race' || t.what === 'let-go') { if (s.target && (await raceNow(c, s.target))?.revision !== s.args?.revision) throw new Refused('cannot', SINCE); const r: { journal?: string; item?: string } = t.what === 'race' ? await changeRace(c, its('rac'), saidOfRace(t)) : await dropRace(c, s.target!); await ours(r.journal); return r.item; }
  const { what: _, ...next } = t, { settings } = await settingsOf(db, c.actor.account); if (!same(wasOf(settings, next), s.args?.was)) throw new Refused('cannot', SINCE); await ours(await changeSettings(c, next as Partial<FitSettings>)); return undefined;
}
/** The plan, made again once round all the sessions these put in. */
export const roundThem = async (c: Ctx, steps: Step[]): Promise<void> => { if (steps.some((s) => s.training?.what === 'session')) await replanned(c, todayOf(c)); };
