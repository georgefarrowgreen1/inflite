// A workout, read: its shape, its steps with what each asks of whoever's doing it, and how long and how hard it is. The same on a session, in the
// list of workouts and in the recorder. Pure. How hard is a share of what they can hold for an hour, said in watts or as a pace when that's known.
import type { AnswerOf, Fitness, Workout, WorkoutStep } from '@inflite/contract';
import type { LevelNames, ReadStep, ShapeStep } from '@inflite/ui';
import { flatten, timed, type Used } from '@inflite/fit';
import { KINDS, ZONES, lengthSaid, minutesSaid, zoneOf, type Length, type Zone } from '@inflite/ui/more/written.ts';
import { lengthName, longWay } from '../words.ts';
export type { Used } from '@inflite/fit';
/** One of InFlite's or of theirs, with how long and how hard it is. */
export type Kept = AnswerOf<'workouts.list'>['workouts'][number];

/** Their numbers, as the sums want them. */
export const usedOf = (n: Fitness['numbers'] | undefined): Used => Object.fromEntries((['ftp', 'heart', 'max', 'run', 'swim'] as const).flatMap((k) => n?.[k] ? [[k, n[k]!.value]] : []));
const named = (zones: Zone[]): LevelNames => Object.fromEntries(zones.map((z, i) => [levelAt(i, zones), z.name])), levelAt = (i: number, zones: Zone[]) => (zones.length === 5 ? [1, 2, 3, 5, 7][i]! : i + 1) as Level;
type Level = ShapeStep['level'];
/** A run's and a swim's five, by the share of threshold pace: where InFlite's own begin (services/core, numbers.ts). By a ride's seven, an easy run would be called tempo. */
const PACED: Zone[] = [{ name: 'Easy', top: 1 / 1.2, at: .78 }, { name: 'Steady', top: 1 / 1.1, at: .87 }, { name: 'Tempo', top: 1, at: .95 }, { name: 'Threshold', top: 1 / .95, at: 1 }, { name: 'Fast', top: Infinity, at: 1.1 }];
/** What StepEditor is given, and what Shape calls each of the levels that drawnOf and readOf give it. */
export const zonesFor = (sport: Workout['sport']): Zone[] => sport === 'run' || sport === 'swim' ? PACED : ZONES, levelsFor = (sport: Workout['sport']): LevelNames => named(zonesFor(sport));
/** The seven of a ride. */
export const ZONE_NAMES: LevelNames = named(ZONES);
const levelOf = (share: number, sport: Workout['sport']): Level => { const zones = zonesFor(sport); return levelAt(zoneOf(share, zones) - 1, zones); }, mid = (s: { from: number; to?: number }) => (s.from + (s.to ?? s.from)) / 2;

/** What Shape draws: every repeat written out. */
export function drawnOf(w: Pick<Workout, 'sport' | 'steps'>, n: Used = {}): ShapeStep[] {
  return flatten(timed(w, n)).map((s) => ({ minutes: s.secs / 60, from: s.from, to: s.to, level: levelOf((s.from + s.to) / 2, w.sport), ...(s.kind === 'free' ? { open: true } : {}) })).filter((s) => s.minutes > 0);
}
/** What's left of a ride once so many seconds of it are done: every repeat written out, and the part they'd got to cut there, its slope as well. Null when none of it is. */
export function restOf<T extends Pick<Workout, 'sport' | 'steps'>>(w: T, from: number, n: Used = {}): T | null {
  let gone = from; const steps = flatten(timed(w, n)).flatMap(({ rep: _, metres: __, ...s }): WorkoutStep[] => { const cut = Math.max(0, Math.min(gone, s.secs)); gone -= cut; const secs = Math.round(s.secs - cut); return secs < 1 ? [] : [{ ...s, secs, from: Math.round((s.from + (s.to - s.from) * cut / s.secs) * 1e4) / 1e4 } as WorkoutStep]; });
  return steps.length ? { ...w, steps } : null;
}
/* ---- how far, how hard, how long ---- */
const clock = (secs: number) => { const s = Math.round(secs); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** How long a step is. A long way is in what they read, and what's under one stays in metres, as a track and a pool are. lengthOf reads it back. */
export function farSaid(l: Length): string { const { metres: per, one, many } = longWay(); if (!l.metres || l.metres < 1000) return lengthSaid(l); const n = String(Math.round(l.metres / per * 100) / 100); return `${n} ${one === 'km' || n === '1' ? one : many}`; }
const paced = (secs: number, share: number, far = 1) => clock(secs / Math.max(.1, share) * far);
/** What a share of threshold comes to: "238 W", "4:45 a km", or "95%" with no number to go by. */
export const hardSaid = (sport: Workout['sport'], share: number, n: Used): string => sport === 'ride' && n.ftp ? `${Math.round(share * n.ftp)} W` : sport === 'run' && n.run ? `${paced(n.run, share, longWay().metres / 1000)} a ${longWay().one}` : sport === 'swim' && n.swim ? `${paced(n.swim, share)} for 100 m` : `${Math.round(share * 100)}%`;
/** What 1 and 10 are, wherever it's asked how hard something felt: all of it goes into the one record. */
export const FELT_ENDS: [string, string] = ['Very easy', 'Everything you had'];
/** "1 h 8 min, load 72" */
export const sizeOf = (is: Pick<Kept['is'], 'minutes' | 'load'> & Partial<Kept['is']>, sport?: string) => [is.minutes > 0 && minutesSaid(is.minutes), is.load > 0 && sport !== 'strength' && `load ${is.load}`].filter(Boolean).join(', ');

/* ---- step by step ---- */
const CUES = { warmup: 'Spin up gradually. Nothing hard yet.', cooldown: 'Ease right off and spin the legs out.', rest: 'Spin easy and let your breathing settle.' } as const, ZONE_CUES = ['Very easy: barely pressing on the pedals.', 'You could talk in full sentences.', 'Comfortably hard: steady pressure, breathing deep.', 'Hard but steady: a few words at a time.', 'As hard as you can hold for the whole effort.', 'Very hard and short: everything but a sprint.', 'All out, from a rolling start.'];
const two = (a: string, b: string, unit: RegExp) => a === b ? a : `${a.replace(unit, '')} to ${b}`;
export interface Phase { title: string; detail: string; steps: ReadStep[] }
/** Its phases, for a StepList each: warm up, the main set and cool down, or all of it. A repeat's said once, and each cue the first time it's wanted. */
export function readOf(w: Pick<Workout, 'sport' | 'steps'>, n: Used = {}): Phase[] {
  const { sport } = w, secs = (s: WorkoutStep) => timed({ sport, steps: [s] }, n).steps[0]!.secs!, said = new Set<string>(), bare = sport === 'strength', known = sport === 'ride' ? n.ftp : sport === 'run' ? n.run : n.swim, lasts = (all: number) => lengthName(Math.max(1, all / 60));
  const cue = (s: WorkoutStep) => { const c = s.note ?? (sport !== 'ride' ? null : s.kind === 'free' ? null : s.kind === 'warmup' || s.kind === 'cooldown' || s.kind === 'rest' ? CUES[s.kind] : ZONE_CUES[zoneOf(mid(s)) - 1]); if (!c || said.has(c)) return null; said.add(c); return c; };
  const one = (s: WorkoutStep): ReadStep => {
    const to = s.to ?? s.from, names = levelsFor(sport), a = names[levelOf(s.from, sport)]!, b = names[levelOf(to, sport)]!, share = two(`${Math.round(s.from * 100)}%`, `${Math.round(to * 100)}%`, /%$/), named = s.name || KINDS[s.kind], free = s.kind === 'free', still = bare || free || !s.from && !to;
    const about = free ? 'However you feel' : still ? '' : [a === b ? a : `${a} to ${b}`, known ? `${share} of ${sport === 'ride' ? 'FTP' : 'threshold pace'}` : null, s.cad && `${s.cad[0]} to ${s.cad[1]} rpm`].filter(Boolean).join(', '), c = cue(s);
    return { said: `${named}, ${farSaid(s)}`, detail: [about && c ? `${about}.` : about, c].filter(Boolean).join(' ') || undefined, ...(still ? {} : { end: two(hardSaid(sport, s.from, n), hardSaid(sport, to, n), / (W|a km|a mile|for 100 m)$|%$/) }), level: free || bare ? undefined : levelOf(mid(s), sport) };
  };
  const inShort = (s: WorkoutStep) => `${farSaid(s)} ${s.kind === 'work' ? 'hard' : s.kind === 'rest' ? s.from || s.to ? 'easy' : 'rest' : (s.name || KINDS[s.kind]).toLowerCase()}`;
  const parts: { is: 'warm' | 'main' | 'cool'; secs: number; steps: ReadStep[] }[] = [];
  for (const s of w.steps) { const many = 'repeat' in s, is = many ? 'main' : s.kind === 'warmup' ? 'warm' : s.kind === 'cooldown' ? 'cool' : 'main', long = many ? s.repeat * s.steps.reduce((t, x) => t + secs(x), 0) : secs(s); if (parts.at(-1)?.is !== is) parts.push({ is, secs: 0, steps: [] }); const p = parts.at(-1)!; p.secs += long;
    p.steps.push(many ? s.repeat === 1 && s.steps.length === 1 ? one(s.steps[0]!) : { said: bare || s.steps.length > 3 ? `${s.steps.length} steps` : s.steps.map(inShort).join(', '), detail: `${lasts(long)} in all`, times: s.repeat, steps: s.steps.map(one) } : one(s)); }
  return parts.map((p) => ({ title: { warm: 'Warm up', main: parts.length > 1 ? 'Main set' : 'All of it', cool: 'Cool down' }[p.is], detail: lasts(p.secs), steps: p.steps }));
}
