// A session as it's kept: its row, its item in the diary, and the workout the two of them come to. Everything that shows one or writes one goes by this.
import { Workout, type Session, type Sport, type Went } from '@inflite/contract';
import { compose, measured, withMins, workoutById, workoutFromId, workoutOf, type AnyWorkout, type Measured, type Used } from '@inflite/fit';
import { iso } from '@inflite/server';
import type { Ctx } from '../env.ts';
import { dataOf, findAll, settled, type Row } from '../store.ts';
import { clip } from '../views/say.ts';
import { addDays, MIN, dayAt, instantOn, weekday } from '../views/when.ts';
import { shaOf } from './bytes.ts';

export interface Kept { id: string; account: string; day: string; sport: Sport; workout: string; why: string | null; eased: string | null; by: 'plan' | 'you' | 'rule' | 'older'; held: number; placed: number | null; state: Session['state']; given: string | null; activity: string | null; went: string | null; revision: number; made: number; updated: number }
const COLS = ['id', 'account', 'day', 'sport', 'workout', 'why', 'eased', 'by', 'held', 'placed', 'state', 'given', 'activity', 'went', 'revision', 'made', 'updated'] as const;

/* ---- workouts ---- */
const cut = (s: unknown, most: number) => typeof s === 'string' ? [...s.trim()].slice(0, most).join('').slice(0, most) : '';
type Loose = { id?: unknown; sport?: unknown; kind?: unknown; name?: unknown; about?: unknown; steps?: unknown };
const between = (v: unknown, low: number, high: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : undefined;
function stepOf(s: Record<string, unknown>): Record<string, unknown> {
  const secs = between(s.secs, 1, 86400), metres = between(s.metres, 1, 1e6), to = between(s.to, 0, 5), cad = Array.isArray(s.cad) && s.cad.length === 2 && s.cad.every(Number.isFinite) ? s.cad.map((x) => Math.min(250, Math.max(20, Math.round(x as number)))) : undefined;
  return { kind: s.kind, ...(secs !== undefined ? { secs: Math.max(1, Math.round(secs)) } : metres !== undefined ? { metres } : { secs: 60 }), from: between(s.from, 0, 5) ?? .65, ...(to === undefined ? {} : { to }), ...(cad ? { cad } : {}), ...(s.name ? { name: cut(s.name, 40) } : {}), ...(s.note ? { note: cut(s.note, 100) } : {}) };
}
/** Any workout, the library's, an engine's or a file's, in the one shape it's kept in: no nulls, and nothing longer than there's room for. */
export function shapeOf(w: Loose | AnyWorkout): Workout {
  const steps = (Array.isArray(w.steps) ? w.steps : []).map((s: Record<string, unknown>) => 'repeat' in s && s.repeat ? { repeat: Math.min(100, Math.max(1, Math.round(Number(s.repeat)) || 1)), steps: (s.steps as Record<string, unknown>[]).map(stepOf) } : stepOf(s));
  return Workout.parse({ id: cut(w.id, 80) || 'session', sport: w.sport, kind: cut(w.kind, 30), name: cut(w.name, 60) || 'Session', about: cut(w.about, 500).replaceAll("'", '’'), steps });
}
/** One that was kept. (What came across from the first generation may have only a name.) */
export function workoutIn(json: string, sport: Sport): Workout { const j = JSON.parse(json) as Loose, p = Workout.safeParse(j); if (p.success) return p.data; try { return shapeOf({ sport, ...j }); } catch { return { id: 'session', sport, kind: cut(j?.kind, 30), name: cut(j?.name, 60) || 'Session', about: '', steps: [] }; } }
/** How many steps it comes to, with every repeat written out, and how long: what anyone sends is looked at before it's worked with. */
export function tooMuch(w: Pick<Workout, 'steps'>): string | null {
  let n = 0, secs = 0; for (const s of w.steps) { const [k, all] = 'repeat' in s ? [s.repeat, s.steps] : [1, [s]]; n += k * all.length; for (const x of all) secs += k * (x.secs ?? (x.metres ?? 0) / 3); }
  return !n ? 'A workout needs at least one step.' : n > 2000 ? 'That’s too many steps for one workout: 2,000 is the most, with every repeat counted.' : secs > 86400 ? 'That’s more than a day long.' : null;
}
/** One of the library's, or one an engine makes from its name. */
export function known(id: string, ftp?: number): Workout | null { const w = /^r2:/.test(id) ? workoutFromId(id, ftp) : workoutById(id) ?? workoutOf(id); return w ? shapeOf({ ...w, id }) : null; }
/** The same kind of session in another length; null when it can't be had in that. */
export function lasting(w: Workout, minutes: number, n: Used): Workout | null {
  if (minutes < 10) return null; const at = /^(rh|r2):([a-z0-9]+):\d+/.exec(w.id);
  if (at) { const x = known(withMins(w.id, Math.round(minutes)), n.ftp) ?? (at[1] === 'r2' ? fromFamily(at[2]!, minutes) : null); return x && Math.abs(measured(x, n).minutes - minutes) <= 3 ? x : null; }
  // fewer of what's repeated, then less of the rest: the warm-up and the hard part both stay
  const steps = structuredClone(w.steps), long = () => measured({ ...w, steps }, n).minutes, sets = () => steps.reduce((m, s) => Math.max(m, 'repeat' in s ? s.repeat : 0), 0); if (long() < minutes) return null;
  while (long() > minutes && sets() > 2) for (const s of steps) if ('repeat' in s && s.repeat > 2) s.repeat--;
  for (let i = 0; i < 40 && long() > minutes; i++) for (const s of steps.flatMap((x) => 'repeat' in x ? x.steps : [x])) if (s.secs) s.secs = Math.max(30, Math.floor(s.secs * .9 / 15) * 15); else if (s.metres && s.metres > 100) s.metres = Math.max(100, Math.floor(s.metres * .9 / 50) * 50);
  const total = long(); return total > minutes + 1 ? null : { ...w, id: cut(`${w.id.replace(/-\d+m$/, '').slice(0, 74)}-${total}m`, 80), name: cut(`${w.name.replace(/, \d+ min$/, '')}, ${total} min`, 60), steps };
}
export const fromFamily = (family: string, minutes: number) => { const w = ['threshold', 'vo2', 'sprint', 'durable', 'long', 'endurance', 'recovery'].includes(family) ? compose(family as 'endurance', Math.round(minutes)) : null; return w && shapeOf(w); };
/** Ridden or run indoors: the same steps, said so. Its id says it too, since that's all there is to tell one by. */
export const INDOORS = /-in$/;
export const indoors = (w: Workout): Workout => ({ ...w, id: `${w.id.slice(0, 77)}-in`, name: cut(`${w.name.slice(0, 51)}, indoors`, 60) });

const HOW: [RegExp, number, string][] = [[/race|event/i, .85, 'Event'], [/recover/i, .5, 'Recovery'], [/vo|max/i, 1.1, 'VO₂ max'], [/threshold|ftp/i, .95, 'Threshold'], [/sweet/i, .9, 'Sweet spot'], [/tempo/i, .8, 'Tempo'], [/sprint|anaerobic/i, 1.3, 'Sprint'], [/strength/i, .5, 'Strength']];
/** What a planned outing in the diary comes to, for a plan that has to work round it: as long as it says, and as hard as it's called. */
export function outingOf(i: Row): Workout { const d = dataOf<'activity'>(i), [, from, kind] = HOW.find(([r]) => r.test(d.effort ?? '')) ?? [0, .65, 'Endurance']; return { id: cut(`item-${i.id}`, 80), sport: d.sport, kind, name: cut(i.title, 60) || 'Session', about: '', steps: [{ kind: 'steady', secs: Math.min(86400, Math.max(60, Math.round((d.minutes ?? (i.starts !== null && i.ends !== null ? (i.ends - i.starts) / MIN : 60)) * 60))), from }] }; }

/* ---- one of them ---- */
/** The day it's on, on their own clock. */
export const dayOfItem = (i: Pick<Row, 'starts' | 'all_day'>, zone: string) => i.starts !== null ? dayAt(zone, i.starts) : i.all_day;
export const live = (i: Row | undefined): i is Row => !!i && i.deleted === null && i.type === 'activity';
/** Moved, renamed, timed or changed since the plan last wrote it, by a person or a rule. */
export const byHand = (s: Pick<Kept, 'held' | 'placed'>, i: Row) => !!s.held || s.placed !== i.version;
/** Workouts that were taken out of a session, newest first, by its id: an Undo puts back only the item, which has no room for one. */
export type Was = { [id: string]: Workout[] | undefined };
/** The workout a session has now. Its item is what a person sees and changes, so where the two say different things, the item is right. (Its minutes only once it's been changed: a new pace makes the same ten kilometres longer, and they're still ten.) */
export function workoutNow(s: Pick<Kept, 'id' | 'workout' | 'sport' | 'placed'>, i: Row, was: Was, n: Used): Workout {
  const w = workoutIn(s.workout, s.sport), d = dataOf<'activity'>(i), long = d.minutes, fits = (x: Workout) => { if (long === undefined || x === w && s.placed === i.version || !x.steps.length) return true; const m = measured(x, n); if (Math.abs(m.minutes - long) <= 1) return true;
    // (as far as it was, and its load still goes with its minutes: it's their pace that's changed since, and not how long it's for)
    return d.distance !== undefined && d.distance === METRES(x) && !!m.load && Math.abs((d.load ?? 0) * m.minutes / m.load - long) <= 2; }, named = (x: Workout) => x.name === cut(i.title, 60);
  if (named(w) && fits(w)) return w; const back = was[s.id]?.find((x) => named(x) && fits(x)); if (back) return back;
  // (called something else, it's still the same session: but asked to be shorter or longer, it is)
  const now = fits(w) ? w : lasting(w, long!, n) ?? (w.steps.length ? w : outingOf(i)); return { ...now, sport: d.sport, name: named(w) ? now.name : cut(i.title, 60) };
}
export const measure = (w: Workout, i: Row | null, n: Used): Measured => { const m = measured(w, n), d = i && dataOf<'activity'>(i); return w.steps.length || !d ? m : { ...m, minutes: Math.round(d.minutes ?? 0), load: Math.round(d.load ?? 0) }; };
/** As it's shown. `activity`: null when whoever's asking may not know of it. */
export function shown(s: Kept, i: Row, zone: string, today: string, was: Was, n: Used, activity: string | null): Session {
  // (what was asked of a day that's been is as it was then, whatever has changed since)
  const workout = s.given && s.state !== 'planned' ? workoutIn(s.given, s.sport) : workoutNow(s, i, was, n);
  const day = dayOfItem(i, zone) ?? s.day, held = byHand(s, i);
  return { id: s.id, version: i.version, day, starts: i.starts === null ? null : iso(i.starts), sport: dataOf<'activity'>(i).sport, workout, is: measure(workout, i, n), why: s.why ?? '', eased: s.eased && !held ? JSON.parse(s.eased) as Session['eased'] : null, held, by: s.by === 'older' ? 'plan' : s.by, state: s.state, activity, went: s.went ? JSON.parse(s.went) as Went : null, revision: s.revision,
    // (the plan makes the first week firm. What's after that is as it stands for now, unless somebody chose it)
    ...(!held && s.state === 'planned' && (s.by === 'plan' || s.by === 'older') && day > addDays(today, 6) ? { light: true as const } : {}) };
}

/* ---- writing one ---- */
/** What a session says for itself when a person chose it. */
export const CHOSEN = 'You chose this one';
const METRES = (w: Workout) => { const all = w.steps.flatMap((s) => 'repeat' in s ? Array.from({ length: s.repeat }, () => s.steps).flat() : [s]); return all.length && all.every((s) => s.metres) ? all.reduce((n, s) => n + s.metres!, 0) : undefined; };
/** Its item, saying what this workout is. `starts`: null for any time that day. */
export function itemOf(base: Row, o: { workout: Workout; day: string; starts: number | null; why: string; numbers: Used }): Row {
  const { workout: w } = o, is = measured(w, o.numbers), metres = METRES(w), { minutes: _m, effort: _e, load: _l, distance: _d, notes: _n, indoor: _i, done: _o, ...rest } = dataOf<'activity'>(base) as Record<string, unknown>;
  return settled({ ...base, title: w.name || 'Session', starts: o.starts, ends: o.starts === null ? null : o.starts + Math.max(1, is.minutes) * MIN, all_day: o.starts === null ? o.day : null, all_day_until: null, data: JSON.stringify({ ...rest, sport: w.sport, planned: true, minutes: Math.min(2880, is.minutes), ...(w.kind ? { effort: w.kind } : {}), load: is.load, ...(metres ? { distance: metres } : {}), ...(o.why ? { notes: clip(o.why, 1000) } : {}), ...(INDOORS.test(w.id) ? { indoor: true } : {}) }) });
}
/** When it begins on that day, by the time they'd like. */
export const usualStart = (at: readonly (string | null)[], day: string, zone: string) => { const t = at[weekday(day) - 1]; return t ? instantOn(zone, day, t) : null; };
const hashed = async (kind: string, ...of: string[]) => `itm_${kind}-${(await shaOf(new TextEncoder().encode(of.join('\n')))).slice(0, 24)}`;
/** The same day and sport is always the same id, so that making it twice makes one. */
export const planId = (account: string, day: string, sport: string) => hashed('fit', account, day, sport), usualId = (account: string, day: string) => hashed('usual', account, day);

/** Where a session of each of these days and sports goes: the plan's id for it, or another when that's been used. `old`: what the plan itself took out from there, which it may have back.
 *  What a person removed is left in the Bin as it was. */
export async function placesFor(db: D1Database, me: string, all: readonly { day: string; sport: string }[]): Promise<{ id: string; old: Row | null }[]> {
  const out: { id: string; old: Row | null }[] = []; let left = [...all.keys()];
  for (let k = 0; left.length; k++) {
    const ids = await Promise.all(left.map((i) => planId(me, all[i]!.day, k ? `${all[i]!.sport} ${k}` : all[i]!.sport))), [items, { results }] = await Promise.all([findAll(db, ids), db.prepare('SELECT id FROM fit_sessions WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(ids)).all<{ id: string }>()]), rows = new Set(results.map((r) => r.id));
    left = left.filter((i, n) => { const id = ids[n]!, old = items.get(id) ?? null; if (rows.has(id) || old && (old.deleted === null || old.gone === null || old.owner !== me)) return true; out[i] = { id, old }; return false; });
  }
  return out;
}

/** Rows as they'll be, each with the revision it was read at (null: there was none). If one has moved on since, nothing is written. */
export function putRows(db: D1Database, rows: { now: Kept; was: number | null }[], drop: Kept[] = []): D1PreparedStatement[] {
  if (!rows.length && !drop.length) return []; const each = (k: string) => `json_extract(w.value, '$.${k}')`;
  return [db.prepare("INSERT INTO guard (ok) SELECT NOT EXISTS (SELECT 1 FROM json_each(?1) w LEFT JOIN fit_sessions f ON f.id = json_extract(w.value, '$[0]') WHERE coalesce(f.revision, -1) <> json_extract(w.value, '$[1]'))").bind(JSON.stringify([...rows.map((r) => [r.now.id, r.was ?? -1]), ...drop.map((r) => [r.id, r.revision])])),
    ...drop.length ? [db.prepare('DELETE FROM fit_sessions WHERE id IN (SELECT value FROM json_each(?1))').bind(JSON.stringify(drop.map((r) => r.id)))] : [],
    ...rows.length ? [db.prepare(`INSERT INTO fit_sessions (${COLS.join(', ')}) SELECT ${COLS.map(each).join(', ')} FROM json_each(?1) w WHERE true ON CONFLICT (id) DO UPDATE SET ${COLS.filter((k) => k !== 'id' && k !== 'account' && k !== 'made').map((k) => `${k} = excluded.${k}`).join(', ')}`).bind(JSON.stringify(rows.map((r) => r.now)))] : []];
}
/** Keeps what a session's workout was, so that an Undo has it to put back: from `was`, as it was read, to `now`. Only the sessions that differ are written, as another may have been changed since. Null when none do. */
export function keepWas(db: D1Database, account: string, was: Was, now: Was): D1PreparedStatement | null {
  const news = Object.fromEntries([...new Set([...Object.keys(was), ...Object.keys(now)])].filter((id) => JSON.stringify(was[id]) !== JSON.stringify(now[id])).map((id) => [id, now[id] ?? null])); if (!Object.keys(news).length) return null;
  return db.prepare("UPDATE fit_people SET told = json_set(told, '$.was', json_patch(coalesce(json_extract(told, '$.was'), '{}'), ?2)) WHERE account = ?1").bind(account, JSON.stringify(news));
}
export const added = (was: Was, id: string, w: Workout): Was => ({ ...was, [id]: [w, ...(was[id] ?? []).filter((x) => JSON.stringify(x) !== JSON.stringify(w))].slice(0, 4) });
export const rowFor = (c: Ctx, o: Pick<Kept, 'id' | 'day' | 'sport' | 'by'> & Partial<Kept> & { workout: string }): Kept => ({ account: c.actor.account, why: null, eased: null, held: 0, placed: null, state: 'planned', given: null, activity: null, went: null, revision: 0, made: +c.now, updated: +c.now, ...o });
