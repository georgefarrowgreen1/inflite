// What only some of Fitness's seven pages ask for, and only once one of them has been open: their bests, the races and how long the next would take, and the last ride's own samples beside those of
// their best there. And what's pressed on those. Once asked for it stays, so that a page doesn't empty as it's left. The sums are the worker's, and the words each page's own.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { say } from '@inflite/ui';
import type { AnswerOf, FitActivity, FitBrief, Fitness, Race, RouteName, Season } from '@inflite/contract';
import { keyOf, type Ask } from '@inflite/client';
import { call, disk, me, online, refresh, useHad, useRoute } from '../data.ts';
import { putBack } from '../parts/acts.tsx';
import { against, pace, type Against } from '../parts/fit/read.ts';
import { addDays, dayAt, dayShort, zoneOr } from '../parts/words.ts';
import { useDated } from '../screens/fitness/going.tsx';
import { coordsOf, courseOf, courseWrong, optionsOf, paceKept, setupFor, stillRight, type Course, type Known } from '../screens/fitness/race.ts';
import { useCourse, useModel } from '../screens/fitness/race-reads.ts';
import { feltIt } from '../screens/fitness/reads.ts';
import { spanOf, type Got, type Length, type Records, type Ridden } from '../screens/fitness/says.ts';
import { mondayOf } from '../screens/fitness/week.ts';
import { heldBy, heldOf, weakest } from './fits-power.ts';
import { raceFor } from './fits-race.ts';
import { rideFor, roundThere } from './fits-ride.ts';
import { sure } from './keep.ts';
import type { FitsId } from './parts-fits.ts';
// (pure, so that the pages it's asked by can be tried by themselves)
export { agreed } from './fits-shape.ts';

/** Null: not known yet, or it isn't wanted by the page that's open. */
export interface FitsMore {
  /** what their bests are of: riding, or running for somebody with no power. Null until the year's in, or with neither */ by: 'ride' | 'run' | null; /** three months of it */ lately: Got | null; /** twelve months of running, where that's what it is */ runs: Got | null; ever: Records | null;
  workouts: AnswerOf<'workouts.list'>['workouts'] | null; /** the week after this one */ next: AnswerOf<'fitness.week'> | null; race: AnswerOf<'races.get'>['race'] | null; /** how long that race would take them */ times?: Times | null;
  /** the one Ride's of, whole */ ride: FitActivity | null; /** where it went and their best there beside it, and which one that's of. `got` is null where it doesn't say where it went */ against?: { id: string; got: Against | null } | null;
}
/** Seconds. `are`: as they are now. `watts`: how much more than now their goal asks they could hold for an hour, and null where nobody could do it. */
export interface Times { are: number; goal?: { secs: number; watts: number | null } }
/** Pressed on Power, and on Ride: a workout put on a day, which can be undone, and how that ride felt. */
export type MorePress = { add: { day: string; workout: string } } | { feltRide: string };

/* ---- what's asked for, and what's here already ---- */
/** An answer as one of the seven has it. `at`: when it was asked for, ms, and 0 for another day's that's shown while today's is on its way. */
export interface Has<T> { data: T | undefined; stale: boolean; at: number; /** it was asked for, and couldn't be read */ lost: boolean; /** what it's kept by on this device, while there's nothing here of it */ missing: string | undefined }
const missing = (name: RouteName, ask: object | null, data: unknown): string | undefined => ask && data === undefined ? keyOf(name, ask) : undefined;
function known<N extends RouteName>(name: N, ask: Ask<N> | null, now: { data: AnswerOf<N> | undefined; stale: boolean; at: number; waiting: boolean; error: unknown } | null, had: { data: AnswerOf<N> | undefined; at: number }): Has<AnswerOf<N>> {
  // (what isn't wanted, as running is by somebody who rides, is no reason to keep nothing)
  if (!ask) return { data: undefined, stale: false, at: 0, lost: false, missing: undefined };
  if (now) return { data: now.data, stale: now.stale, at: now.at, lost: !!now.error && !now.waiting, missing: missing(name, ask, now.data) }; const data = sure({ stale: true }) ? had.data : undefined; return { data, stale: false, at: had.at, lost: false, missing: missing(name, ask, data) };
}
/** Asked for once it's wanted (`on`), and until then whatever this device has of it, which nothing's asked for by. So all seven are there as Fitness opens, where they've been before, and what's kept of them to open on
 *  (./fits-kept.ts) is as full however little of it was opened today. Once something's been taken back, what's here may have it on it still, so then it's only what's been asked for since. */
export function useKnown<N extends RouteName>(name: N, ask: Ask<N> | null, on: boolean): Has<AnswerOf<N>> { const now = useRoute(name, on ? ask : null), had = useHad(name, on ? null : ask); return known(name, ask, on ? now : null, had); }
/** The same, of something that has another address each morning. */
export function useKnownDated<N extends RouteName>(name: N, as: string, ask: Ask<N> | null, on: boolean): Has<AnswerOf<N>> { const now = useDated(name, as, on ? ask : null), had = useHad(name, on ? null : ask); return known(name, ask, on ? now.of === ask ? now : { ...now, at: 0 } : null, had); }
export const useKnownGoing = (sport: Ridden | 'all' | null, over: Length, today: string, on: boolean) => useKnownDated('fitness.progress', `progress ${sport} ${over}`, sport && { query: { sport, ...spanOf(over, today) } }, on);
/** What there is of it, if it was asked for today: nothing that's kept to open on is made of any other day's (most say nothing of which day they're of). InFlite's own word for it is the same: none of Fitness is good past its day (trust.ts). */
export const ofToday = <T,>(x: { data: T | undefined; at: number }, { zone, today }: { zone: string; today: string }): T | null => x.data !== undefined && dayAt(zone, x.at) === today ? x.data : null;

/** How long what this device has is looked for, at the most, before they're shown what's been found. */
const LOOK = 1000;
/** Whether this device has been looked through for all of these, each by what it's kept by (`Has.missing`), some of which are only known once others are found. Each is found by itself, a moment after the page is made, and the app may have all
 *  seven there already as it kept them: shown as they came in, those would go grey and fill in again, one at a time. So nothing's said of Fitness until it has. It's only the disk that's waited for: what isn't on it is said to be on its way. */
export function useLooked(on: boolean, all: (string | undefined)[]): boolean {
  const seen = useRef(new Set<string>()), [, look] = useState(0), [over, end] = useState(false), left = all.flatMap((k) => k && !seen.current.has(k) ? [k] : []).join('\n'), yes = !on || over || !left;
  useEffect(() => { if (yes) return; let live = true; const its = left.split('\n'); /* (what asked for these did so before this, so it's had them by then. The timer's for what they're put in to be drawn) */ void Promise.all(its.map((k) => disk.get('answers', k).catch(() => {}))).then(() => { setTimeout(() => { if (!live) return; for (const k of its) seen.current.add(k); look((n) => n + 1); }); }); return () => { live = false; }; }, [left, yes]);
  useEffect(() => { if (on && yes) end(true); }, [on, yes]); useEffect(() => { const t = setTimeout(() => end(true), LOOK); return () => clearTimeout(t); }, []); return yes;
}

/** Which pages each is for: its own, and for what's soon asked, the two beside it. A ride's samples are as large as all the rest together, so they're for Ride alone. */
const FOR = { power: ['shape', 'power', 'race'], race: ['power', 'race', 'ride'], ride: ['ride'] } as const satisfies Record<string, readonly FitsId[]>;
/** `seven`: it's an app that has them. `on`: they've been here a moment, so what a page is waiting for is asked for. `season`: as far as it's to be gone by (./fits-race.ts). `kept`: the same of today's answers alone, for what's kept; and `all`, each as it is. */
export function useFitsMore({ seven, on, open, f, done, owner, zone, today, season }: { seven: boolean; on: boolean; open: FitsId; f: Fitness | undefined; done: FitBrief[] | null; owner: boolean; zone: string; today: string; season: Season | null }): { more: FitsMore; kept: FitsMore; all: Has<unknown>[] } {
  const wants = useRef({ power: false, race: false, ride: false }), some = seven && !!f?.count; if (on) for (const k of ['power', 'race', 'ride'] as const) if ((FOR[k] as readonly FitsId[]).includes(open)) wants.current[k] = true; const power = on && wants.current.power, races = on && owner && wants.current.race, rides = on && wants.current.ride;
  const all = useKnownGoing(some ? 'all' : null, '12m', today, on), year = all.data ?? null, by = heldBy(year), three = useKnownGoing(by, '3m', today, on), run = useKnownGoing(by === 'run' ? 'run' : null, '12m', today, on), bests = useKnown('fitness.records', by ? { query: { sport: by, since: 'all' } } : null, power), held = { by, lately: three.data ?? null, runs: run.data ?? null, ever: bests.data ?? null };
  // (a session that would help is only ever for a ride, and only looked for once there's something to help)
  const least = useMemo(() => by === 'ride' && !!held.lately && !!weakest(heldOf({ a: { today }, year, more: held }) ?? []), [year, held.lately, held.ever, today]), those = useKnown('workouts.list', least ? { query: { sport: 'ride' } } : null, power), week = useKnown('fitness.week', least ? { query: { from: addDays(mondayOf(today), 7) } } : null, power);
  const its = seven && owner && f && season ? raceFor({ a: { f, today }, season }) : null, race_ = useKnown('races.get', its ? { params: { id: its.id } } : null, races), race = race_.data?.race ?? null, times = useTimes(races ? race : null, f, today, open === 'race');
  const last = seven ? rideFor(done) : null, whole = useKnown('fitness.activity', last ? { params: { id: last.id } } : null, rides), a = whole.data ?? null, says = a ? feltNow(a.id) : undefined, ride = a && says ? { ...a, effort: says } : a, beside = useAgainst(rides ? ride : null, open === 'ride');
  const is = <T,>(x: Has<T>): T | null => ofToday(x, { zone, today }), raced = is(race_)?.race ?? null;
  return { more: { ...held, workouts: those.data?.workouts ?? null, next: week.data ?? null, race, times, ride, against: beside }, kept: { by: heldBy(is(all)), lately: is(three), runs: is(run), ever: is(bests), workouts: is(those)?.workouts ?? null, next: is(week), race: raced, times: raced && times, ride: is(whole) && ride, against: beside }, all: [all, three, run, bests, those, week, race_, whole] };
}

/** To try again what couldn't be read: a little later, three times at most; as soon as there's a connection again, though never sooner than that; and at once when its page (`on`) is turned to again. `tries` goes up
 *  each time, for the effect that reads it. (one large file that's lost says there's no connection, and the next small one that there is: without the wait, that would be over and over) */
function useAgain(on: boolean): { tries: number; /** it's being read */ begun(): void; /** it couldn't be */ missed(): void } {
  const [tries, go] = useState(0), up = online.value, at = useRef<{ lost: boolean; times: number; next: number; wait?: ReturnType<typeof setTimeout> }>({ lost: false, times: 0, next: 0 });
  const again = () => { if (at.current.lost && online.peek()) { at.current.lost = false; go((n) => n + 1); } }, soon = () => { clearTimeout(at.current.wait); at.current.wait = setTimeout(again, Math.max(0, at.current.next - Date.now())); };
  useEffect(() => { if (on) { at.current.times = 0; again(); } }, [on]); useEffect(() => { if (up && at.current.lost) soon(); }, [up]); useEffect(() => () => clearTimeout(at.current.wait), []);
  return { tries, begun: () => { at.current.lost = false; clearTimeout(at.current.wait); }, missed: () => { const x = at.current, n = x.times++; x.lost = true; x.next = Date.now() + 2000 * 3 ** Math.min(n, 3); if (n < 3) soon(); } };
}

/* ---- the race ---- */
/** Those that are ridden and nothing else: how long the rest of a triathlon takes isn't known. */
const TIMED: ReadonlySet<Race['kind']> = new Set(['sportive', 'race', 'tt']); const NOBODY = { id: '', name: '' } as Race;
/** The last that was worked out, which is there at once when they come back. */ let worked: { key: string; got: Times } | null = null;
/** By the pacing they kept, where it's still right and wasn't made to finish by a time; and worked out here as it would be, where not. */
function useTimes(race: Race | null, f: Fitness | undefined, today: string, open: boolean): Times | null {
  const it = race && TIMED.has(race.kind) && !race.result ? race : null, had = useMemo(() => it ? paceKept(it.plan) : null, [it]), { way } = useCourse(it ?? NOBODY, had), gear = useRoute('gear.list', it ? {} : null, { fresh: 60e3 }).data?.gear, model = useModel(today, !!it), [got, set] = useState(worked), course = useMemo(() => way && !courseWrong(way) ? courseOf(way) : null, [way]);
  const ask = useMemo(() => {
    if (!it || !course || !gear || !f || !model.data && !model.error) return null; const bikes = gear.filter((g) => g.kind === 'bike' && !g.retired), most = [...bikes].sort((a, b) => b.distance - a.distance)[0] ?? null, bike = (it.bike ? bikes.find((b) => b.id === it.bike) : null) ?? (had?.set ? null : most), n = f.numbers;
    const known: Known = { bike, model: model.data?.model ?? null, ...(n.ftp ? { power: n.ftp.value } : {}), ...(n.weight ? { weight: n.weight.value } : {}) }, set = had?.set ? { ...had.set, aim: null } : setupFor(it.kind, bike), o = optionsOf(set, known); if (!('options' in o)) return null; const wind = had?.options?.wind;
    const secs = had && !had.set?.aim && stillRight(had, course, { ...o.options, ...(wind ? { wind } : {}) }, set) ? had.secs : null; return { course, options: o.options, target: it.target || null, secs };
  }, [it, had, course, gear, f, model.data, model.error]), key = ask ? JSON.stringify([it!.id, ask.options, ask.target, ask.secs, ask.course.distance, ask.course.line.length, ask.course.line.slice(-40)]) : '', retry = useAgain(open);
  useEffect(() => { retry.begun(); if (!ask || worked?.key === key) { if (ask) set(worked); return; } let on = true; void timesOf(ask).then((x) => { if (x) worked = { key, got: x }; if (on && x) set(worked); }, () => { /* it's days and weeks without them, till then */ if (on) retry.missed(); }); return () => { on = false; }; }, [key, retry.tries]);
  return ask && got?.key === key ? got.got : null;
}
/** What a goal asks is beside what they'd need to go as they are, both by the one sum, so that the two times and the watts between them always agree. */
async function timesOf({ course, options, target, secs }: { course: Course; options: Parameters<typeof pace.plan>[0]['options']; target: number | null; secs: number | null }): Promise<Times | null> {
  const coords = coordsOf(course), are = secs ?? (await pace.plan({ coords, options }, { in: 'fits' }))?.timeS; if (!are) return null; if (!target) return { are };
  const { ftpWatts: _, capacity: __, ...rest } = options, need = await pace.goal({ coords, options: rest, secs: target }, { in: 'fits' }); if (need === undefined) return null; const now = need && await pace.goal({ coords, options: rest, secs: are }, { in: 'fits' }); if (now === undefined) return null; return { are, goal: { secs: target, watts: need && now ? Math.round(need.ftpWatts - now.ftpWatts) : null } };
}

/* ---- the ride ---- */
/** How many of those that went round there are tried: the quickest may have gone the other way, which only its samples say. */
const TRIED = 2; let drawn: { key: string; id: string; got: Against | null } | null = null;
/** Where it went first, and then their best there beside it, as each is known. */
function useAgainst(a: FitActivity | null, open: boolean): { id: string; got: Against | null } | null {
  const [got, set] = useState(drawn), out = !!a && !a.indoor && !!(a.line || a.shape), best = a ? roundThere(a).slice(0, TRIED) : [], key = a && out ? JSON.stringify([a.id, a.version, a.sources.filter((s) => s.used).map((s) => s.ref), best.map((b) => b.id)]) : '', retry = useAgain(open);
  useEffect(() => {
    retry.begun(); if (!a || !key || drawn?.key === key) { if (key) set(drawn); return; } let on = true; const { ftp = a.sums.ftp, heart = a.sums.lthr } = a.sums.by ?? {}, by = { ...(ftp ? { ftp } : {}), ...(heart ? { heart } : {}) }, show = (x: Against | null) => { if (on) set({ key, id: a.id, got: x }); };
    void (async () => {
      let last = await against(a, null, by, { in: 'fits' }); if (last === undefined || !on) return; show(last);
      if (last) for (const b of best) { const both = await against(a, { id: b.id, sport: a.sport, indoor: false, recorded: true }, by, { in: 'fits' }); if (both === undefined || !on) return; if (both?.same) { show(last = both); break; } }
      drawn = { key, id: a.id, got: last };
    })().catch(() => { /* (no connection, or it couldn't be read) it's drawn as far as it's known, and tried again */ if (on) retry.missed(); }); return () => { on = false; };
  }, [key, retry.tries]);
  return key && got?.key === key ? { id: got.id, got: got.got } : null;
}

/* ---- what's pressed ---- */
/** How each felt as they last said it, from when it's pressed till what's drawn has it. */
const feeling = signal<ReadonlyMap<string, number>>(new Map()), feels = (id: string, effort?: number) => { const all = new Map(feeling.peek()); if (effort === undefined) all.delete(id); else all.set(id, effort); feeling.value = all; };
export const feltNow = (id: string): number | undefined => feeling.value.get(id);
/** The last that's said is what's kept, however soon after the one before it: a change of mind while that's on its way goes after it. */
export async function feel(id: string, effort: number): Promise<void> {
  const going = feeling.peek().has(id), now = () => feeling.peek().get(id)!; feels(id, effort); if (going) return;
  try { for (let was = 0; was !== now();) { was = now(); try { await feltIt(id, was); } catch (e) { if (was === now()) throw e; continue; } if (was === now()) await again(); } } finally { feels(id); }
}
/** (once it's done, what's drawn is of before it till the new answers are in) */
const again = () => refresh((_, service) => service === 'core');
/** Does it, and throws what went wrong. `value`: how it felt. */
export async function pressMore(p: MorePress, value?: string): Promise<void> {
  if ('feltRide' in p) { if (value) await feel(p.feltRide, Number(value)); return; }
  const { session, journal } = await call('session.add', { body: p.add }), when = dayShort(session.day, dayAt(zoneOr(me.peek()?.zone), Date.now())); say(`“${session.workout.name}” is on for ${when}`, () => { void putBack(journal); }); await again();
}
