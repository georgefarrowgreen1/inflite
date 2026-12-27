// What the older Fitness left on this device: changes it never sent, and a ride that was paused and not saved. Its pages in InFlite
// share this address, so its database, `fitness`, is in reach. Nothing else opens what's here, for Fitness or for Astra. Only the
// person whose it is ever has it read, and nothing the older one wrote is changed: what's become of it is noted beside it, under keys
// that one never asks for. So it can all be done again, and going back to the older pages finds them as they were.
import type { Check, FitSettings, Fitness, NumberName, Workout, WorkoutStep } from '@inflite/contract';
import { CallFailed, failed, type Call } from '@inflite/client';
import { dayOf, oldDay, toWall } from '@inflite/fit/wall.ts';
import type { LiveRide } from '@inflite/fit';
import { load } from '../../load.ts';
import type { SaveRide } from '../rides.ts';
import { addDays, dateName, listOf } from '../words.ts';

/** `changes`: what it never sent, in words to put after "This device has changes the older Fitness never sent, from 3 March:" ("your FTP", "your week"), when the
 *  last was made, and sending them; `send` says in words what went wrong, and can be tried again. `ride`: one that wasn't saved, and whose it is to save: a ride with
 *  a world in it is Astra's. `on`: it's being ridden at this moment, in another tab. */
export interface LeftHere { changes: { parts: string[]; at: number; send(): Promise<void> } | null; ride: { start: number; metres: number; for: 'ride' | 'astra'; on?: true } | null }

/* ---- what the older one keeps there ---- */
/** Its own store, by its keys. */
export interface OldStore { keys(): Promise<IDBValidKey[]>; get(key: IDBValidKey): Promise<unknown>; put(key: IDBValidKey, value: unknown): Promise<void>; drop(keys: IDBValidKey[]): Promise<void> }
type Day = { [midnight: string]: unknown };
/** Everything it had for them, whole, and which parts of that had changed. `base`: the workouts it last had in step. */
export interface Box { v: 1; id: string; parts: string[]; at: number; base: string[]; data: { profile?: { set?: string[]; ftpLog?: [number, number, number][] } & Record<string, unknown>; plan?: { id: string; start: number } | null; swaps?: Day; feel?: Day; workouts?: OldWorkout[]; prefs?: { ask?: boolean; nights?: string; examples?: boolean };
  rhythm?: { days: number[]; run?: boolean; swim?: boolean; lean?: string; objective?: string; mode?: string; level?: string; start?: number } | null } }
interface OldWorkout { id: string; sport?: string; kind?: string; name?: string; about?: string; steps: ({ repeat: number; steps: Partial<WorkoutStep>[] } | Partial<WorkoutStep>)[] }
interface Paused { ride: LiveRide; name?: string }
const OUTBOX = 'me:outbox', LAST = 'me:last', RIDE = 'ride-in-progress', RIDE_TAKEN = 'ride-in-progress-taken', OUTBOX_TAKEN = 'outbox-taken';
const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x), num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x), same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const parsed = (raw: unknown): unknown => { if (typeof raw !== 'string') return raw; try { return JSON.parse(raw); } catch { return null; } };
const PARTS: Record<string, string> = { profile: 'your numbers', plan: 'your plan', rhythm: 'your week', swaps: 'sessions you changed', feel: 'how you felt', workouts: 'workouts of yours', prefs: 'your settings' };
/** What it hadn't sent, if it's theirs: it keeps one, whoever's it is. */
function boxOf(raw: unknown, id: string): Box | null {
  const b = parsed(raw); if (!obj(b) || b.v !== 1 || b.id !== id || !obj(b.data) || !num(b.at)) return null; const parts = (Array.isArray(b.parts) ? b.parts : []).filter((p) => p in PARTS);
  return parts.length ? { ...b, parts, base: Array.isArray(b.base) ? b.base : [] } as unknown as Box : null;
}
/** A ride with something in it to save: two readings at least, as the older one has it. */
function pausedOf(raw: unknown): (Paused & { n: number }) | null { if (!obj(raw) || !obj(raw.ride) || !num(raw.ride.start) || !obj(raw.ride.s) || !Array.isArray(raw.ride.s.t)) return null; const n = raw.ride.s.t.length; return n < 2 ? null : { ...raw as unknown as Paused, n }; }

/* ---- what would go across ---- */
type Seen = Pick<Fitness, 'settings' | 'numbers'>;
/** What of it isn't here, as InFlite's own requests want it. */
export interface Across { numbers: { what: NumberName; day: string; value: number }[]; settings: Partial<FitSettings>; checks: { day: string; check: Check }[]; workouts: Workout[]; /** a day from today on, and what they put there: one of theirs or the library's, by its older id. Null is a rest */ swaps: { day: string; to: string | null }[] }
/** Its name for each number, the least and most it may be, and what it's called when it goes. */
const NUMBERS: [NumberName, string, number, number, string][] = [['ftp', 'ftp', 50, 600, 'your FTP'], ['weight', 'weight', 25, 250, 'your weight'], ['height', 'heightCm', 100, 235, 'your height'], ['heart', 'lthr', 80, 230, 'your threshold heart rate'], ['max', 'maxHr', 90, 240, 'your highest heart rate'], ['rest', 'restHr', 25, 120, 'your resting heart rate'], ['run', 'runPace', 120, 900, 'your running pace'], ['swim', 'css', 40, 300, 'your swimming pace']];
const SPORTS = ['ride', 'run', 'swim', 'walk', 'strength', 'row', 'other'] as const, KINDS = ['warmup', 'work', 'steady', 'rest', 'cooldown', 'free'] as const, AIMS = ['balanced', 'endurance', 'threshold', 'topend'] as const, LEVELS = ['none', 'some', 'regular', 'lots'] as const, PROGRAMMES = ['sportive', 'ftp', 'base', '10k', 'tri'] as const, LEANS: Record<string, FitSettings['aim']> = { endurance: 'endurance', punch: 'topend' };
const one = <T extends string>(all: readonly T[], x: unknown): T | undefined => all.find((y) => y === x), within = (x: unknown, lo: number, hi: number): number | undefined => num(x) ? Math.min(hi, Math.max(lo, x)) : undefined, words = (x: unknown, most: number) => (typeof x === 'string' ? x : '').trim().slice(0, most);
const bare = <T extends object>(x: T): T => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined && v !== '')) as T;
function stepOf(s: Partial<WorkoutStep>): WorkoutStep {
  const secs = within(s.secs, 1, 86400), metres = secs === undefined ? within(s.metres, 1, 1e6) : undefined, cad = Array.isArray(s.cad) && s.cad.length === 2 && s.cad.every((c) => num(c) && c >= 20 && c <= 250) ? s.cad.map(Math.round) as [number, number] : undefined;
  return bare({ kind: one(KINDS, s.kind) ?? 'work', secs: secs !== undefined ? Math.max(1, Math.round(secs)) : metres === undefined ? 60 : undefined, metres, from: within(s.from, 0, 5) ?? .6, to: within(s.to, 0, 5), cad, name: words(s.name, 40), note: words(s.note, 100) });
}
const some = <T>(all: T[]): T[] => (Array.isArray(all) ? all : []).filter(obj).slice(0, 300) as T[];
/** One of its workouts, as InFlite keeps one. `id`: what it goes by here. */
export const workoutFrom = (w: OldWorkout, id: string): Workout => ({ id, sport: one(SPORTS, w.sport) ?? 'ride', kind: words(w.kind, 30) || 'Yours', name: words(w.name, 60) || 'My workout', about: words(w.about, 500), steps: some(w.steps).map((s) => 'repeat' in s ? { repeat: Math.round(within(s.repeat, 1, 100) ?? 1), steps: some(s.steps).map(stepOf) } : stepOf(s)) });
/** (the same id its own workouts have when Fitness itself moves, so that one brought twice is one) */
const mine = (id: string) => `itm_wk-${id}`;
/** A time it could have written: its days are midnights, where the phone was. */
const time = (x: unknown): x is number => num(x) && x > 0 && x < 1e14, dated = (all: unknown, zone: string): [string, unknown][] => obj(all) ? Object.entries(all).flatMap(([k, v]) => time(Number(k)) ? [[oldDay(Number(k), zone), v]] : []) : [];

/** What of its changes to send, going by what's here. What's been changed here since is newer, and is left as it is: a number they've given for a later day, a plan begun after,
 *  and anything that's different from when these were first found (`seen`). */
export function acrossOf(box: Box, here: Fitness, zone: string, now: number, seen: Seen = here): Across {
  const { data } = box, has = (p: string) => box.parts.includes(p), today = dayOf(toWall(now, zone)), early = (day: string) => day < today ? day : today, made = early(dayOf(toWall(box.at, zone))), out: Across = { numbers: [], settings: {}, checks: [], workouts: [], swaps: [] };
  if (has('profile') && obj(data.profile)) for (const [what, k, lo, hi] of NUMBERS) {
    // (only what they gave themselves: the rest it worked out from their rides, as InFlite does. An FTP says which day it's from)
    if (!data.profile.set?.includes(k)) continue; const log = what === 'ftp' && Array.isArray(data.profile.ftpLog) ? data.profile.ftpLog.findLast((x) => Array.isArray(x) && x[2] && time(x[0]) && num(x[1])) : undefined, value = log ? log[1] : data.profile[k]; if (!num(value) || value < lo || value > hi) continue;
    const day = log ? early(oldDay(log[0], zone)) : made, is = here.numbers[what], was = seen.numbers[what]; if (is && (is.value === value || is.how === 'you' && (is.since > day || !same(is, was)))) continue; out.numbers.push({ what, day, value });
  }
  const set = <K extends keyof FitSettings>(k: K, v: FitSettings[K] | undefined) => { if (v !== undefined && !same(v, here.settings[k]) && same(here.settings[k], seen.settings[k])) out.settings[k] = v; };
  const r = obj(data.rhythm) && Array.isArray(data.rhythm.days) && data.rhythm.days.length === 7 ? data.rhythm : null, was = here.settings.plan, id = one(PROGRAMMES, data.plan?.id);
  const plan: FitSettings['plan'] | undefined = id && time(data.plan?.start) ? { is: 'programme', id, from: oldDay(data.plan.start, zone) } : data.plan ? undefined : r ? { is: 'rhythm', since: time(r.start) ? oldDay(r.start, zone) : was.is === 'rhythm' ? was.since : made } : data.rhythm ? undefined : { is: 'none' }, begun = was.is === 'rhythm' && was.since > made && !same(plan, was);
  // (only a rhythm's day says when it was chosen: a programme may be for weeks ahead)
  if (!begun) {
    if (has('rhythm') && r) { set('days', r.days.map((x) => Math.round(within(x, 0, 480) ?? 0))); set('run', r.run === true); set('swim', r.swim === true); set('aim', one(AIMS, r.objective) ?? LEANS[r.lean ?? ''] ?? 'balanced'); set('mode', r.mode === 'hold' ? 'hold' : 'build'); set('level', one(LEVELS, r.level)); }
    if (has('plan') || has('rhythm') && !data.plan) set('plan', plan);
    // (days that have been say for themselves what was done, and the plan's asked for no further ahead than this)
    if (has('swaps')) for (const [day, to] of dated(data.swaps, zone)) if (day >= today && day < addDays(today, 118) && (to === null || typeof to === 'string')) out.swaps.push({ day, to });
  }
  // (its maps and units aren't sent: both are InFlite's own here)
  if (has('prefs') && obj(data.prefs)) { set('ask', data.prefs.ask !== false); set('examples', data.prefs.examples === true); if (here.settings.nights !== 'you') set('nights', data.prefs.nights === 'apple' ? 'apple-health' : data.prefs.nights === 'garmin' ? 'garmin' : 'auto'); }
  // (it doesn't say which days hadn't gone, so it's the fortnight before the last: the same again changes nothing)
  if (has('feel')) for (const [day, v] of dated(data.feel, zone)) {
    const f = (x: unknown) => num(x) ? Math.round(within(x, 0, 2)!) : null; if (day > made || day <= addDays(made, -14) || !obj(v)) continue; const check = { sleep: f(v.sleep), legs: f(v.legs), mood: f(v.mood) };
    if (check.sleep === null || check.legs === null || check.mood === null || day === here.today.day && here.today.check) continue; out.checks.push({ day, check: check as Check });
  }
  if (has('workouts') && Array.isArray(data.workouts)) for (const w of data.workouts) if (obj(w) && /^[\w-]{1,40}$/.test(String(w.id)) && Array.isArray(w.steps) && !box.base.includes(w.id)) out.workouts.push(workoutFrom(w, mine(w.id)));
  out.checks.sort((a, b) => a.day < b.day ? -1 : 1); out.swaps.sort((a, b) => a.day < b.day ? -1 : 1); return out;
}
/** Those, in the fewest words that say them. */
export function named(a: Across): string[] {
  const n = (all: unknown[], one: string, more: string) => all.length ? [all.length === 1 ? one : `${all.length} ${more}`] : [], { plan, ask, examples, nights, ...week } = a.settings;
  return [...a.numbers.length > 2 ? ['your numbers'] : a.numbers.map((x) => NUMBERS.find(([what]) => what === x.what)![4]), ...plan ? ['your plan'] : [], ...Object.keys(week).length ? ['your week'] : [], ...n(a.swaps, 'a session you changed', 'sessions you changed'), ...a.checks.length ? ['how you felt'] : [], ...n(a.workouts, 'a workout of yours', 'workouts of yours'), ...ask !== undefined || examples !== undefined || nights ? ['your settings'] : []];
}

/* ---- a paused ride ---- */
/** A finished ride of it, exactly as the older one would have made it, and always the same bytes from the same readings. */
export async function rideOf({ ride, name }: Paused): Promise<SaveRide> {
  const { asActivity, fitFromActivity, summarise } = await load.quietly(() => import('@inflite/fit')), n = ride.s.t.length, had = ride.s as Partial<LiveRide['s']>, none = (): null[] => Array.from({ length: n }, () => null), s = { t: ride.s.t, ...Object.fromEntries((['dist', 'lat', 'lon', 'ele', 'spd', 'cad', 'pwr', 'hr'] as const).map((k) => [k, Array.isArray(had[k]) ? had[k] : none()])) } as LiveRide['s'];
  const a = asActivity({ ...ride, s, laps: Array.isArray(ride.laps) ? ride.laps : [], distance: num(ride.distance) ? ride.distance : 0, indoor: !!ride.indoor }, name ?? ''), sum = summarise(a);
  // (how hard it was isn't in the file: InFlite works that out, from their FTP on the day)
  const file = fitFromActivity(a, { ...sum, ftp: undefined, tss: undefined, iF: undefined }); return { by: 'recorder', start: ride.start, name: a.name, sport: 'ride', indoor: a.indoor, minutes: Math.max(1, Math.round(ride.s.t.at(-1)! / 60)), ...(sum.dist > 0 ? { distance: Math.round(sum.dist) } : {}), ...(sum.ascent > 0 ? { climb: sum.ascent } : {}), file: file.slice().buffer };
}

/* ---- for one page ---- */
export interface OlderDeps {
  /** null when there isn't one, and none is made by asking */ store(): Promise<OldStore | null>; call: Call; /** what InFlite last said, from this device if it can't be asked */ fitness(): Promise<Fitness>; me(): { account: string; zone: string } | null; kept: { get<T>(k: string): Promise<T | undefined>; set(k: string, v: unknown): Promise<unknown> };
  /** InFlite's own, one at a time over every tab */ lock<T>(name: string, go: () => Promise<T>): Promise<T>;
  /** the older recorder's, held for as long as it has a ride open. `trying` never waits: it's told whether it was free. `held` only looks, as taking it for a moment would tell that recorder a ride's open somewhere else */ recorder: { trying<T>(name: string, go: (free: boolean) => Promise<T>): Promise<T>; held(name: string): Promise<boolean> };
  save(ride: SaveRide): Promise<unknown>; now(): number;
}
/** What this device remembers of it: whose it was there, and what was here when changes were first found. */
interface Remembered { id: string; seen?: Seen & { at: number } }
const KEPT = 'fit:older', NONE: LeftHere = { changes: null, ride: null }, lockOf = (id: string) => `fitness:ride:${id}`;
/** It's been changed since it was looked at: here, by another device, or by the plan being made again. */
const MOVED = new Set(['changed_elsewhere', 'not_found']), REFUSED = new Set(['bad_request', 'cannot', 'too_big']);

export function olderOf(d: OlderDeps) {
  let known: { account: string; id: string } | null = null;
  const remembered = async (): Promise<Remembered | undefined> => d.kept.get<Remembered>(KEPT).catch(() => undefined);
  /** Somebody else may sign in while something's on its way, here or in another tab: nothing goes, or is remembered, as them. */
  const still = (account: string) => { if (d.me()?.account !== account) throw new CallFailed('signed_out'); }, as = (account: string) => (async (...a: Parameters<Call>) => { still(account); return d.call(...a); }) as Call;
  /** Whose it was in the older one, asked once: null for someone who was never there. */
  async function whose(): Promise<string | null> {
    const m = d.me(); if (!m) return null; if (known?.account === m.account) return known.id; const had = (await remembered())?.id;
    const id = had ?? await d.call('left.look').then((r) => r.account, (e: unknown) => { if (failed(e).code === 'not_allowed') return null; throw e; }); still(m.account); if (!id) return null; if (!had) await d.kept.set(KEPT, { id } satisfies Remembered).catch(() => {}); known = { account: m.account, id }; return id;
  }
  const isRide = (k: IDBValidKey) => Array.isArray(k) && k[0] === RIDE;
  /** The store and whose part of it is theirs. While there's nothing in it that matters, not knowing whose it is doesn't either; but it's asked, as signing out has to be told what to take. */
  async function theirs(): Promise<{ s: OldStore; id: string; account: string } | null> {
    const s = await d.store(), keys = s ? await s.keys() : []; if (!s || !keys.length) return null; if (!keys.some((k) => k === OUTBOX || isRide(k))) { await whose().catch(() => {}); return null; }
    const id = await whose(); return id && known ? { s, id, account: known.account } : null;
  }
  async function box(s: OldStore, id: string): Promise<Box | null> { const b = boxOf(await s.get(OUTBOX), id), taken = b && await s.get([OUTBOX_TAKEN, id]); return b && !(obj(taken) && num(taken.at) && taken.at >= b.at) ? b : null; }
  /** The one that's paused, unless it's been dealt with and nobody's ridden on since. */
  async function paused(s: OldStore, id: string): Promise<(Paused & { n: number; for: 'ride' | 'astra' }) | null> {
    const p = pausedOf(await s.get([RIDE, id])), taken = p && await s.get([RIDE_TAKEN, id]); return !p || obj(taken) && taken.start === p.ride.start && num(taken.n) && taken.n >= p.n ? null : { ...p, for: p.ride.world ? 'astra' : 'ride' };
  }
  const mark = (s: OldStore, id: string, p: Paused & { n: number }, to: 'ride' | 'astra' | 'gone') => s.put([RIDE_TAKEN, id], { start: p.ride.start, n: p.n, to, at: d.now() }), done = (s: OldStore, id: string, b: Box, to: 'here' | 'left') => s.put([OUTBOX_TAKEN, id], { at: b.at, to });

  /* ---- its changes ---- */
  async function changes({ s, id, account }: { s: OldStore; id: string; account: string }): Promise<LeftHere['changes']> {
    const b = await box(s, id); if (!b) return null; const said = (parts: string[]) => ({ parts, at: b.at, send: () => d.lock('inflite:older', send) });
    // (until their training's here, or with no way of knowing what's here, all of it's named)
    const here = await d.fitness().catch(() => null); if (here?.home !== 'here') return said(b.parts.map((p) => PARTS[p]!));
    const had = await remembered(); still(account); let seen: Remembered['seen'] = had?.seen; if (seen?.at !== b.at) { seen = { at: b.at, settings: here.settings, numbers: here.numbers }; await d.kept.set(KEPT, { id, seen } satisfies Remembered).catch(() => {}); }
    const parts = named(acrossOf(b, here, d.me()?.zone ?? 'Europe/London', d.now(), seen)); return parts.length ? said(parts) : null;
  }
  /** Each is answered before the next goes, and each is a value and not a sum, so one that's stopped anywhere can be begun again. */
  async function send(): Promise<void> {
    const t = await theirs(), b = t && await box(t.s, t.id), zone = d.me()?.zone; if (!t || !b || !zone) return; const call = as(t.account), here = await call('fitness.get'), had = (await remembered())?.seen, seen = had?.at === b.at ? had : here, refused: string[] = [];
    if (here.home !== 'here') throw new CallFailed('cannot', 'Your training hasn’t moved here yet, so these stay where they are for now.');
    const a = acrossOf(b, here, zone, d.now(), seen), one = async (what: string, go: () => Promise<unknown>) => { try { await go(); } catch (e) { const { code } = failed(e); if (!REFUSED.has(code)) throw e; if (!refused.includes(what)) refused.push(what); } }, say = (x: Partial<Across>) => listOf(named({ numbers: [], settings: {}, checks: [], workouts: [], swaps: [], ...x }));
    for (const x of a.numbers) await one(say({ numbers: [x] }), () => call('fitness.number.set', { params: { what: x.what, day: x.day }, body: { value: x.value } }));
    if (Object.keys(a.settings).length) await one(say({ settings: a.settings }), () => afresh(async () => { const now = await call('fitness.get'), { settings } = acrossOf(b, now, zone, d.now(), seen); if (Object.keys(settings).length) await call('fitness.set', { body: { version: now.version, settings } }); }));
    for (const x of a.checks) await one('how you felt', () => call('fitness.check', { params: { day: x.day }, body: x.check }));
    if (a.workouts.length) { const { workouts } = await call('workouts.list', { query: {} }), had = new Set(workouts.flatMap((w) => [w.id, JSON.stringify([w.name, w.steps])])); for (const w of a.workouts) if (!had.has(w.id) && !had.has(JSON.stringify([w.name, w.steps]))) await one(`“${w.name}”`, () => call('workouts.set', { params: { id: w.id }, body: w })); }
    for (const x of a.swaps) await swap(call, b, x, (what, go) => one(what ?? `what you’d chosen for ${dateName(x.day, dayOf(toWall(d.now(), zone)))}`, go));
    await done(t.s, t.id, b, 'here'); if (refused.length) throw new CallFailed('cannot', `InFlite couldn’t take ${listOf(refused)}. Everything else is here.`);
  }
  /** Looks and then changes what it saw, and does both again if that's moved on in between. */
  async function afresh(go: () => Promise<unknown>): Promise<void> { for (let i = 0; ; i++) try { await go(); return; } catch (e) { if (!MOVED.has(failed(e).code)) throw e; if (i > 3) throw new CallFailed('busy'); } }
  /** The session that's in the plan for a day, made into the one they'd chosen. One they've moved or chosen here is left as it is. Each is looked at when its turn comes,
   *  as the plan's made again after the one before. */
  async function swap(call: Call, b: Box, { day, to }: Across['swaps'][number], one: (what: string | null, go: () => Promise<unknown>) => Promise<void>): Promise<void> {
    const { workoutById, workoutFromId, workoutOf } = await load.quietly(() => import('@inflite/fit')), own = b.data.workouts?.find((w) => w?.id === to), theirs = own ?? workoutById(to) ?? workoutOf(to) ?? workoutFromId(to), workout = theirs && workoutFrom(theirs as OldWorkout, own ? mine(own.id) : theirs.id);
    await one(to === null ? 'a rest day' : workout ? `“${workout.name}”` : null, () => afresh(async () => {
      const its = (await call('plan.get', { query: { from: day, to: addDays(day, 1) } })).sessions.filter((x) => x.day === day), is = its.find((x) => x.state === 'planned' && !x.held); if (its.length && !is) return;
      if (to === null) { if (is) await call('items.remove', { params: { id: is.id }, query: { version: is.version } }); return; } if (is && (is.workout.id === workout?.id || is.workout.id === to)) return;
      // (its coach kept some sessions only on its own server, and all that's here of one is a number)
      if (!workout) throw new CallFailed('cannot'); await (is ? call('session.change', { params: { id: is.id }, body: { version: is.version, workout } }) : call('session.add', { body: { day, workout } }));
    }));
  }

  return {
    async leftHere(): Promise<LeftHere> {
      const t = await theirs(); if (!t) return NONE; const [c, p] = await Promise.all([changes(t), paused(t.s, t.id)]);
      return { changes: c, ride: p && { start: p.ride.start, metres: num(p.ride.distance) ? p.ride.distance : 0, for: p.for, ...(await d.recorder.held(lockOf(t.id)).catch(() => false) ? { on: true as const } : {}) } };
    },
    async pausedRide({ astra }: { astra?: (record: unknown) => Promise<void> } = {}): Promise<'none' | 'taken' | 'waiting'> {
      const t = await theirs(); if (!t) return 'none';
      return d.recorder.trying(lockOf(t.id), async (free) => {
        const p = await paused(t.s, t.id); if (!p) return 'none'; if (!free || (p.for === 'astra') !== !!astra) return 'waiting'; const { n: _, for: to, ...record } = p;
        // (marked only once it's on the disk where it's going: stopped between the two it's done again, and is the same ride)
        const ride = astra ? null : await rideOf(record); still(t.account); if (ride) await d.save(ride); else await astra!(record); await mark(t.s, t.id, p, to); return 'taken';
      });
    },
    async leaveThere(what: 'changes' | 'ride' | 'astra'): Promise<boolean> {
      const t = await theirs(); if (!t) return false; if (what === 'changes') return d.lock('inflite:older', async () => { const b = await box(t.s, t.id); if (b) await done(t.s, t.id, b, 'left'); return !!b; });
      return d.recorder.trying(lockOf(t.id), async (free) => { const p = await paused(t.s, t.id); if (!free || p?.for !== what) return false; await mark(t.s, t.id, p, 'gone'); return true; });
    },
    async forgetOlder(): Promise<void> {
      // (by now they may be signed out, and nobody can say whose it was: so it's whoever was last asked about)
      const s = await d.store(), all = s ? await s.keys() : []; if (!s || !all.length) return; const m = d.me(), id = known && (!m || m.account === known.account) ? known.id : m ? await whose() : null; known = null; if (!id) return;
      const last = parsed(await s.get(LAST)), keys = all.filter((k) => Array.isArray(k) ? k[1] === id : typeof k === 'string' && k.startsWith(`${id}:`)); if (boxOf(await s.get(OUTBOX), id)) keys.push(OUTBOX); if (!obj(last) || last.id !== id) return s.drop(keys);
      await s.drop([...keys, LAST]); try { for (const k of ['meAt', 'files', 'hk', 'today-sent', 'today-swaps']) localStorage.removeItem(`fitness:${k}`); } catch { /* storage is off */ }
    },
  };
}

/* ---- this page's ---- */
/** The browser's own, opened for each thing asked and shut again, so that the older pages can always take it away. */
export async function browserStore(name = 'fitness'): Promise<OldStore | null> {
  const FILES = 'files', open = () => new Promise<IDBDatabase | null>((ok, no) => {
    // (opening one that isn't there would make it: that's called off, which leaves none)
    const r = indexedDB.open(name); let none = false; r.onupgradeneeded = () => { none = true; r.transaction!.abort(); }; r.onerror = (e) => { if (!none) return no(r.error); e.preventDefault(); ok(null); };
    r.onsuccess = () => { const db = r.result; db.onversionchange = () => db.close(); if (db.objectStoreNames.contains(FILES)) return ok(db); db.close(); ok(null); };
  });
  const using = async <T>(mode: IDBTransactionMode, gone: T, go: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> => {
    const db = await open(); if (!db) return gone; try { return await new Promise<T>((ok, no) => { const tx = db.transaction(FILES, mode, { durability: 'strict' }), r = go(tx.objectStore(FILES)); tx.oncomplete = () => ok(r ? r.result : gone); tx.onabort = () => no(tx.error ?? new Error('it couldn’t be read')); }); } finally { db.close(); }
  };
  const there = await open(); if (!there) return null; there.close();
  return { keys: () => using<IDBValidKey[]>('readonly', [], (s) => s.getAllKeys()), get: (k) => using<unknown>('readonly', undefined, (s) => s.get(k) as IDBRequest<unknown>), put: (k, v) => using<void>('readwrite', undefined, (s) => { s.put(v, k); }), drop: (all) => using<void>('readwrite', undefined, (s) => { for (const k of all) s.delete(k); }) };
}
type Older = ReturnType<typeof olderOf>; let made: Promise<Older> | null = null;
const page = (): Promise<Older> => made ??= (async () => {
  const { answer, call, kept, me } = await load.quietly(() => import('../../data.ts')), locks = navigator.locks as LockManager | undefined;
  return olderOf({ store: browserStore, call, fitness: async () => (await answer('fitness.get', {})).data, me: () => me.peek(), kept, now: Date.now, save: async (ride) => (await load.quietly(() => import('../rides.ts'))).saveRide(ride), lock: async (name, go) => locks ? locks.request(name, go) : go(),
    // (a browser with no locks has none in the older recorder either: one that's still going is only longer when it's next looked at)
    recorder: { trying: async (name, go) => locks ? locks.request(name, { ifAvailable: true }, (l) => go(!!l)) : go(true), held: async (name) => !!(await locks?.query())?.held?.some((l) => l.name === name) } });
})().catch((e: unknown) => { made = null; throw e; });
/** What's here of theirs that InFlite hasn't got. It throws when that can't be found out, which isn't the same as nothing. */
export const leftHere = async (): Promise<LeftHere> => (await page()).leftHere();
/** Hands the paused ride to where it belongs, once, and only when no recorder has it open: to parts/rides.ts, or to `astra`, which is given it whole.
 *  `waiting`: there's one, but not for whoever asked, or it's still being ridden. If it throws, nothing's changed and it can be asked again. */
export const pausedRide = async (o: { astra?: (record: unknown) => Promise<void> } = {}): Promise<'none' | 'taken' | 'waiting'> => (await page()).pausedRide(o);
/** "Leave them", or "Throw it away": it isn't offered again unless there's more of it later, and it stays in the older store until they sign out. `astra` is a ride of Astra's.
 *  False: there's none of that, or it's still being ridden. */
export const leaveThere = async (what: 'changes' | 'ride' | 'astra'): Promise<boolean> => (await page()).leaveThere(what);
/** Takes away what's theirs there, for signing out, once it's been counted. */
export const forgetOlder = async (): Promise<void> => (await page()).forgetOlder();
