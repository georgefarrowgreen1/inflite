// The plan: chooses which of 1.0's engines makes it, gives that engine the days that are already taken, and says what changed since last time.
// Days here are YYYY-MM-DD, the person's own. Turning them into the engines' midnights and back is done in here, with wall.ts, and nowhere else.
import { DAY, PLANS, compose, dailyStress, fitness, flatten, ftpSeen, layOut, measure, rhythm2Plan, rhythmPlan, session, sparse, workoutById, workoutOf, type Act, type AnyWorkout, type By, type Feel, type Level, type Night, type NightRead, type Objective, type PlanDay, type Prescription, type Rhythm2Input, type Step, type StepKind, type Workout } from './gen1.js';
import { SPIKE, calmed, longestRun, nightSeen, readyOf, runMetres } from './body.ts';
import { backOf, easyAfter, lastOf, type Break } from './season.ts';
import type { Sport } from './load.ts';
import type { Used } from './numbers.ts';
import { speedOf, timed } from './timed.ts';
import { dayOf, wallOf } from './wall.ts';

export interface SessionStep { kind: StepKind; secs?: number; metres?: number; from: number; to?: number; cad?: [number, number]; name?: string; note?: string }
/** A workout as it's kept: 1.0's, without its nulls and what only the engines read. */
export interface SessionWorkout { id: string; sport: Sport; kind: string; name: string; about: string; steps: (SessionStep | { repeat: number; steps: SessionStep[] })[] }
export type Programmed = 'sportive' | 'ftp' | 'base' | '10k' | 'tri';
export interface PlanSettings { /** minutes, Monday first. What a rhythm goes by: a programme's days and lengths are its own, as they were in 1.0 */ days: number[]; run: boolean; swim: boolean; aim: Objective; mode: 'build' | 'hold'; level: Level; plan: { is: 'rhythm'; since: string } | { is: 'programme'; id: Programmed; from: string } | { is: 'none' } }
/** Everything the plan goes by. `acts` start at walls (wall.ts), so that a ride falls on the day it was for them, and `sum.tss` is the activity's load, however that was found. */
/** A stretch that gets in the way. `sports`: what's stopped by it, which is all of them unless it says. `worse`: an illness that's gone to the chest or the whole body, or a pain bad enough to stop for. */
export interface PlanBreak extends Break { sports?: readonly Sport[]; worse?: boolean; /** what a day it shortens says */ why?: string }
export interface PlanAsk {
  today: string; settings: PlanSettings; numbers: Used; acts: readonly Act[];
  /** how they said they were, by day */ checks: { [day: string]: Feel | undefined }; nights: readonly { day: string; hrv?: number; low?: number; high?: number; rest?: number; minutes?: number; score?: number; asleep?: number }[]; wet: readonly string[];
  /** days that aren't the plan's to choose: moved, chosen or taken out by hand, or agreed with someone. Null is a rest day */ held: readonly { day: string; workout: SessionWorkout | null }[];
  race?: { day: string; kind: 'sportive' | 'race' | 'tt'; name: string }; /** away, busy, ill or hurt */ breaks?: readonly PlanBreak[]; /** what was asked on each day, and how it went */ records: readonly Prescription[];
  /** the plan as it was, to say what changed */ before?: readonly Pick<PlannedSession, 'day' | 'sport' | 'workout'>[] }
/** How long and how hard a workout is, for them. */
export interface Measured { minutes: number; load: number; /** of threshold */ intensity: number; hard: boolean }
export interface PlannedSession { day: string; sport: Sport; workout: SessionWorkout; is: Measured; why: string;
  /** made easier because of how they are: what it was, and what to tell them. Never made harder. (The same asked with no check or night for today gives the workout it was, for "Do it anyway") */ eased: { was: string; say: string } | null; held: boolean; /** past the first week, and likely to change */ light: boolean }
export type Phase = 'base' | 'build' | 'race' | 'taper' | 'easier';
/** Today has no session once it's been ridden: what was asked of it stands, and it isn't in `changed`. `say` is a few words to join with commas after "Your plan changed: ": easier Thursday, longer Sunday. */
export interface PlanMade { sessions: PlannedSession[]; /** from each Monday */ weeks: { from: string; phase: Phase | null }[]; /** day by day, from today on; `was` and `now` are names, and null is rest */ changed: { day: string; was: string | null; now: string | null; say: string }[] }

const later = (day: string, n: number) => dayOf(wallOf(day) + n * DAY), weekday = (day: string) => (new Date(wallOf(day)).getUTCDay() + 6) % 7, monday = (day: string) => later(day, -weekday(day));
// The engines ask the clock here for days, so a wall is given to them as the moment this clock reads the same. In a Worker that's the wall itself
const here = (wall: number) => { const d = new Date(wall); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()).getTime(); }, key = (day: string) => here(wallOf(day)), dayAt = (t: number) => { const d = new Date(t); return dayOf(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); };
const round = (v: number, places: number) => Math.round(v * 10 ** places) / 10 ** places, order = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

/* ---- words ---- */
/** What the newer engine says of a session that only its maker would follow, and what it means. */
const MEANS: [string, string][] = [['A conservative first session; tell Rhythm how it felt', 'A gentle first one. Say how it felt afterwards'], ['Your FTP setting changed; keep the work duration steady before progressing', 'Your FTP has changed, so it’s no longer than last time'], ['Fatigue was reported; repeat the dose before progressing', 'You were tired after the last one, so it’s the same again'], ['Less work after a demanding session; your FTP stays unchanged', 'Less than last time, which was a hard one'],
  ['This session has reached its work ceiling; consolidate rather than keep adding intervals', 'The same as last time, which is as much as there’s any need for'], ['Two controlled sessions at this dose: one small progression', 'A little more, as the last two went well'], ['Repeat this dose to build consistency before progressing', 'The same as last time, until it’s steady'], ['Repeat your last dose; a progression needs a longer time slot', 'The same as last time. More of it needs a longer day'], ['Repeat this dose to keep the week’s focused work manageable', 'The same as last time, so that the week isn’t too much'],
  ['Your last seven days already include enough focused sessions', 'Easy, as there are enough hard days in the week already'], ['Aerobic riding between your focused sessions', 'Easy riding between the harder days'], ['Easy riding keeps focused work within this week’s time and recovery limits', 'Easy, as there’s no room for another hard one this week'], ['Your recovery trend calls for an easier ride', 'Easier, as you’ve not been sleeping or recovering well'], ['Repeated fatigue reviews: keep riding easy while you recover', 'Easy for a week, as you’ve been tired more than once']];
const plainly = (say: string) => MEANS.reduce((t, [theirs, ours]) => t.replace(theirs, ours), say.replaceAll("'", '’'));

/* ---- workouts ---- */
const HARD: { [kind: string]: boolean | undefined } = { 'Sweet spot': true, Threshold: true, 'VO₂ max': true, Anaerobic: true, Sprint: true, Durability: true, Event: true, Test: true, Endurance: false, Recovery: false, Tempo: false, Openers: false, Strength: false };
/** For any workout: the library's, the plan's or their own. One of theirs is hard when it's near threshold all told, or for eight minutes of it. */
export function measured(w: Pick<SessionWorkout, 'sport' | 'kind' | 'steps'>, numbers: Used): Measured {
  const { secs, iF, tss, steps } = measure(timed(w, numbers)); return { minutes: Math.round(secs / 60), load: Math.round(tss), intensity: round(iF, 2), hard: HARD[w.kind] ?? (iF >= .84 || steps.reduce((n, s) => n + (s.kind !== 'free' && (s.from + s.to) / 2 >= .9 ? s.secs : 0), 0) >= 480) };
}
const stepOf = (s: Step): SessionStep => ({ kind: s.kind, ...(s.secs != null ? { secs: Math.max(1, Math.round(s.secs)) } : s.metres != null ? { metres: s.metres } : { secs: 60 }), from: round(s.from, 3), ...(s.to != null ? { to: round(s.to, 3) } : {}), ...(s.cad ? { cad: s.cad } : {}), ...(s.name ? { name: s.name } : {}), ...(s.note ? { note: s.note } : {}) });
/** An engine's workout, as it's kept. One that was recorded goes by its own id again. */
const keep = (w: AnyWorkout): SessionWorkout => ({ id: w.sourceId ?? w.id, sport: w.sport as Sport, kind: w.kind, name: w.name, about: plainly(w.about ?? ''), steps: w.steps.map((s) => 'repeat' in s ? { repeat: s.repeat, steps: s.steps.map(stepOf) } : stepOf(s)) });
/** The library's runs and swims are of one length each. On a day with less time than that: fewer of what's repeated, then less of the rest. Null when there's no time for even the least of it. */
function fitted(w: SessionWorkout, minutes: number, n: Used): SessionWorkout | null {
  if (measured(w, n).minutes <= minutes) return w; const steps = structuredClone(w.steps), long = () => measured({ ...w, steps }, n).minutes, sets = () => steps.reduce((m, s) => Math.max(m, 'repeat' in s ? s.repeat : 0), 0);
  while (long() > minutes && sets() > 2) for (const s of steps) if ('repeat' in s && s.repeat > 2) s.repeat--;
  for (let i = 0; i < 40 && long() > minutes; i++) for (const s of steps.flatMap((x) => 'repeat' in x ? x.steps : [x])) if (s.secs) s.secs = Math.max(60, Math.floor(s.secs * .9 / 30) * 30); else if (s.metres! > 100) s.metres = Math.max(100, Math.floor(s.metres! * .9 / 50) * 50);
  const total = long(); return total > minutes ? null : { ...w, id: `${w.id}-${total}`, name: `${w.name.replace(/\s\d.*$/, '')}, ${total} min`, steps };
}
const EVENT: { [P in Programmed]?: Omit<SessionWorkout, 'id' | 'kind'> } = { '10k': { sport: 'run', name: 'Your 10k', about: 'Warm up, start steadily, and finish with what you’ve kept back.', steps: [{ kind: 'warmup', secs: 600, from: .7, name: 'Warm up' }, { kind: 'steady', metres: 10000, from: .97, name: 'Your 10k' }] }, tri: { sport: 'other', name: 'Your triathlon', about: 'Steady in the water, strong on the bike, and run with what’s left.', steps: [{ kind: 'steady', secs: 5400, from: .85, name: 'Swim, ride and run' }] } };
const eventOf = (race: PlanAsk['race'], id: Programmed): SessionWorkout => race ? { ...keep(session(`rh:event:${{ sportive: 240, race: 120, tt: 60 }[race.kind]}`)!), name: race.name.slice(0, 60) } : EVENT[id] ? { id: `event-${id}`, kind: 'Event', ...EVENT[id] } : keep(session('rh:event:240')!);
/** What's ridden, run or swum in place of something hard. */
const gentle = (sport: Sport, minutes: number, n: Used): SessionWorkout | null => sport === 'ride' ? keep(compose('endurance', Math.max(20, Math.min(60, minutes)))!) : sport === 'run' || sport === 'swim' ? fitted(keep(workoutById(sport === 'run' ? 'run-easy-40' : 'swim-endurance')!), minutes, n) : null;

/* ---- how they are ---- */
const list = (xs: string[]) => xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0]!, time = (minutes: number) => minutes >= 60 ? `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}` : `${minutes} min`;
function reasons(check: Feel | undefined, night: NightRead | null): string {
  const asleep = night?.sleep ? Math.round(night.sleep / 60) : 0, out = [asleep && night!.short && asleep < 360 ? `you slept ${time(asleep)}` : check?.sleep === 0 || night?.short ? 'you slept badly' : night?.debt ? 'you’ve had some short nights' : '', check?.legs === 0 ? 'your legs are heavy' : '', check?.mood === 0 ? 'you’re not feeling good' : '',
    night?.hrvLow ? 'your heart rate variability is low' : night?.trendLow ? 'your heart rate variability has been low this week' : '', night?.rhrUp ? 'over' in night && night.over ? 'your heart beat faster than usual as you slept' : 'your resting heart rate is up' : ''].filter(Boolean); return out.length ? list(out) : 'you’ve been tired lately';
}
/** Whether how they are says today shouldn't be hard. By how tired they are from training the engines go already, so it takes something about this morning, and more than one odd reading. */
function low({ tsb, ctl }: Run, check: Feel | undefined, night: NightRead | null): boolean { const now = readyOf(tsb, ctl, check, night).v; return now < 58 && (readyOf(tsb, ctl).v - now >= 12 || !!check && [check.sleep, check.legs, check.mood].includes(0)); }

/* ---- the engines ---- */
/** A day as either engine or a programme has it. */
interface Made { day: string; kind: string; workout: SessionWorkout | null; why: string; done: boolean }
interface Run { days: Map<string, Made>; tsb: number; ctl: number; phase(monday: string): Phase | null }
type Held = Map<string, SessionWorkout[]>;
interface Tidy extends PlanAsk { held: { day: string; workout: SessionWorkout | null }[]; well: By<Night> }

/** In an order of their own, so that how they were read makes no difference, and without what the engines would trip on. */
function tidy(ask: PlanAsk): Tidy {
  const by = <T>(rows: readonly T[], at: (r: T) => string) => rows.map((r) => [`${at(r)} ${JSON.stringify(r)}`, r] as const).sort((a, b) => order(a[0], b[0])).map((x) => x[1]), s = ask.settings, takes = (a: Act) => a.sport === 'ride' || a.sport === 'run' && s.run || a.sport === 'swim' && s.swim || (a.sum?.tss ?? 0) >= 40;
  // (a walk today doesn't take the day a ride was for, so it counts from tomorrow. And nothing's been done yet that a watch dates later than today)
  const acts = by(ask.acts, (a) => String(a.start).padStart(15, '0')).filter((a) => { const day = dayOf(a.start); return day < ask.today || day === ask.today && (s.plan.is === 'programme' || takes(a)); }).map((a) => ({ ...a, start: here(a.start) }));
  return { ...ask, acts, held: by(ask.held, (h) => h.day), records: by(ask.records, (r) => r.day), well: Object.fromEntries(by(ask.nights, (n) => n.day).map((n) => [key(n.day), { hrv: n.hrv ?? null, hrv_lo: n.low ?? null, hrv_hi: n.high ?? null, rhr: n.rest ?? null, sleep: n.minutes ? n.minutes * 60 : null, score: n.score ?? null, asleep: n.asleep ?? null }])) };
}
const FAMILY: { [kind: string]: AnyWorkout['family'] } = { 'VO₂ max': 'vo2', Anaerobic: 'sprint', Sprint: 'sprint', Durability: 'durable', Recovery: 'recovery' };
/** All of a day of theirs as one, for the newer engine, which takes any workout. */
const asOne = (ws: SessionWorkout[], n: Used, day: string): AnyWorkout => { const hard = ws.find((w) => measured(w, n).hard); return { id: `held:${day}`, sport: ws[0]!.sport, kind: '', name: '', family: hard ? FAMILY[hard.kind] ?? 'threshold' : ws.length === 1 && ws[0]!.kind === 'Recovery' ? 'recovery' : 'endurance', steps: ws.flatMap((w) => flatten(timed(w, n)).map((s) => ({ kind: s.kind, secs: s.secs, from: s.from, to: s.to }))) }; };
/** The older one knows its own and the library's, by name, and no others: so the nearest to it, by what it takes out of them. And of the library's hard ones it takes all but two for easy. */
function nearest(ws: SessionWorkout[], n: Used): string {
  const [w] = ws, is = ws.map((x) => measured(x, n)), hard = is.some((m) => m.hard); if (ws.length === 1) { const known = workoutOf(w!.id); if (known && (!hard || /^(rh:|run-tempo$|swim-css$)/.test(w!.id)) && Math.abs(measured(keep(known), n).load - is[0]!.load) <= 5) return w!.id; if (w!.sport === 'run') return hard ? 'run-tempo' : is[0]!.minutes >= 60 ? 'run-long' : 'run-easy-40'; if (w!.sport === 'swim') return hard ? 'swim-css' : 'swim-endurance'; }
  const load = is.reduce((a, m) => a + m.load, 0); let best = '', off = Infinity; for (let mins = hard ? 50 : 10; mins <= 600; mins += 5) { const id = hard ? `rh:threshold:${mins}:1` : `rh:endurance:${mins}`, by = Math.abs(measure(session(id)!).tss - load); if (by < off) { off = by; best = id; } } return best;
}
/** Seconds in each power zone that the older engine would take for one of these. */
const ZONES: { [kind: string]: number[] } = { vo2: [0, 0, 0, 0, 600, 0, 0], thirty: [0, 0, 0, 0, 600, 0, 0], sprint: [0, 0, 0, 0, 0, 0, 60], threshold: [0, 0, 0, 1000, 0, 0, 0], durable: [0, 0, 0, 1000, 0, 0, 0], event: [0, 0, 0, 1000, 0, 0, 0], sweet: [0, 0, 1200, 400, 0, 0, 0], tempo: [0, 0, 1300, 0, 0, 0, 0] };

/** What came before the first thing there is of theirs isn't known, and the engines take it for nothing, so that six steady weeks look like far too much. For them it's as those first four weeks were (body.ts has the same). Somebody with next to nothing they begin from the level given, as they always did. */
function before1(a: Tidy): Act[] {
  const first = a.acts.reduce((m, x) => Math.min(m, x.start), Infinity), day = first === Infinity ? a.today : dayAt(first), long = between(day, a.today); if (long < 14 || long >= 126 || sparse(a.acts, key(a.today))) return [];
  const end = later(day, Math.min(28, long)), each = Math.round(a.acts.reduce((n, x) => n + (dayAt(x.start) < end ? x.sum?.tss ?? 0 : 0), 0) / between(day, end)); return each < 1 ? [] : Array.from({ length: 126 - long }, (_, i) => ({ start: key(later(day, -i - 1)) + DAY / 2, sport: 'other', sum: { secs: 0, moving: 0, tss: each } }));
}
function rhythm(given: Tidy, held: Held): Run {
  const { settings: s, numbers: n, today } = given, since = s.plan.is === 'rhythm' ? s.plan.since : today, older = s.run || s.swim || !!given.race && given.race.day >= later(today, -7), a: Tidy = older ? { ...given, acts: [...before1(given), ...given.acts] } : given, ftp = n.ftp || ftpSeen(a.acts, key(today), 1, null)?.ftp || 200, swaps: By<string | null> = {}, ones = new Map<string, AnyWorkout>();
  // (once today's been ridden, what counts is what they did and not what they meant to)
  const ridden = a.acts.some((x) => dayAt(x.start) === today); for (const [day, ws] of held) { if (ridden && day === today) continue; const one = ws.length ? older ? nearest(ws, n) : `held:${day}` : null; swaps[key(day)] = one; if (one && !older) ones.set(one, asOne(ws, n, day)); }
  // (the older one makes up for a ride missed on a day there's no time, and warms up for a race on one. There's no time. And it begins with its first Monday, whatever day they said)
  if (older) for (let i = 0; i < 15; i++) { const day = later(today, i), free = s.days[weekday(day)]!; if (!held.has(day) && (day < since || day !== a.race?.day && (free ? a.race && day === later(a.race.day, -1) && free < 35 : true))) swaps[key(day)] = null; }
  const input: Rhythm2Input = { today: key(today), ftp, paces: { run: speedOf('run', n), swim: speedOf('swim', n) }, acts: a.acts, records: a.records, well: a.well, feel: Object.fromEntries(Object.entries(a.checks).map(([d, f]) => [key(d), f])), wet: Object.fromEntries(a.wet.map((d) => [key(d), true])), swaps, resolveWorkout: (id) => ones.get(id ?? '') ?? null,
    prefs: { days: s.days, run: s.run, swim: s.swim, mode: s.mode, level: s.level, objective: s.aim, lean: s.aim === 'endurance' ? 'endurance' : s.aim === 'topend' ? 'punch' : 'balanced', start: key(monday(since)), at: key(since), ...(a.race ? { event: { date: key(a.race.day), kind: a.race.kind, name: a.race.name } } : {}) } };
  const first = rhythm2Plan(input), days = new Map<string, Made>(), take = (d: PlanDay, w: AnyWorkout | null | undefined) => { const day = dayAt(d.date), free = s.days[weekday(day)]!; let workout = w && !d.done ? keep(w) : null; if (workout && d.event) workout = { ...workout, name: a.race!.name.slice(0, 60) }; else if (workout) workout = fitted(workout, free, n);
    // (neither engine looks ahead: it keeps the day after a hard one of theirs easy, and not the day before)
    const is = workout && !d.event && held.get(later(day, 1))?.some((x) => measured(x, n).hard) ? measured(workout, n) : null; if (is?.hard) workout = gentle(workout!.sport, Math.min(60, is.minutes), n); days.set(day, { day, kind: d.kind, workout, why: is?.hard ? 'Easy, as tomorrow’s a hard one' : plainly(d.why), done: d.done }); };
  if (first.betaUnavailable === undefined) { for (const d of first.days) if (dayAt(d.date) >= today) take(d, d.id ? first.workouts[d.id] : null); return { days, tsb: first.ctl - first.atl, ctl: first.ctl, phase: (m) => first.recovery.until !== null && key(m) < first.recovery.until ? 'easier' : null }; }
  for (const d of first.days) if (dayAt(d.date) >= today && dayAt(d.date) < later(today, 7)) take(d, workoutOf(d.id, first.targets));
  // It looks seven days on and no further. So for the week after, it's asked again as if this one had gone as planned: each day of it done, or rested on purpose
  const next = later(today, 7), ahead: Act[] = [], rested = (day: string, tss = 0): Act => ({ start: key(day) + DAY / 2, sport: 'other', sum: { secs: 0, moving: 0, tss } });
  for (const d of first.days) { const day = dayAt(d.date); if (day < today || day >= next || d.done) continue; const run = d.kind.startsWith('run'), swim = d.kind.startsWith('swim'); ahead.push(d.id ? { start: key(day) + DAY / 2, sport: run ? 'run' : swim ? 'swim' : 'ride', sum: { secs: d.mins * 60, moving: d.mins * 60, tss: d.tss, iF: Math.sqrt(d.tss / Math.max(1, d.mins) * .6), ...(run || swim ? {} : { zones: ZONES[d.kind] ?? [0, 0, 0, 0, 0, 0, 0] }) } } : rested(day)); }
  // (someone it knows little of began from the level they gave, which it wouldn't be told of twice)
  if (first.seeded) for (let i = 1; i <= 126; i++) if (!a.acts.some((x) => dayAt(x.start) === later(today, -i))) ahead.push(rested(later(today, -i), Math.round(first.ctl)));
  const second = rhythmPlan({ ...input, today: key(next), acts: [...a.acts, ...ahead], feel: {}, well: {} }); for (const d of second.days) if (dayAt(d.date) >= next && dayAt(d.date) < later(next, 7)) take(d, workoutOf(d.id, second.targets));
  const blocks = new Map([...first.days, ...second.days].map((d) => [dayAt(d.date), d.block]));
  return { days, tsb: first.ctl - first.atl, ctl: first.ctl, phase: (m) => { const away = a.race ? (wallOf(a.race.day) - wallOf(m)) / DAY : null; if (away !== null && away >= 0 && away < 18) return away < 7 ? 'race' : 'taper'; const b = blocks.get(m) ?? blocks.get(later(m, 6)) ?? blocks.get(today); return !b ? null : b.absorb ? 'easier' : b.theme === 'aerobic' ? 'base' : 'build'; } };
}
const PHASES: { [phase: string]: Phase } = { Base: 'base', Build: 'build', Peak: 'race', Taper: 'taper' };
function programme(a: Tidy, held: Held, id: Programmed, from: string): Run {
  const weeks = layOut(PLANS.find((p) => p.id === id)!, key(monday(from))), days = new Map<string, Made>(), phases = new Map<string, Phase>(), did = new Set(a.acts.filter((x) => dayAt(x.start) === a.today).map((x) => x.sport));
  for (const w of weeks) { phases.set(dayAt(w.days[0]!.date), w.recovery ? 'easier' : PHASES[w.phase]!);
    for (const d of w.days) { const day = dayAt(d.date); if (day < a.today || day < from) continue; const race = a.race?.day === day ? a.race : undefined, asked = race || d.id === 'event' ? eventOf(race, id) : d.id ? keep(workoutById(d.id)!) : null;
      // (its weeks are set out with no race in mind. One of theirs in the middle has nothing hard beside it)
      const away = a.race && !race && asked && measured(asked, a.numbers).hard ? (wallOf(day) - wallOf(a.race.day)) / DAY : 0, beside = away === -1 ? keep(session('rh:openers:40')!) : away === 1 ? gentle(asked!.sport, 40, a.numbers) ?? keep(compose('recovery', 40)!) : null, w2 = beside ?? asked, done = day === a.today && !!w2 && (did.has(w2.sport) || w2.sport === 'other' && did.size > 0); days.set(day, { day, kind: '', workout: done || held.has(day) ? null : w2, why: race ? `${race.name}: the day it’s all been for` : beside ? away < 0 ? `Openers: ${a.race!.name} is tomorrow` : `Easy, the day after ${a.race!.name}` : w2?.kind === 'Event' ? 'The day it’s all been for' : `Week ${w.week} of ${weeks.length}, ${w.recovery ? 'an easier one' : { Base: 'building the miles', Build: 'the harder work', Peak: 'close to the day itself', Taper: 'less, to be fresh for the day' }[w.phase]}`, done }); } }
  const stress = dailyStress(a.acts), first = Math.min(...a.acts.map((x) => x.start), key(a.today)), form = a.acts.length >= 6 ? fitness(stress, first, key(a.today)).at(-1)! : null; return { days, tsb: form?.tsb ?? 0, ctl: form?.ctl ?? 50, phase: (m) => phases.get(m) ?? null };
}

/* ---- what gets in the way ---- */
type Set1 = { workout: SessionWorkout | null; why: string };
const between = (a: string, b: string) => Math.round((wallOf(b) - wallOf(a)) / DAY), keepIn = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** (What a session says for itself is in the diary, where others may read it. So being ill or hurt isn't in it: only that it's easier, for now.)
 *  The days that being away, busy, ill or hurt changes, and the way back from each. What's cut is how long, before how hard: that's what keeps fitness (Hickson; Spiering and others). Coming back goes by days, as nobody can say how somebody's body is but them. */
function round1(a: Tidy, run: Run, theirs: (day: string) => boolean): Map<string, Set1> {
  const out = new Map<string, Set1>(), { settings: s, numbers: n, today } = a, breaks = a.breaks ?? []; if (!breaks.length) return out;
  for (const [day, d] of run.days) {
    if (d.done || theirs(day) || day === a.race?.day) continue; const w = d.workout, is = w && measured(w, n); let to: SessionWorkout | null | undefined, why = '';
    const say = (workout: SessionWorkout | null, because: string) => { if (to !== undefined && (to === null || workout && measured(workout, n).load >= measured(to, n).load)) return; to = workout; why = because; };
    for (const b of breaks) {
      const body = b.kind === 'ill' || b.kind === 'hurt', /* (until they say they're better nobody else can, so nothing's put back before they do) */ last = body && !b.to && (b.asks ? b.asks < today : b.worse) ? later(today, 400) : lastOf(b, today), stops = (x: Sport) => !b.sports?.length || b.sports.includes(x), other = (['ride', 'run', 'swim'] as const).find((x) => !stops(x) && (x === 'ride' || s[x])); if (day < b.from) continue;
      if (day <= last) {
        if (b.kind === 'ill') say(b.worse || !w ? null : gentle(w.sport, Math.min(30, is!.minutes), n), b.worse ? 'Rest, for now' : 'Short and easy, for now');
        else if (b.kind === 'away') { if (b.share <= 0) say(null, 'You’re away'); else if (w && stops(w.sport)) say(other ? gentle(other, Math.min(40, is!.minutes), n) : null, 'What you can do while you’re away'); else if (w) say(fitted(w, Math.max(20, Math.floor(is!.minutes * b.share)), n) ?? gentle(w.sport, 30, n), 'Less, while you’re away'); }
        else if (b.kind === 'busy') { if (b.why && a.settings.plan.is === 'programme' && ['taper', 'race'].includes(run.phase(monday(day)) ?? '')) continue; /* (a programme has weeks of its own, whatever time they've said they have, and eases into its end by itself) */ const free = a.settings.plan.is === 'programme' ? Math.max(20, Math.floor((is?.minutes ?? 0) * b.share / 5) * 5) : Math.floor(s.days[weekday(day)]! * b.share / 5) * 5; if (w && is!.minutes > free) say(free < 20 ? null : fitted(w, free, n) ?? gentle(w.sport, free, n), b.why ?? 'Shorter, as you’re busy'); }
        else if (w && stops(w.sport)) say(b.worse ? other ? gentle(other, Math.min(45, is!.minutes), n) : null : gentle(w.sport, Math.max(20, Math.floor(is!.minutes * .6)), n), b.worse ? other ? 'Instead, for now' : 'Rest, for now' : 'Short and easy, for now');
        else if (w && b.worse && is!.hard) say(gentle(w.sport, Math.min(60, is!.minutes), n), 'Easy, for now');
        continue;
      }
      const since = between(last, day), long = between(b.from, last) + 1; if (!w) continue;
      if (b.kind === 'ill') { const back = b.worse ? keepIn(long, 3, 10) : keepIn(Math.ceil(long / 2), 2, 5); if (since <= back) say(gentle(w.sport, Math.min(is!.minutes, since * 2 <= back ? 30 : 45), n), 'Easy, on the way back'); }
      else if (b.kind === 'hurt' && stops(w.sport)) { const back = b.worse ? 14 : 5; if (since <= back) say(gentle(w.sport, Math.max(20, Math.floor(Math.min(60, is!.minutes) * backOf(Math.max(4, back), since - 1))), n), 'Easy, and not far, on the way back'); }
      else if (b.kind === 'away' && b.share < .3 && since <= easyAfter(long) && (is!.hard || is!.minutes > 60)) say(gentle(w.sport, Math.min(60, is!.minutes), n), 'Easy, for your first days back');
    }
    if (to !== undefined && JSON.stringify(to) !== JSON.stringify(w)) out.set(day, { workout: to, why });
  }
  return out;
}
/** No run goes much past the longest they've run in a month, however much time the day has. */
function notFar(a: Tidy, days: Map<string, Made>): void {
  const n = a.numbers, runs = [...days.values()].filter((d) => d.workout?.sport === 'run' && d.workout.kind !== 'Event'); if (!runs.length) return; const next = later(a.today, 7), known = a.acts.some((x) => x.sport === 'run'); if (!known && a.settings.plan.is === 'programme') return; let week = 0;
  for (const d of runs) {
    const w = d.workout!, far = runMetres(w, n), minutes = measured(w, n).minutes, most = Math.max(longestRun(a.acts, key(d.day), n), d.day >= next ? week : 0), free = most ? Math.floor(minutes * most * SPIKE / far) : 30, cut = far > most * SPIKE && minutes > Math.max(20, free) ? (w.id.startsWith('run-long') && free < 45 ? null : fitted(w, Math.max(20, free), n)) ?? gentle('run', Math.max(20, free), n) : null;
    if (cut) Object.assign(d, { workout: cut, why: `${d.why}. ${most ? 'No further than a little over your longest lately' : 'Not far, as you haven’t run lately'}` }); if (d.day < next) week = Math.max(week, runMetres(d.workout!, n));
  }
}

/** A fortnight from today, or to the end of a programme. The same things given make the same plan, so nothing is written when nothing changed. */
export function planOf(ask: PlanAsk): PlanMade {
  const as = tidy(ask), { today, numbers: n, settings: { plan } } = as, night = nightSeen(as.well, key(today)), a: Tidy = { ...as, well: calmed(as.well, key(today)) }, held: Held = new Map(), sessions: PlannedSession[] = [], check = a.checks[today];
  for (const h of a.held) held.set(h.day, [...held.get(h.day) ?? [], ...h.workout ? [h.workout] : []]);
  const make = (t: Tidy, also?: SessionWorkout): Run => { const taken = also ? new Map([...held, [today, [also]]]) : held; return plan.is === 'programme' ? programme(t, taken, plan.id, plan.from) : rhythm(t, taken); };
  let run: Run | null = plan.is === 'none' ? null : make(a), eased: PlannedSession['eased'] = null, resting = ''; const round = new Map<string, Set1>();
  // (the engine's told what those days came to, so that the rest is made round them: and as it may then put on another day what one of them couldn't have, they're looked at again until there's nothing to change)
  for (let i = 0; run && i < 14; i++) { const more = round1(a, run, (day) => held.has(day) || round.has(day)); if (!more.size) break; for (const [day, x] of more) round.set(day, x); const taken = new Map(held); for (const [day, x] of round) taken.set(day, x.workout ? [x.workout] : []); const again = plan.is === 'programme' ? programme(a, taken, plan.id, plan.from) : rhythm(a, taken); for (const [day, x] of round) again.days.set(day, { day, kind: again.days.get(day)?.kind ?? '', done: false, ...x }); run = again; }
  const now = run?.days.get(today);
  if (run && now && !now.done && !held.has(today) && !round.has(today) && (check || night)) {
    // what would today have been, if nobody had said how they are?
    const { [today]: _, ...checks } = a.checks, well = { ...a.well }; delete well[key(today)]; const plain = plan.is === 'programme' ? run : make({ ...a, checks, well }), was = plain.days.get(today)!.workout, before = was && measured(was, n); let is = now.workout, m = is && measured(is, n);
    // (a good night can talk the older engine into a harder day than it had. It isn't let)
    if (m?.hard && !before?.hard) { run = plain; is = was; m = before; }
    if (is && m?.hard && is.kind !== 'Event' && low(run, check, night)) { const easy = gentle(is.sport, Math.min(60, m.minutes), n); if (easy) { run = make(a, easy); run.days.set(today, { ...now, workout: is = easy }); m = measured(easy, n); } }
    if (was && before && !m) resting = reasons(check, night); else if (was && is && before && m && (before.hard && !m.hard || m.load <= before.load * .85)) { const minutes = m.minutes, long = minutes === 60 ? 'hour' : minutes > 60 ? time(minutes) : `${minutes} minutes`; eased = { was: was.name, say: `${was.name} is ${m.hard ? is.name : `an eas${before.hard ? 'y' : 'ier'} ${long}`} today: ${reasons(check, night)}.` }; }
  }
  if (run) notFar(a, run.days);
  const put = (day: string, workout: SessionWorkout, why: string, more: Partial<PlannedSession> = {}) => sessions.push({ day, sport: workout.sport, workout, is: measured(workout, n), why, eased: null, held: false, light: day > later(today, 6), ...more });
  for (const d of run?.days.values() ?? []) if (d.workout && !held.has(d.day)) { const e = d.day === today ? eased : null; put(d.day, d.workout, e ? e.say : d.why, { eased: e }); }
  for (const [day, ws] of held) if (day >= today) for (const w of ws) put(day, w, 'This day’s taken, so the plan works round it.', { held: true });
  sessions.sort((x, y) => order(`${x.day} ${x.sport} ${x.workout.id}`, `${y.day} ${y.sport} ${y.workout.id}`));
  const weeks: PlanMade['weeks'] = [], end = plan.is === 'programme' ? [...run!.days.keys()].at(-1) ?? '' : plan.is === 'none' ? '' : later(today, 13); for (let m = monday(today); m <= end; m = later(m, 7)) { const phase = run!.phase(m); if (phase || plan.is === 'rhythm') weeks.push({ from: m, phase }); }
  return { sessions, weeks, changed: changes(ask.before ?? [], sessions, a, (day) => held.has(day) || !!run?.days.get(day)?.done, resting) };
}

/* ---- what changed ---- */
const nth = (d: number) => `${d}${d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th'}`, NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
function changes(before: NonNullable<PlanAsk['before']>, sessions: PlannedSession[], { today, settings, numbers: n }: Tidy, theirs: (day: string) => boolean, resting: string): PlanMade['changed'] {
  const on = <T extends { day: string; workout: SessionWorkout }>(xs: readonly T[], day: string) => xs.filter((x) => x.day === day).sort((x, y) => order(x.workout.id, y.workout.id)).map((x) => x.workout), named = (ws: SessionWorkout[]) => ws.length ? ws.map((w) => w.name).join(' and ') : null, out: PlanMade['changed'] = [], last = before.reduce((m, b) => b.day > m ? b.day : m, ''), end = settings.plan.is === 'rhythm' && last > later(today, 13) ? later(today, 13) : last;
  const sum = (ws: SessionWorkout[]) => ws.map((w) => measured(w, n)).reduce((x, m) => ({ minutes: x.minutes + m.minutes, load: x.load + m.load, hard: x.hard || m.hard }), { minutes: 0, load: 0, hard: false });
  // (a programme given up for a rhythm: past the fortnight nothing's been taken out, it just hasn't been chosen yet)
  for (let day = today; day <= end; day = later(day, 1)) {
    if (theirs(day)) continue; const was = on(before, day), now = on(sessions, day), same = JSON.stringify(was.map((w) => [w.sport, w.name, w.steps])) === JSON.stringify(now.map((w) => [w.sport, w.name, w.steps])); if (same) continue;
    const x = sum(was), y = sum(now), when = day === today ? 'today' : day === later(today, 1) ? 'tomorrow' : `${NAMES[weekday(day)]}${day > later(today, 6) ? ` the ${nth(Number(day.slice(8)))}` : ''}`, sport = now[0]?.sport, alike = x.hard === y.hard;
    const word = !now.length ? 'rest' : !was.length || sport !== was[0]!.sport ? { ride: 'a ride', run: 'a run', swim: 'a swim', walk: 'a walk', row: 'a row', strength: 'strength', other: 'something new' }[sport!] : alike && y.minutes < x.minutes * .9 ? 'shorter' : alike && y.minutes > x.minutes * 1.1 ? 'longer' : x.hard && !y.hard || y.load < x.load * .9 ? 'easier' : !x.hard && y.hard || y.load > x.load * 1.1 ? 'harder' : 'different';
    // (a few minutes here or there is written down, and isn't worth telling)
    if (word === 'different' && alike && now.length === was.length && now.every((w, i) => w.kind === was[i]!.kind)) continue;
    out.push({ day, was: named(was), now: named(now), say: `${word} ${when}${!now.length && day === today && resting ? `, as ${resting}` : ''}` });
  }
  return out;
}
