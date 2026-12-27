// A plan being made: which questions there are, what each answer comes to, and what's asked of InFlite at the end. Pure. Nothing's kept
// in InFlite until then; the draft itself stays on this device for a week (make-plan.tsx).
import type { AnswerOf, FitSettings, Fitness, Race, SendBody, Session } from '@inflite/contract';
import { PLANS, type Programmed } from '@inflite/fit';
import { DAY, addDays, cap, dateName, daysFrom, instantOn, isDay, lengthName, listOf, timeAt, weekday, weekdayName } from '../../parts/words.ts';
import { mondayOf } from './week.ts';

export type Step = 'for' | 'when' | 'now' | 'numbers' | 'lean' | 'see'; export type Goal = 'event' | 'fitter' | 'hold' | 'follow'; type Level = FitSettings['level']; type Aim = FitSettings['aim']; type Kind = Race['kind']; type Preview = AnswerOf<'plan.preview'>;
export interface PlanDraft {
  v: 1; at: number; /** where they've got to */ on: Step; /** they've been to the end, so an answer that's changed goes back there */ been: boolean;
  is: Goal; race: { id: string; kind: Kind; day: string; name: string }; follow: { id: Programmed; from: string };
  days: number[]; level: Level; aim: Aim; run: boolean; swim: boolean; numbers: { ftp: string; heart: string };
  /** what InFlite doesn't know yet, and would be the better for */ asks: ('ftp' | 'heart')[]; little: boolean;
  /** the plan as it was when this was begun, and since when, if it's one to carry on with */ base: string; since: string | null }

/* ---- the choices ---- */
export const GOALS: { value: Goal; label: string; say: string }[] = [{ value: 'event', label: 'A race or an event', say: 'The work builds up to the day, then eases off so that you’re fresh for it.' }, { value: 'fitter', label: 'Get fitter', say: 'A little more each week, and a lighter one every fourth so that it sinks in.' }, { value: 'hold', label: 'Stay where I am', say: 'Enough to keep what you have, with room for everything else.' }, { value: 'follow', label: 'Something to follow', say: 'Set weeks for one thing, from the first day to the last. They don’t change with your days.' }];
export const KINDS: { value: Kind; label: string; one: string }[] = [{ value: 'sportive', label: 'Sportive', one: 'A sportive' }, { value: 'race', label: 'Road race', one: 'A road race' }, { value: 'tt', label: 'Time trial', one: 'A time trial' }, { value: 'run', label: 'A run', one: 'A run' }, { value: 'tri', label: 'Triathlon', one: 'A triathlon' }, { value: 'other', label: 'Something else', one: 'An event' }];
export const LEVELS: { value: Level; label: string }[] = [{ value: 'none', label: 'Hardly at all' }, { value: 'some', label: 'Once or twice a week' }, { value: 'regular', label: 'Most weeks' }, { value: 'lots', label: 'A lot' }];
export const AIMS: { value: Aim; label: string; say: string }[] = [{ value: 'balanced', label: 'All-round', say: 'A bit of everything, in turn.' }, { value: 'endurance', label: 'Long days', say: 'More of the long, steady rides that carry you through a whole day out.' }, { value: 'threshold', label: 'Steady and strong', say: 'More of the work that lets you hold a hard pace for longer.' }, { value: 'topend', label: 'Short and hard', say: 'More short efforts, for sharp climbs and quick finishes.' }];
export const STARTS: { label: string; days: number[] }[] = [{ label: 'Evenings and weekends', days: [0, 60, 0, 60, 0, 120, 90] }, { label: 'Weekends only', days: [0, 0, 0, 0, 0, 150, 120] }, { label: 'Most days', days: [45, 60, 60, 60, 0, 150, 90] }];
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], EVERY = { step: 15, most: 360 } as const;
/** Fixed plans, that are the same for everyone. */
export const FOLLOW: { id: Programmed; name: string; weeks: number; about: string }[] = PLANS.map((p) => ({ id: p.id as Programmed, name: p.name, weeks: p.weeks, about: p.about.replaceAll("'", '’') }));
/** What InFlite's plan eases off for. The rest are days it works round. */
const RIDDEN: ReadonlySet<Kind> = new Set(['sportive', 'race', 'tt']);
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], inWords = (n: number) => WORDS[n] ?? String(n), FAR = 365, sooner = (a: Race, b: Race) => a.day < b.day ? -1 : 1, sum = (days: number[]) => days.reduce((n, m) => n + m, 0), nextMonday = (today: string) => weekday(today) === 1 ? today : addDays(mondayOf(today), 7);

/* ---- beginning ---- */
/** There's one going. (One to follow that has had its last week is over, and the next is begun afresh.) */
export const changing = (s: FitSettings, today: string) => s.plan.is !== 'none' && !(s.plan.is === 'programme' && endOf(s.plan) < today);
/** The parts of their settings that this changes: one that's the same is the same plan, whatever else they've set. */
export const baseOf = (s: FitSettings): string => JSON.stringify([s.plan, s.days, s.level, s.aim, s.mode, s.run, s.swim]);
export const elsewhere = (d: PlanDraft, s: FitSettings) => d.base !== baseOf(s);
/** Whether the plan would have to guess how fit they are: it goes by the last six weeks (packages/fit, `sparse`). */
export const littleToGoBy = (f: Pick<Fitness, 'first' | 'form'>, today: string) => !f.first || daysFrom(f.first, today) < 28 || (f.form?.of ?? 0) < 6;
export function newDraft(f: Fitness, races: readonly Race[], { today, now, id }: { today: string; now: number; /** for a race that isn't there yet */ id: string }): PlanDraft {
  const s = f.settings, going = changing(s, today), plan = going ? s.plan : { is: 'none' as const }, near = races.filter((x) => x.day >= today && daysFrom(today, x.day) <= FAR && !x.result).sort(sooner), r = near.find((x) => RIDDEN.has(x.kind)) ?? near[0];
  return { v: 1, at: now, on: going ? 'see' : 'for', been: going, is: plan.is === 'programme' ? 'follow' : plan.is === 'none' ? 'fitter' : s.mode === 'hold' ? 'hold' : r ? 'event' : 'fitter', race: r ? { id: r.id, kind: r.kind, day: r.day, name: r.name } : { id, kind: 'sportive', day: '', name: '' }, follow: plan.is === 'programme' ? { id: plan.id, from: plan.from } : { id: 'ftp', from: nextMonday(today) },
    days: s.days, level: s.level, aim: s.aim, run: s.run, swim: s.swim, numbers: { ftp: '', heart: '' }, asks: (['ftp', 'heart'] as const).filter((n) => !f.numbers[n]), little: littleToGoBy(f, today), base: baseOf(s), since: plan.is === 'rhythm' ? plan.since : null };
}
/** One that was begun on this device, for a week. A day to begin on that has gone by is moved to one that hasn't. */
export function keptDraft(x: unknown, now: number, today?: string): PlanDraft | null {
  const d = x as PlanDraft | null | undefined; if (!d || d.v !== 1 || !(now - d.at < 7 * DAY)) return null; return today && d.follow.from < mondayOf(today) && !d.base.includes(d.follow.from) ? { ...d, follow: { ...d.follow, from: nextMonday(today) } } : d;
}

/* ---- one step after another ---- */
export const stepsOf = (d: PlanDraft): Step[] => ['for', ...d.is === 'follow' ? [] : ['when', ...d.little ? ['now'] : []], ...d.asks.length ? ['numbers'] : [], ...d.is === 'follow' ? [] : ['lean'], 'see'] as Step[];
export const stepSaid = (d: PlanDraft, on: Step) => { const all = stepsOf(d); return `Step ${all.indexOf(on) + 1} of ${all.length}`; };
export const after = (d: PlanDraft, on: Step): Step | null => stepsOf(d)[stepsOf(d).indexOf(on) + 1] ?? null, before = (d: PlanDraft, on: Step): Step | null => stepsOf(d)[stepsOf(d).indexOf(on) - 1] ?? null;
export type Wrong = Partial<Record<'day' | 'from' | 'days' | 'ftp' | 'heart', string>>;
const RANGE = { ftp: [50, 600, ' watts'], heart: [80, 230, ''] } as const, read = (t: string) => { const n = Number(t.trim().replace(',', '.')); return t.trim() ? n : null; };
/** Why this one can't be left yet, beside what it's about. */
export function wrongIn(d: PlanDraft, on: Step, today: string): Wrong {
  if (on === 'for' && d.is === 'event') { const { day } = d.race; return !isDay(day) ? { day: 'Choose the day it’s on.' } : day < today ? { day: 'That day has passed. Choose one to come.' } : daysFrom(today, day) > FAR ? { day: 'Come back nearer the time, or choose Get fitter.' } : {}; }
  if (on === 'for' && d.is === 'follow' && endOf(d.follow) < today) return { from: 'It would be over by now. Choose a later day.' };
  if (on === 'when' && !sum(d.days)) return { days: 'Say how long you have on at least one day.' };
  return on === 'numbers' ? Object.fromEntries(d.asks.flatMap((k) => { const n = read(d.numbers[k]), [from, to, unit] = RANGE[k]; return n === null || n >= from && n <= to ? [] : [[k, `That’s usually between ${from} and ${to}${unit}.`]]; })) : {};
}
/** The first question whose answer won't do: one that's left by its neighbour's row, or a day that has gone by since. There's nothing to see until it's put right. */
export const lacking = (d: PlanDraft, today: string): Step | null => stepsOf(d).find((s) => Object.keys(wrongIn(d, s, today)).length) ?? null;

/* ---- in words ---- */
export const raceName = (r: PlanDraft['race']) => r.name.trim() || KINDS.find((k) => k.value === r.kind)!.one.replace(/^An? /, '').replace(/^./, (c) => c.toUpperCase());
/** What there is to say of a race once its day's known: how long there is, or that InFlite can't build for one of those. */
export function raceSaid(d: PlanDraft, today: string): string | null {
  const { day, kind } = d.race; if (!isDay(day) || day < today) return null; const n = daysFrom(today, day);
  if (kind === 'run') return 'The plan is mostly rides, so it won’t ease off for a run, but it puts the day in your diary and works round it. First 10k, under Something to follow, is made for one.'; if (kind === 'tri') return 'The plan is mostly rides, so it won’t ease off for a triathlon, but it puts the day in your diary and works round it. Sprint triathlon, under Something to follow, is made for one.';
  if (kind === 'other') return 'InFlite keeps you fit, puts the day in your diary and works round it.'; return n < 14 ? 'Too close to build for. InFlite will keep you fresh for it.' : `${cap(inWords(Math.floor(n / 7)))} weeks to get ready.`;
}
/** The Mondays one to follow can begin on: this week's, and the next eight. */
export function startsFor(today: string): { value: string; label: string }[] { const m = mondayOf(today); return Array.from({ length: 9 }, (_, i) => addDays(m, i * 7)).map((value, i) => ({ value, label: !i ? value === today ? 'Today' : 'This week, what’s left of it' : `${i === 1 ? 'Next ' : ''}Monday${i === 1 ? ',' : ''} ${dateName(value, today)}` })); }
/** Another of them begins at its beginning; the one that's going, when it did. */
export function following(d: PlanDraft, id: Programmed, today: string): PlanDraft['follow'] {
  const [was] = JSON.parse(d.base) as [FitSettings['plan']], { from } = d.follow; if (was.is === 'programme' && was.id === id && endOf(was) >= today) return { id, from: was.from };
  return { id, from: startsFor(today).some((x) => x.value === from) && !(was.is === 'programme' && was.from === from) ? from : nextMonday(today) };
}
const planned = (id: Programmed) => FOLLOW.find((x) => x.id === id)!;
export const endOf = (f: PlanDraft['follow']) => addDays(mondayOf(f.from), planned(f.id).weeks * 7 - 1), followSaid = (f: PlanDraft['follow'], today: string) => `It ends on Sunday ${dateName(endOf(f), today)}.`;
/** "5 h 30 min a week over four days. Rest on Monday, Wednesday and Friday." */
export function daysSaid(days: number[]): string {
  const on = DAYS.filter((_, i) => days[i]), off = DAYS.filter((_, i) => !days[i]), all = `${lengthName(sum(days))} a week`; if (!on.length) return 'No time on any day yet.'; if (on.length === 1) return `${all}, all on ${on[0]}.`;
  return on.length === 7 ? `${all}, with something every day. InFlite still gives you a rest when you need one.` : `${all} over ${inWords(on.length)} days. Rest on ${off.length > 3 ? `the other ${inWords(off.length)}` : listOf(off)}.`;
}
/** Each answer so far, as a line that opens it again. */
export function answersOf(d: PlanDraft, today: string): { step: Step; title: string; detail: string }[] {
  const on = DAYS.filter((_, i) => d.days[i]), also = [d.run && 'a run', d.swim && 'a swim'].filter((x) => !!x) as string[], n = (k: 'ftp' | 'heart') => d.asks.includes(k) ? read(d.numbers[k]) : null, ftp = n('ftp'), heart = n('heart');
  const each: Record<Exclude<Step, 'see'>, [string, string]> = {
    for: d.is === 'event' ? [raceName(d.race), `${KINDS.find((k) => k.value === d.race.kind)!.one}${isDay(d.race.day) ? `, ${weekdayName(d.race.day)} ${dateName(d.race.day, today)}` : ''}`] : d.is === 'follow' ? [planned(d.follow.id).name, `From ${weekdayName(d.follow.from)} ${dateName(d.follow.from, today)} to Sunday ${dateName(endOf(d.follow), today)}`] : d.is === 'hold' ? ['Stay where you are', 'As fit as you are now'] : ['Get fitter', 'A little more each week'],
    when: [`${lengthName(sum(d.days))} a week`, on.length === 7 ? 'Every day' : on.length ? listOf(on) : 'No day chosen'], now: [LEVELS.find((l) => l.value === d.level)!.label, 'How much you train now'],
    numbers: ftp && heart ? [`${Math.round(ftp)} watts, ${Math.round(heart)} beats a minute`, 'What you can hold for an hour'] : ftp ? [`${Math.round(ftp)} watts`, 'What you can hold for an hour'] : heart ? [`${Math.round(heart)} beats a minute`, 'What you can hold for an hour'] : ['No numbers yet', 'InFlite works them out as you go'], lean: [AIMS.find((a) => a.value === d.aim)!.label, also.length ? `And ${listOf(also)}` : d.aim === 'balanced' ? 'A bit of everything' : 'Rides only'] };
  return stepsOf(d).filter((s) => s !== 'see').map((step) => ({ step, title: each[step][0], detail: each[step][1] }));
}

/* ---- what's asked of InFlite ---- */
export const numbersOf = (d: PlanDraft): { what: 'ftp' | 'heart'; value: number }[] => d.asks.flatMap((what) => { const n = read(d.numbers[what]); return n ? [{ what, value: Math.round(n) }] : []; });
/** One that's going carries on from the day it began: its weeks don't begin again because a day has changed. */
export function settingsOf(d: PlanDraft, today: string): Partial<FitSettings> {
  return d.is === 'follow' ? { plan: { is: 'programme', id: d.follow.id, from: d.follow.from } } : { days: d.days, ...(d.little ? { level: d.level } : {}), aim: d.aim, mode: d.is === 'hold' ? 'hold' : 'build', run: d.run, swim: d.swim, plan: { is: 'rhythm', since: d.since ?? today } };
}
/** The race it's for, with everything else that was set for that day. Null when there's none, or nothing about it has changed. */
export function raceBody(d: PlanDraft, races: readonly Race[], zone: string): { id: string; body: SendBody<'races.set'> } | null {
  if (d.is !== 'event') return null; const had = races.find((r) => r.id === d.race.id), { kind, day } = d.race, name = raceName(d.race).slice(0, 80); if (had && had.kind === kind && had.day === day && had.name === name) return null;
  const { revision = 0, starts, ...more } = had ? raceAs(had, had.revision) : {}; return { id: d.race.id, body: { ...more, revision, name, kind, day, ...(starts ? { starts: instantOn(zone, day, timeAt(zone, starts)) } : {}) } };
}
/** All that's set for one, as it's sent. (Its pacing isn't in the list, and stays as it is when it isn't said.) */
export function raceAs({ id: _, item: __, plan: ___, ...r }: Race, revision: number): SendBody<'races.set'> { return { ...r, revision }; }

/* ---- seeing it ---- */
export type Phase = 'base' | 'build' | 'race' | 'taper' | 'easier'; export interface Week { from: string; minutes: number; load: number; phase: Phase | null; /** its days are chosen; otherwise it's roughly how it will go */ chosen: boolean }
const LIGHTER: Partial<Record<Phase, number>> = { easier: .6, taper: .7, race: .5 }, five = (n: number) => Math.round(n / 5) * 5;
/** Every week, to the race or for the next eight. InFlite chooses a fortnight at a time, so what's past that is how the engine goes about it (packages/fit/src/rhythm.js): blocks of four weeks, the last of each lighter, less in the eighteen days before a race. */
export function weeksOf(d: PlanDraft, { weeks }: Pick<Preview, 'weeks'>, today: string, races: readonly Race[] = []): Week[] {
  const as = (w: Preview['weeks'][number]): Week => ({ from: w.from, minutes: w.minutes, load: w.load, phase: w.phase as Phase | null, chosen: true }); if (d.is === 'follow') return weeks.map(as);
  const first = mondayOf(today), far = addDays(today, 13), whole = weeks.filter((w) => w.from >= today && addDays(w.from, 6) <= far && w.minutes > 0), usual = whole.length ? sum(whole.map((w) => w.minutes)) / whole.length : sum(d.days), race = d.is === 'event' ? d.race.day : null, days = [...race && RIDDEN.has(d.race.kind) ? [race] : [], ...ridden(d, races, today).map((r) => r.day)].sort(), since = mondayOf(d.since ?? today);
  return Array.from({ length: race ? daysFrom(first, mondayOf(race)) / 7 + 1 : 8 }, (_, i) => addDays(first, i * 7)).map((from): Week => {
    const known = weeks.find((w) => w.from === from); if (known && addDays(from, 6) <= far) return as(known);
    const next = days.find((x) => x >= from), away = next ? daysFrom(from, next) : null, k = daysFrom(since, from) / 7, phase: Phase = away !== null && away < 7 ? 'race' : away !== null && away < 18 ? 'taper' : k % 4 === 3 && !(away !== null && away <= 21) ? 'easier' : k < 4 ? 'base' : 'build';
    return { from, minutes: five(usual * (phase === 'easier' && d.is === 'hold' ? .8 : LIGHTER[phase] ?? 1)), load: 0, phase, chosen: false };
  });
}
const PHASED: Record<Phase, string> = { base: 'steady riding', build: 'harder work', easier: 'a lighter week', taper: 'easing off', race: 'close to the day itself' };
export const weekSaid = (w: Week, d: PlanDraft) => !w.minutes ? 'Nothing planned' : [`${w.chosen ? '' : 'About '}${lengthName(w.minutes)}`, w.phase === 'race' && d.is === 'event' ? `the week of ${raceName(d.race)}` : w.phase && PHASED[w.phase]].filter(Boolean).join(', ');
/** The whole of it in a sentence. */
export function weeksSummary(all: Week[], d: PlanDraft, today: string): string {
  const top = all.reduce((a, w) => w.minutes > a.minutes ? w : a, all[0]!), long = `the longest ${top.chosen ? '' : 'about '}${lengthName(top.minutes)}`, n = all.length, weeks = `${inWords(n)} ${n === 1 ? 'week' : 'weeks'}`;
  if (d.is === 'follow') { const { name, weeks: of } = planned(d.follow.id); return n === 1 ? `The one week that’s left of ${name}, ${lengthName(top.minutes)}.` : n >= of ? `All ${weeks} of ${name}, ${long}.` : `The ${weeks} that are left of ${name}, ${long}.`; }
  return d.is === 'event' ? n === 1 ? `${raceName(d.race)} is this week, on ${weekdayName(d.race.day)}.` : `${cap(weeks)} to ${raceName(d.race)} on ${dateName(d.race.day, today)}, ${long}.` : `The next ${weeks}, ${long}, with a lighter one every fourth.`;
}
/** The others that are in their races, which a plan eases off for whatever else it's for. */
const ridden = (d: PlanDraft, races: readonly Race[], today: string) => races.filter((r) => RIDDEN.has(r.kind) && r.day >= today && !(d.is === 'event' && r.id === d.race.id)).sort(sooner);
export const alsoSaid = (d: PlanDraft, races: readonly Race[], today: string): string | null => { const [r] = ridden(d, races, today); return !r || d.is === 'event' && r.day > d.race.day ? null : `${r.name} on ${dateName(r.day, today)} is in your races, so ${d.is === 'follow' ? 'the days beside it are easier' : `the plan eases off for it${d.is === 'event' ? ' first' : ''}`}.`; };
/** InFlite works out a plan with the races it has, so the days beside one that isn't in yet are as if it weren't there. */
export const closeSaid = (d: PlanDraft, races: readonly Race[], today: string): string | null => { const r = d.race; return d.is === 'event' && RIDDEN.has(r.kind) && daysFrom(today, r.day) < 18 && !races.some((x) => x.id === r.id && x.day === r.day && x.kind === r.kind) ? `These days are from before ${raceName(r)} is in your plan. The ones nearest to it get easier once it is.` : null; };
export const firstDays = (d: PlanDraft, { sessions }: Pick<Preview, 'sessions'>, today: string): { day: string; sessions: Session[]; race: string | null }[] => Array.from({ length: 7 }, (_, i) => addDays(today, i)).map((day) => ({ day, sessions: sessions.filter((s) => s.day === day), race: d.is === 'event' && d.race.day === day ? raceName(d.race) : null }));
