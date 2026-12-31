// Power: the most they've held for each of six lengths in three months, beside the most it could be, and the session that would help most. For somebody who runs and has no power, the six are
// distances and what's held is a time. What it could be is what they've done in the last year or ever, or for a ride what their other efforts say of it: it's never anybody else's. Pure.
import type { Session, Workout } from '@inflite/contract';
import { powerModel } from '@inflite/fit';
import { minutesShort } from '@inflite/ui/more/written.ts';
import { usedOf } from '../parts/fit/workout.ts';
import { LOCALE, addDays, count, dateName, dayShort, weekday } from '../parts/words.ts';
import { clock, type Got } from '../screens/fitness/says.ts';
import type { FitsAsk, FitsMade } from './fits-paper.ts';
import type { MorePress } from './fits-more.tsx';
import type { FitsPower } from './parts-fits.ts';
import { DRAWN } from './progress-paper.ts';
import { askedSaid, fitBits } from './fits-week.ts';

type Petal = FitsPower['petals'][number]; type Best = Got['curve'][number];
/** Each length: under its petal, as a heading, and in "the most to gain is at". */
const NAMES: Record<number, [label: string, name: string, at: string]> = {
  5: ['5 s', '5 seconds', 'five seconds'], 30: ['30 s', '30 seconds', 'thirty seconds'], 60: ['1 min', '1 minute', 'one minute'], 300: ['5 min', '5 minutes', 'five minutes'], 1200: ['20 min', '20 minutes', 'twenty minutes'], 3600: ['1 h', '1 hour', 'an hour'],
  1000: ['1 km', '1 kilometre', 'one kilometre'], 1609: ['1 mile', '1 mile', 'one mile'], 5000: ['5 km', '5 kilometres', 'five kilometres'], 10_000: ['10 km', '10 kilometres', 'ten kilometres'], 21_097: ['Half', 'Half marathon', 'the half marathon'], 42_195: ['Marathon', 'Marathon', 'the marathon'],
};
/** By what kind of rider they are, as their records say it. */
const MADE: Record<string, string> = { Diesel: 'Made for the long ones', Climber: 'Made for the hills', Puncheur: 'Made for the short hills', Sprinter: 'Made for the finish' };
/** What does most for each length, from InFlite's own. */
const HELPS: Record<number, string> = { 5: 'sprints', 30: '30-30', 60: 'vo2-5x4', 300: 'vo2-5x4', 1200: 'ss-3x12', 3600: 'ftp-2x20' };
/** Under this there's something to gain. */
export const CLOSE = .96;
const two = (n: number) => Math.round(n * 100) / 100, watts = (n: number) => Math.round(n).toLocaleString(LOCALE);
/** "4 minutes 8 seconds" */
export function secondsAloud(secs: number): string { const s = Math.round(secs), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, over = s % 60; return [h && count(h, 'hour'), m && count(m, 'minute'), over && count(over, 'second')].filter(Boolean).join(' ') || '0 seconds'; }

/** What theirs is of. Null until the year's in. Whoever has no power at all is asked for as a runner: whether they are one is what that answers. */
export const heldBy = (year: Got | null): 'ride' | 'run' | null => !year ? null : bests(year.curve, 'ride').size ? 'ride' : 'run';
function bests(curve: readonly Pick<Best, 'at' | 'value' | 'day'>[] | undefined, by: 'ride' | 'run'): Map<number, Pick<Best, 'value' | 'day'>> { return new Map((curve ?? []).filter((b) => DRAWN[by].includes(b.at) && b.value > 0).map((b) => [b.at, b])); }

/** One length, and how near it is to the most it could be. */
interface Held { at: number; petal: Petal; near: number | null }
/** The six, clockwise. Null until enough of it's in. */
export function heldOf(o: { a: Pick<FitsAsk['a'], 'today'>; year: Got | null; more: Pick<FitsAsk['more'], 'by' | 'lately' | 'runs' | 'ever'> }): Held[] | null {
  const { more, year } = o, today = o.a.today, by = heldBy(year), lately = more.by === by ? more.lately : null; if (!by || !lately || by === 'run' && !more.runs) return null;
  const ride = by === 'ride', now = bests(lately.curve, by), best = bests(ride ? year!.curve : more.runs!.curve, by), ever = bests(more.ever?.bests.filter((b) => ride === (b.kind === 'power')), by), better = (a: number, b: number) => ride ? a > b : a < b, said = (n: number) => ride ? `${watts(n)} W` : clock(n), aloud = (n: number) => ride ? `${watts(n)} watts` : secondsAloud(n);
  return DRAWN[by].map((at): Held => {
    const [label, name] = NAMES[at]!, id = String(at), v = now.get(at), y = best.get(at), e = ever.get(at), top = y && !(e && better(e.value, y.value) && said(e.value) !== said(y.value)) ? { ...y, of: 'year' as const } : e ? { ...e, of: 'ever' as const } : undefined, words = top && `Your best${top.of === 'year' ? ' in the last year' : ''} is ${said(top.value)}, on ${dateName(top.day, today)}.`;
    if (!v) return { at, near: null, petal: { id, label, title: name, text: words ?? 'Nothing in the last three months.', says: `${name}, nothing in the last three months${words ? `. ${words.replace(/\.$/, '')}` : ''}` } };
    // (by their other lengths alone: with its own among them it would only be told what it said)
    const other = ride && at > 5 ? modelled(lately.curve, at) : null, byModel = other !== null && better(other, top?.value ?? 0) && better(other, v.value), could = byModel ? other : top && better(top.value, v.value) ? top.value : null;
    if (could === null || said(could) === said(v.value)) { const its = more.ever && (e || !ride) ? 'It’s the best you’ve done' : 'It’s your best in the last year'; return { at, near: 1, petal: { id, label, value: said(v.value), at: 1, title: `${name}, ${said(v.value)}`, text: `${its}.`, says: `${name}, ${aloud(v.value)}. ${its}` } }; }
    const near = two(Math.min(1, ride ? v.value / could : could / v.value)); return { at, near, petal: { id, label, value: said(v.value), could: said(could), at: near, title: `${name}, ${said(v.value)}`, text: byModel ? `Going by your other efforts, it could be about ${said(could)}.` : words!, says: `${name}, ${aloud(v.value)}. It could be ${ride ? watts(could) : aloud(could)}` } };
  });
}
/** What the rest of their three months says of a length. Null where that's at the end of what the sum will say of anybody, which is no answer. */
function modelled(curve: readonly Best[], at: number): number | null { const m = powerModel(Object.fromEntries(curve.filter((b) => b.at !== at && b.value > 0).map((b) => [b.at, b.value]))), v = m && m.wPrime > 2000 && m.wPrime < 45_000 ? m.power(at) : null; return v !== null && Number.isFinite(v) && v > 0 ? v : null; }
/** The one with most to gain, where there's enough of it to say. */
export const weakest = (all: Held[]): Held | null => all.reduce<Held | null>((a, b) => b.near !== null && b.near < CLOSE && (!a || b.near < a.near!) ? b : a, null);

export function powerOf(o: FitsAsk): FitsMade {
  const base = { id: 'power', k: 'fitsPower' as const, label: 'Power' }, none: FitsMade = { does: {}, part: { ...base, says: 'Power, not known yet', none: { title: 'Nothing to go on yet', text: 'This needs a power meter, or a few runs.' } } }; if (!o.a.f.count) return none;
  const all = heldOf(o); if (!all) return { does: {}, part: { ...base, says: 'Power, not here yet', waits: true } }; const ride = heldBy(o.year) === 'ride'; if (!ride && !o.more.runs!.curve.some((b) => b.value > 0)) return none;
  const some = all.some((x) => x.near !== null), least = weakest(all), at = least && NAMES[least.at]![2], helps = ride && least ? helpsOf(o, HELPS[least.at]!) : null;
  return { does: helps?.does ?? {}, part: { ...base, says: `Power, ${at ? `most to gain at ${at}` : some ? 'nothing far behind' : 'nothing in the last three months'}`, got: { title: ride && MADE[o.more.ever?.rider?.name ?? ''] || 'What you can hold', text: at ? `The most to gain is at ${at}.` : some ? 'Nothing’s far behind.' : 'Nothing in the last three months.', petals: all.map((x) => x.petal), ...(helps ? { helps: helps.got } : {}) } } };
}

/* ---- the session that would help ---- */
/** What's known of a day: what's on it, and whether it's a hard one. */
interface Known { sessions: Session[]; hard: boolean }
/** The days that are known, by their dates: this week's, and next week's once it's in. */
function daysKnown(o: FitsAsk): Map<string, Known> {
  const put = (sessions: Session[], hard = false): Known => ({ sessions, hard: hard || sessions.some((s) => s.is.hard) });
  return new Map([...(o.a.week ?? []).map((d): [string, Known] => [d.date, put(d.lines.flatMap((l) => l.it && (l.state === 'ahead' || l.state === 'done') ? [l.it] : []), (o.splits?.get(d.date)?.hard ?? 0) >= 10)]), ...(o.more.next?.days ?? []).map((d): [string, Known] => [d.date, put(d.sessions.filter((s) => s.state === 'planned' || s.state === 'done'))])]);
}
/** The first day from tomorrow to a week on that has room for it, and nothing hard on it or beside it. A day beside one that isn't known won't do.
 * It's for whoever has a plan: how fit they are can still be a guess, as that says nothing of what's on a day. */
export function dayFor(o: FitsAsk, minutes: number, sport: Session['sport'] = 'ride'): { day: string; instead: Session | undefined } | null {
  const { f, today } = o.a, s = o.season; if (f.settings.plan.is === 'none' || !s) return null; const days = daysKnown(o), beside = (d: string) => { const k = days.get(d); return !!k && !k.hard; };
  const off = (d: string) => s.breaks.some((b) => b.kind !== 'busy' && d >= b.from && (!b.to || d <= b.to)), race = (d: string) => s.races.some((r) => d >= addDays(r.day, -Math.max(1, r.taper)) && d <= addDays(r.day, 1)) || f.race?.day === d; if (off(today)) return null;
  for (let i = 1; i <= 7; i++) {
    const day = addDays(today, i), k = days.get(day); if (!k || k.hard || off(day) || race(day) || !beside(addDays(day, -1)) || !beside(addDays(day, 1))) continue; const instead = k.sessions.find((x) => x.sport === sport && x.state === 'planned'), rest = k.sessions.filter((x) => x !== instead).reduce((n, x) => n + x.is.minutes, 0);
    if (!instead?.held && (f.settings.days[weekday(day) - 1] ?? 0) >= minutes + rest) return { day, instead };
  } return null;
}
function helpsOf(o: FitsAsk, id: string): { got: NonNullable<FitsPower['helps']>; does: Record<string, MorePress> } | null {
  const { f, today, online, busy, guest } = o.a, w = o.more.workouts?.find((x) => x.id === id); if (!w) return null; const n = usedOf(f.numbers), of = (x: Workout, minutes: number, href: string) => ({ name: x.name, time: minutesShort(minutes), says: askedSaid(x, n, minutes).replace(/ × /g, ' by '), href, bits: fitBits(x, n) });
  // (one that's in the plan already is that one, as they'll find it there)
  const there = [...daysKnown(o)].sort(([a], [b]) => a < b ? -1 : 1).flatMap(([d, k]) => d >= today ? k.sessions : []).find((s) => s.state === 'planned' && s.workout.id === id); if (there) { const when = dayShort(there.day, today); return { does: {}, got: { ...of(there.workout, there.is.minutes, `/fitness/session/${there.id}`), text: `It’s in your plan ${/^to/.test(when) ? when : `on ${when}`}.` } }; }
  const its = of(w, w.is.minutes, `/fitness/workouts/${encodeURIComponent(id)}`), on = guest ? null : dayFor(o, w.is.minutes); if (!on) return { does: {}, got: its };
  const text = !online ? 'Adding it needs a connection.' : on.instead ? `It takes the place of ${on.instead.workout.name} that day.` : ''; return { does: { add: { add: { day: on.day, workout: id } } }, got: { ...its, ...(text ? { text } : {}), act: { id: 'add', label: `Add it to ${dayShort(on.day, today)}`, kind: 'go', ...(!online || busy ? { off: true } : {}) } } };
}
