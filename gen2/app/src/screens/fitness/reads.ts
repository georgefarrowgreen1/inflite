// What Fitness's front page, its plan and a session ask InFlite for, and every change they make. No other file of theirs names a route, so
// that a change to one is a change here. What can be done with no connection is a change to an item, which waits; the rest is a call.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { AnswerOf, Check, FitBrief, Fitness, Season, SendBody, Session, Stretch, Went } from '@inflite/contract';
import { say } from '@inflite/ui';
import { answer, call, changes, did, echoed, failed, items, newId, online, refresh, useRoute, type CallFailed, type Read } from '../../data.ts';
import { putBack } from '../../parts/acts.tsx'; import { nowHere } from '../../parts/now.ts'; import { useHome, type Home } from '../../parts/rooms.tsx'; import { addDays, instantOn, timeAt } from '../../parts/words.ts';
import { badStart, movedSaid } from './week.ts';

/** Where their Fitness lives: here, or still in the older InFlite. */
export const useFitnessHome = (): Home => useHome('fitness.get');
/** Whether Astra's here for them, and not the older one. For something that would open it. */
export const useAstra = (): Home['is'] => useHome('astra.home').is;

/* ---- reading ---- */
export const useFitness = () => useRoute('fitness.get', {}), useTraining = (from: string) => useRoute('fitness.week', { query: { from } }, { hold: true });
/** Sessions and phases from one day up to, but not including, another. A week's own answer has only its seven days. (`from` is a Monday. An answer has 120 days
 *  at most, and a session in a plan that begins some weeks from now can be moved from further off than that: the rest is asked for too) */
export function usePlan(from: string, to: string): Read<AnswerOf<'plan.get'>> {
  const mid = addDays(from, 119), far = mid < to, a = useRoute('plan.get', { query: { from, to: far ? mid : to } }), b = useRoute('plan.get', far ? { query: { from: mid, to } } : null); if (!far) return a;
  const { data, ...of } = bothOf(a, b); return { ...of, data: data && { ...data[0], sessions: data.flatMap((x) => x.sessions), weeks: data.flatMap((x) => x.weeks) } };
}
export const useLately = (limit = 3) => useRoute('fitness.activities', { query: { limit } });
/** (somebody who's out several times a day has more in six weeks than one answer holds) */
export function useDone(from: string, to: string): Read<{ activities: FitBrief[] }> {
  const query = { from, to, limit: 100 }, a = useRoute('fitness.activities', { query }), cursor = a.data?.next, b = useRoute('fitness.activities', cursor ? { query: { ...query, cursor } } : null);
  return { ...a, data: !a.data || cursor && b.waiting ? undefined : { activities: [...a.data.activities, ...b.data?.activities ?? []] }, waiting: a.waiting || b.waiting };
}
export const useForm = (from: string, to: string) => useRoute('fitness.progress', { query: { from, to } }, { hold: true });
export const useSources = () => useRoute('connections.list', {}, { fresh: 60e3 });
export const useSession = (id: string) => useRoute('session.get', { params: { id } });
export const useWorkouts = (sport: Session['sport']) => useRoute('workouts.list', { query: { sport } });
/** The hours of a day where home is, or nothing when that isn't known, or it's done indoors. */
export const useSky = (day: string | null) => useRoute('weather.get', day ? { query: { day } } : null);
/** Two answers to one screen, when it can't be drawn without both. */
export const bothOf = <A, B>(a: Read<A>, b: Read<B>): Read<[A, B]> => ({ data: a.data !== undefined && b.data !== undefined ? [a.data, b.data] : undefined, error: a.error ?? b.error, waiting: a.waiting || b.waiting, stale: a.stale || b.stale, at: Math.min(a.at || b.at, b.at || a.at), refresh: async () => { await Promise.all([a.refresh(), b.refresh()]); } });

/* ---- changing ---- */
/** A change made here that InFlite hasn't had yet, because there's no connection. */
export const waits = (id: string): boolean => !online.value && changes.value.has(id);
const again = () => { void echoed(); };
type Of = Pick<Session, 'id' | 'workout' | 'is'>;
/** Puts it on a day, at a time or at none. It shows straight away, waits for a connection if there isn't one, and can be undone. */
export function move(s: Of, day: string, time: string | null): boolean {
  const { zone, today } = nowHere(), starts = time && instantOn(zone, day, time);
  try { did(movedSaid(s.workout.name, day, today, time ?? undefined), items.change(s.id, starts ? { allDay: null, starts, ends: new Date(Date.parse(starts) + s.is.minutes * 6e4).toISOString() } : { starts: null, ends: null, allDay: day })); return true; } catch (e) { say(failed(e).message); return false; }
}
/** …keeping the time of day it had, unless that's gone by. */
export function moveDay(s: Of, starts: string | null | undefined, day: string): boolean { const { zone, now } = nowHere(), time = starts ? timeAt(zone, starts) : null; return move(s, day, time && !badStart(day, time, zone, now) ? time : null); }
export function rest(s: Of, day: string): boolean { const { today } = nowHere(); try { did(day === today ? 'Rest today, then' : `“${s.workout.name}” is taken out`, items.remove(s.id)); return true; } catch (e) { say(failed(e).message); return false; } }
/** As it is on InFlite this moment: what's on this device may be a change behind, and a change says which one it's made to. */
const nowOf = async (id: string) => (await call('session.get', { params: { id } })).session;
type Whole = AnswerOf<'session.get'>['instead'][number]['workout'];
const receipt = (text: string, journal: string) => { again(); say(text, () => { void putBack(journal); }); };
/** What it could be made instead, asked again: what's kept here may be from before it was changed. */
export const instead = async (id: string) => (await call('session.get', { params: { id } })).instead;
export async function swap(id: string, workout: string | Whole): Promise<void> { const { version } = await nowOf(id), { session: s, journal } = await call('session.change', { params: { id }, body: { version, workout } }); receipt(`It’s “${s.workout.name}” now`, journal); }
/** Lets the plan have it back. */
export async function giveBack(id: string): Promise<void> { const { version } = await nowOf(id), { session: s, journal } = await call('session.change', { params: { id }, body: { version, free: true } }); receipt(`Your plan has it back: “${s.workout.name}”`, journal); }
/** How one went that nothing was recorded for. What it means for the plan, when it means something, is what's given. */
export async function went(id: string, how: Pick<Went, 'completion' | 'reason' | 'effort'>): Promise<string | null> { const { revision } = await nowOf(id), { next } = await call('session.went', { params: { id }, body: { ...how, revision } }); again(); return next; }
export async function felt(activity: string, effort: number): Promise<void> { await feltIt(activity, effort); again(); }
/** …and nothing's asked again for it: whoever says it does that. */
export async function feltIt(activity: string, effort: number): Promise<void> { const { version } = await call('fitness.activity', { params: { id: activity } }); await call('fitness.change', { params: { id: activity }, body: { version, effort } }); }
export async function tell(day: string, check: Check): Promise<string | null> { const { changed } = await call('fitness.check', { params: { day }, body: check }); again(); return changed; }
/** What's planned from tomorrow goes, and comes back if it's undone. */
export async function endPlan(): Promise<void> {
  const { data: f } = await answer('fitness.get', {}), was = f.settings.plan, set = async (plan: Fitness['settings']['plan']) => { const now = await call('fitness.get', {}); await call('fitness.set', { body: { version: now.version, settings: { plan } } }); again(); };
  await set({ is: 'none' }); say('Your plan has ended', was.is === 'none' ? undefined : () => { void set(was).then(() => say('Your plan is back'), (e: unknown) => say(failed(e).message)); });
}

/* ---- the season ---- */
export const useSeason = (on = true) => useRoute('season.get', on ? {} : null);
/** What one that's done did for them. */
export const useAfter = (id: string | null) => useRoute('fitness.after', id ? { params: { id } } : null);
export type Ask = SendBody<'season.try'>; export interface Tried { season: Season; says: string[]; days?: number[] }
/** What the year would be, asked a moment after they've stopped changing it. What was last said stays until there's something else to say. */
export function useTry(ask: Ask | null): { of: Tried | null; /** it's of what's asked now */ ready: boolean; error: CallFailed | null; /** asks once more, where it couldn't be worked out */ again: () => void } {
  const key = ask ? JSON.stringify(ask) : '', [got, set] = useState<{ key: string; of: Tried | null; error: CallFailed | null }>({ key: '', of: null, error: null }), first = useRef(true), up = online.value, [n, more] = useState(0);
  useEffect(() => { if (!key) return; let on = true; const t = setTimeout(() => { call('season.try', { body: JSON.parse(key) as Ask }).then((of) => { if (on) set({ key, of, error: null }); }, (e: unknown) => { if (on) set((was) => ({ key, of: was.of, error: failed(e) })); }); }, first.current ? 0 : 250); first.current = false; return () => { on = false; clearTimeout(t); }; }, [key, up, n]);
  return { again: () => { set((was) => ({ ...was, key: '', error: null })); more(n + 1); }, of: got.of, ready: !!key && got.key === key && !got.error, error: got.key === key ? got.error : null };
}
type New = Omit<Stretch, 'id' | 'revision'>; const keep = (id: string, revision: number, s: New) => call('breaks.set', { params: { id }, body: { revision, ...s } }), drop = (id: string) => call('breaks.remove', { params: { id } });
const wrong = (e: unknown) => say(failed(e).message), undo = (go: () => Promise<unknown>) => () => { void go().then(() => { again(); say('It’s as it was'); }, wrong); };
/** Says they're away, busy, ill or hurt, or changes it (`was`). The plan goes round it, and there's a way back. */
export const breakId = () => `brk_${newId('key')}`;
/** `fresh`: a new one's id, the same however often it's pressed, so that an answer that got lost doesn't make two. */
export async function setBreak(s: New, was: Stretch | null, text?: string, fresh?: string): Promise<void> {
  const id = was?.id ?? fresh ?? breakId(), r = await keep(id, was?.revision ?? 0, s); again(); say([text, r.changed ?? (text ? null : 'Your plan’s changed')].filter(Boolean).join('. '), undo(() => { if (!was) return drop(id); const { id: _, revision: __, ...old } = was; return keep(id, r.stretch.revision, old); }));
}
export async function dropBreak(was: Stretch, text: string): Promise<void> { const { id, revision: _, ...old } = was, r = await drop(id); again(); say([text, r.changed].filter(Boolean).join('. '), undo(() => keep(id, 0, old))); }
/** The time they have, day by day, and the plan with it. */
export async function setDays(days: number[]): Promise<void> {
  const f = await call('fitness.get', {}), was = f.settings.days, set = async (d: number[], version: number) => { const r = await call('fitness.set', { body: { version, settings: { days: d } } }); again(); return r; };
  await set(days, f.version); say('Your season’s changed', undo(async () => { const now = await call('fitness.get', {}); await set(was, now.version); }));
}
/** The day they last said not to be asked how they are, which this device keeps. */
const LATER = 'ifl2:fit-ask'; export const laterOn = (): string | null => { try { return localStorage.getItem(LATER); } catch { return null; } }, notToday = (today: string): void => { try { localStorage.setItem(LATER, today); } catch { /* storage is off: it's asked again */ } };
