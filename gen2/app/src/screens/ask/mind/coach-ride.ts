// One ride, run or swim: as it went, against its plan and against others like it, and why it cost what it did. When two things agree that it took
// more than it should have, the next hard day can be made easier and its work put where there's room. All of it's from what was recorded.
import type { AnswerOf, FitActivity, FitBrief, Fitness, Night, Session, Workout } from '@inflite/contract';
import { fromStreams, measured, type Streams } from '@inflite/fit';
import type { Find, MindPicture } from '../../../native/parts-mind.ts';
import { hardSaid, usedOf, type Used } from '../../../parts/fit/workout.ts';
import { addDays, cap, count, dayName, dayShort, daysFrom, degrees, distance, height, instantOn, lengthName, listOf, speed, timeAt, weekday, weekdayName } from '../../../parts/words.ts';
import { effortsOf, hrefTo, moveOf } from '../../fitness/done.ts';
import { FELT, feltAs } from '../../fitness/season-words.ts';
import { sportName } from '../../fitness/week.ts';
import { best, onDay, taken, type Step } from '../records.ts';
import { helpFirst } from './coach-care.ts';
import { stopped } from './coach-life.ts';
import { HERE, act, carried, clockOf, dayIn, dayNumber, figures, find, idPart, inDay, middle, named, numberIn, quiet, round2, soon, telling, told, waiting, wordIn } from './coach-reads.ts';
import type { Ctx, Look } from './types.ts';

type Plan = AnswerOf<'plan.get'>; const WIDE = 48;

/* ---- as it went ---- */
type Effort = Extract<MindPicture, { p: 'effort' }>;
export interface Traced { bars: (number | null)[]; heart: (number | null)[]; /** the most their heart did in each part, as it was */ beats: (number | null)[]; /** degrees, on the whole */ warm: number | null }
const mean = (all: number[]) => all.length ? all.reduce((n, x) => n + x, 0) / all.length : null;
/** Its samples as they come: a Response, bytes, or already read. */
async function streamsIn(got: unknown): Promise<Streams> {
  if (got && typeof got === 'object' && 'v' in got && 't' in got) return got as Streams; const bytes = got instanceof Response ? await got.clone().arrayBuffer() : got as ArrayBuffer, head = new Uint8Array(bytes instanceof ArrayBuffer ? bytes : (bytes as Uint8Array).slice().buffer);
  const plain = head[0] === 0x1f && head[1] === 0x8b ? new Response(new Blob([head]).stream().pipeThrough(new DecompressionStream('gzip'))) : new Response(head); return await plain.json() as Streams;
}
/** The work and their heart in equal parts of it. Power, or how fast where there's none. */
export function tracedOf(s: Streams): Traced | null {
  const { s: all, temp } = fromStreams(s), t = all.t as ArrayLike<number>, n = t.length; if (n < WIDE * 2) return null; const first = t[0]!, long = t[n - 1]! - first || 1, work = (all.pwr ?? all.spd) as ArrayLike<number | null> | null | undefined, hr = all.hr as ArrayLike<number | null> | null | undefined, a: number[][] = Array.from({ length: WIDE }, () => []), b: number[][] = Array.from({ length: WIDE }, () => []); if (!work && !hr) return null;
  for (let i = 0; i < n; i++) { const k = Math.min(WIDE - 1, Math.floor((t[i]! - first) / long * WIDE)), w = work?.[i], h = hr?.[i]; if (w != null && Number.isFinite(w)) a[k]!.push(w); if (h != null && h > 25) b[k]!.push(h); }
  return scaled(a.map(mean), b.map(mean), temp ? mean(temp.filter((x): x is number => x != null)) : null);
}
function scaled(work: (number | null)[], beats: (number | null)[], warm: number | null): Traced {
  const top = Math.max(1, ...work.map((x) => x ?? 0)), known = beats.filter((x): x is number => x !== null), lo = Math.min(...known), wide = Math.max(20, Math.max(...known) - lo);
  return { bars: work.map((x) => x === null ? null : round2(Math.max(0, x) / top)), heart: beats.map((x) => x === null ? null : round2(.3 + (x - lo) / wide * .68)), beats: beats.map((x) => x === null ? null : Math.round(x)), warm };
}
/** From its laps, when there's no recording to be had. */
export function fromLaps(laps: FitActivity['laps']): Traced | null {
  const last = laps.at(-1), long = last ? last.at + last.secs : 0; if (laps.length < 2 || !long) return null; const at = (i: number) => laps.find((l) => l.at + l.secs > (i + .5) / WIDE * long) ?? last!, fast = (l: FitActivity['laps'][number]) => l.avgPwr ?? (l.metres && l.secs ? l.metres / l.secs : null), all = Array.from({ length: WIDE }, (_, i) => at(i));
  return scaled(all.map(fast), all.map((l) => l.avgHr ?? null), null);
}
/** The picture: where their heart was highest, twice at the most. */
export function effortPicture(t: Traced, name: string): Effort {
  const order = t.beats.map((v, i) => ({ v: v ?? 0, i })).filter((x) => x.v).sort((a, b) => b.v - a.v), marks: typeof order = []; for (const x of order) { if (marks.length > 1) break; if (marks.every((m) => Math.abs(m.i - x.i) >= WIDE / 6 && t.beats.slice(Math.min(m.i, x.i), Math.max(m.i, x.i)).some((b) => b !== null && b < x.v - 3))) marks.push(x); } marks.sort((a, b) => a.i - b.i);
  return { p: 'effort', bars: t.bars, heart: t.heart, marks: marks.map((m) => ({ at: round2((m.i + .5) / WIDE), label: String(m.v) })), says: `${name} as it went: how hard you worked${marks.length ? `, with your heart over it, at its highest at ${listOf(marks.map((m) => `${m.v}`))} beats a minute` : ''}.` };
}
export async function tracesOf(c: Ctx, a: FitActivity): Promise<Traced | null> { if (!a.recorded) return fromLaps(a.laps); return await soon(c.read('fitness.streams', { params: { id: a.id }, query: { points: 1200 } }).then(streamsIn).then(tracedOf)) ?? fromLaps(a.laps); }

/* ---- which one ---- */
/** The one they mean: by its name or its day, and otherwise the last. */
export async function whichOne(c: Ctx, said: string): Promise<{ one: FitBrief; all: FitBrief[] } | null> {
  const k = clockOf(c), { activities: all } = await c.read('fitness.activities', { query: { from: addDays(k.today, -400), to: addDays(k.today, 1), limit: 60 } }); if (!all.length) return null; const t = said.replace(/^(?:(?:the|my|that)\s+)?(?:last|latest|previous)(?:\s+(?:one|ride|run|swim|session|activity))?$/i, '').trim(), sport = /\brun\b/i.test(said) ? 'run' : /\bswim\b/i.test(said) ? 'swim' : /\bride\b/i.test(said) ? 'ride' : null, some = sport ? all.filter((a) => a.sport === sport) : all;
  const day = t ? dayIn(t, k, true) : undefined, on = day ? some.find((a) => a.day === day) ?? all.find((a) => a.day === day) : undefined, called = t && !on ? best(t, all, (a) => a.title)[0] : undefined; const one = on ?? called ?? some[0] ?? all[0]!; return { one, all };
}

/* ---- beside others ---- */
export interface Beside { /** per cent more beats for the same work than they usually need; less than nought is good */ more: number; /** beats a minute */ beats: number; n: number; watts: number }
/** Their heart for the work, beside others like it: at least two with both. */
export function besideOf(a: Pick<FitActivity, 'power' | 'heart' | 'same' | 'day'>): Beside | null {
  if (!a.power || !a.heart) return null; const like = a.same.filter((s) => s.power && s.heart && s.day <= a.day && Math.abs(s.power / a.power! - 1) < .15), usual = middle(like.map((s) => s.heart! / s.power!)); if (like.length < 2 || !usual) return null; const would = usual * a.power;
  return { more: Math.round((a.heart / would - 1) * 1000) / 10, beats: Math.round(a.heart - would), n: like.length, watts: a.power };
}
/** Each effort in it, as a line. */
const heldSaid = (a: FitActivity): string[] => { const e = effortsOf(a.session?.review, a.sport); if (!e || e.none) return []; const off = e.rows.filter((r) => r.off).slice(0, 4); return [`Against its plan (${named(a.session!.name)}): ${e.said}.`, ...off.map((r) => `${r.title}: ${r.was}, where ${r.asked} was asked. ${r.state}.`)]; };
/** How the hard efforts went from the first to the last: "They held", or by how much they fell. */
export function heldOf(a: FitActivity): { say: string; fell: number } | null {
  const its = a.session?.review?.metric === 'power' ? a.session.review.intervals.filter((i) => i.kind === 'work' && i.actual && i.target?.average) : []; if (its.length < 3) return null; const share = (i: typeof its[number]) => i.actual! / i.target!.average, fell = Math.round((share(its[0]!) - share(its.at(-1)!)) * 100);
  return { fell, say: fell >= 5 ? `The efforts faded: the last was ${fell}% down on the first` : `The efforts held to the end: ${Math.round(its[0]!.actual!)} W in the first and ${Math.round(its.at(-1)!.actual!)} W in the last` };
}
const figuresIn = (a: FitActivity, n: Used) => [{ value: lengthName(a.minutes), label: 'long' }, ...(a.power ? [{ value: `${a.power} W`, label: 'power' }] : a.distance ? [{ value: distance(a.distance), label: 'far' }] : []), ...(a.heart ? [{ value: String(a.heart), label: 'heart' }] : a.climb && n.ftp ? [{ value: height(a.climb), label: 'up' }] : [])].slice(0, 3);
const oneSaid = (a: FitActivity, n: Used, today: string): string => [`${named(a.title)}, ${inDay(a.day, today)}${daysFrom(a.day, today) > 1 ? ` (${daysFrom(a.day, today)} days ago)` : ''}`, sportName(a.sport).toLowerCase(), a.indoor && 'indoors', lengthName(a.minutes), a.distance && distance(a.distance), a.climb && `${height(a.climb)} up`, `load ${a.load}`, a.power && `${a.power} W${n.ftp && a.sport === 'ride' ? `, ${Math.round(a.power / n.ftp * 100)}% of their FTP` : ''}`, a.heart && `heart ${a.heart} on average`, a.sums.maxHr && `${a.sums.maxHr} at most`].filter(Boolean).join(', ');

export const read_activity: Look = {
  name: 'read_activity', about: 'Reads one ride, run or swim they’ve done: how it went, against its plan and against others like it. Use it for what happened in one of them.',
  takes: [{ name: 'which', about: 'its name or its day; left out: the last one', is: 'text', may: true }], busy: (a) => wordIn(a, 'which') ? `Looking at ${named(wordIn(a, 'which'))}` : 'Looking at your last one',
  async run(a, c) {
    const { today } = clockOf(c), fit = await c.read('fitness.get', {}); if (fit.home !== 'here') return told([HERE], { no: HERE }); const which = await whichOne(c, wordIn(a, 'which')); if (!which) return told(['Nothing they’ve done is in InFlite yet.']);
    const it = await c.read('fitness.activity', { params: { id: which.one.id } }), n = usedOf(fit.numbers), t = await tracesOf(c, it), beside = besideOf(it), held = heldOf(it), drift = it.sums.drift, id = `ride-${it.id}`, href = hrefTo(it.id);
    const finds = [...(beside ? [find(`${id}-heart`, 'heart', 'heart', Math.abs(beside.more) < 3 ? 'Your heart was as usual for that power' : `${Math.abs(beside.beats)} beats ${beside.more > 0 ? 'higher' : 'lower'} than usual at ${beside.watts} W`, `Beside ${beside.n} others like it`, href)] : []), ...(held ? [find(`${id}-held`, 'gauge', 'go', held.say, undefined, href)] : []), ...(it.records.length ? [find(`${id}-best`, 'flag', 'sun', it.records[0]!, undefined, href)] : [])];
    return told([oneSaid(it, n, today), it.effort ? `They said it felt ${feltSaid(it.effort)} (${it.effort} of 10).` : 'They haven’t said how it felt.', beside && `${finds[0]!.title}, ${finds[0]!.detail!.toLowerCase()} (${beside.more > 0 ? '+' : ''}${beside.more}% beats for the work).`, drift !== undefined && it.minutes >= 60 && `Heart against power, second half on the first: ${drift > 0 ? 'up' : 'down'} ${Math.abs(Math.round(drift))}%. Under 5% is steady.`, held && `${held.say}.`, ...heldSaid(it), t?.warm != null && `${degrees(t.warm)} on the way.`, ...it.records.slice(0, 3).map((r) => `New: ${r}.`), ...it.same.slice(0, 3).map((s) => `One like it: ${named(s.title)}, ${dayName(s.day, today)}, ${lengthName(s.minutes)}${s.power ? `, ${s.power} W` : ''}${s.heart ? `, heart ${s.heart}` : ''}`)],
      { finds, ...(t ? { picture: effortPicture(t, named(it.title)) } : {}), blocks: [figures(`${id}-figures`, figuresIn(it, n))] });
  },
};
export const feltSaid = (n: number): string => (FELT.find((f) => f.value === feltAs(n))?.label ?? 'Steady').toLowerCase();

/* ---- why it cost more ---- */
export interface Why { find: Find; line: string; /** it's a sign that they need it easier, and which: two of different kinds have to agree */ sign?: 'felt' | 'sleep' | 'heart' | 'days' | 'form' | 'faded' }
const LATE = 28;
/** How long they usually sleep, by the nights before this one. Null with too few to say. */
export const usualSleep = (nights: Night[], before: string): number | null => { const all = nights.filter((n) => n.day < before && n.day >= addDays(before, -LATE) && n.minutes).map((n) => n.minutes!); return all.length < 5 ? null : Math.round(middle(all)! / 5) * 5; };
/** Whether a day was a hard one: what was planned and done was, or they said so, or it came to far more than their days do. */
export function hardDay(day: string, all: FitBrief[], plan: Plan | null): boolean {
  const its = all.filter((a) => a.day === day); if (!its.length) return false; if (plan?.sessions.some((s) => s.day === day && s.state === 'done' && s.is.hard) || its.some((a) => (a.effort ?? 0) >= 7)) return true; const usual = middle(all.map((a) => a.load).filter((l) => l > 0)); return usual !== null && all.length >= 6 && its.reduce((n, a) => n + a.load, 0) >= Math.max(70, usual * 1.5);
}
export interface Weathered { wind?: number; gust?: number; warm?: number }
export function whyOf(o: { it: FitActivity; felt: number | null; all: FitBrief[]; plan: Plan | null; nights: Night[]; fit: Fitness; sky: Weathered; today: string }): Why[] {
  const { it, today } = o, out: Why[] = [], id = 'after', put = (is: string, glyph: string, tone: Find['tone'], title: string, detail: string | undefined, sign?: Why['sign'], href?: string) => out.push({ find: find(`${id}-${is}`, glyph, tone, title, detail, href), line: `${title}${detail ? `: ${detail}` : ''}.`, ...(sign ? { sign } : {}) });
  const night = o.nights.find((n) => n.day === it.day), usual = usualSleep(o.nights, it.day); if (night?.minutes && usual && night.minutes <= usual - 45) put('sleep', 'moon', 'heart', 'A short night before it', `${lengthName(night.minutes)}, when you usually get ${lengthName(usual)}`, 'sleep', '/fitness/today');
  let row = 0; for (let d = addDays(it.day, -1); row < 5 && hardDay(d, o.all, o.plan); d = addDays(d, -1)) row++; if (row) put('days', 'calendar', 'sun', row === 1 ? 'It was your second hard day in a row' : `${cap(['', '', 'three', 'four', 'five', 'six'][row] ?? String(row + 1))} hard days in a row`, `You went hard ${onDay(addDays(it.day, -1), today)} too`, 'days');
  const beside = besideOf(it), warm = o.sky.warm; if (beside && beside.more >= 4) put('heart', 'heart', 'heart', `Your heart was ${beside.beats} beats higher than usual`, `At ${beside.watts} W, beside ${beside.n} others like it`, warm !== undefined && warm >= 25 ? undefined : 'heart'); else if (it.minutes >= 60 && (it.sums.drift ?? 0) >= 8) put('drift', 'heart', 'heart', 'Your heart climbed as you went', `${Math.round(it.sums.drift!)}% more beats for the same work by the second half`, warm !== undefined && warm >= 25 ? undefined : 'heart');
  if (warm !== undefined && warm >= 25 && !it.indoor) put('heat', 'sun', 'sun', `It was ${degrees(warm)}`, 'Heat takes a lot out of you'); if (!it.indoor && (o.sky.wind ?? 0) >= 28) put('wind', 'cloud', 'rain', `Wind of ${speed(o.sky.wind!)}`, o.sky.gust && o.sky.gust > o.sky.wind! * 1.3 ? `With gusts of ${speed(o.sky.gust)}` : undefined);
  const held = heldOf(it); if (held && held.fell >= 8) put('faded', 'gauge', 'go', 'The efforts faded', `The last was ${held.fell}% down on the first`, 'faded'); const form = o.fit.form?.form; if (form !== undefined && form <= -25) put('form', 'fitness', 'go', 'You were carrying a lot of tiredness', `Your last week was much harder than your last six`, 'form');
  return out;
}
/** Two that agree, of different kinds, before anything's eased. How it felt is one of them. */
export const agree = (why: Why[], felt: number | null): boolean => new Set([...why.flatMap((w) => w.sign ? [w.sign] : []), ...(felt !== null && felt >= 8 ? ['felt'] : [])]).size > 1;

/* ---- making the next one easier ---- */
export interface Easing { from: Session; easy: Workout; minutes: number; /** where its work goes, when there's somewhere sensible */ to?: string }
/** A gentle one of no more than an hour, of the same sport. InFlite's own easier one is had where there is one. */
export const gentle = (sport: Workout['sport'], minutes: number): Workout => ({ id: `ask-easy-${idPart(8)}`, sport, kind: 'Recovery', name: sport === 'run' ? 'An easy run' : sport === 'swim' ? 'An easy swim' : 'An easy spin', about: 'Light, all the way.', steps: [{ kind: 'steady', secs: Math.max(20, Math.min(60, Math.round(minutes / 5) * 5)) * 60, from: sport === 'ride' ? .55 : .75 }] });
/** The next hard one within four days, and the first day after it that has the time, has nothing hard beside it, and isn't near a race. */
export function easingOf(it: Pick<FitActivity, 'id' | 'sport' | 'day'>, effort: number, plan: Plan, days: number[], today: string, busy: (day: string) => number): Easing | null {
  const ahead = plan.sessions.filter((s) => s.state === 'planned' && s.day >= today && s.day > it.day), hard = ahead.filter((s) => s.is.hard && s.workout.kind !== 'Event').sort((a, b) => a.day < b.day ? -1 : 1), from = hard.find((s) => daysFrom(it.day, s.day) <= 4); if (!from) return null;
  const phase = (d: string) => plan.weeks.filter((w) => w.from <= d).at(-1)?.phase, easy = gentle(from.sport, from.is.minutes), minutes = easy.steps.reduce((n, s) => n + ('secs' in s ? s.secs ?? 0 : 0), 0) / 60, theirs = moveOf(it, effort, plan, days, today);
  // (never on top of something else that's long: a hard hour in the evening of a long ride isn't any easier)
  const other = (d: string) => plan.sessions.filter((s) => s.id !== from.id && s.day === d && s.state !== 'skipped' && s.state !== 'missed').reduce((n, s) => n + s.is.minutes, 0), fine = (d: string) => other(d) <= 45 && (days[weekday(d) - 1] ?? 0) >= from.is.minutes * .85 && busy(d) >= from.is.minutes + other(d) && phase(d) !== 'taper' && phase(d) !== 'race' && ![-1, 0, 1].some((n) => plan.sessions.some((s) => s.id !== from.id && s.day === addDays(d, n) && s.is.hard && s.state !== 'skipped' && s.state !== 'missed')) && !ahead.some((s) => s.day === d && s.held);
  const to = theirs?.session.id === from.id && theirs.to !== from.day && fine(theirs.to) ? theirs.to : [2, 3, 1, 4, 5].map((n) => addDays(from.day, n)).find((d) => daysFrom(it.day, d) >= 2 && fine(d)); return { from, easy, minutes, ...(to ? { to } : {}) };
}
/** The longest there is free on a day between seven and nine, in minutes. */
export function freeOn(day: { from: number; to: number }[]): number { let at = 420, most = 0; for (const b of [...day].sort((a, x) => a.from - x.from)) { most = Math.max(most, Math.min(b.from, 1260) - at); at = Math.max(at, b.to); } return Math.max(most, 1260 - at); }

const FEELS: [RegExp, number][] = [[/\b(?:awful|terrible|horrible|dreadful|brutal|died|dying|destroyed|wrecked|broke me|empty|nothing left)\b/i, 9], [/\b(?:very hard|really hard|so hard|tough|rough|grim|heavy|struggled|dead legs|slog)\b/i, 8], [/\bhard\b/i, 7], [/\b(?:steady|okay|ok|fine|alright|decent)\b/i, 5], [/\b(?:easy|great|good|brilliant|lovely|strong|flew|amazing)\b/i, 3]];
/** How it felt, out of ten, from their words. */
export const feltIn = (said: string): number | null => FEELS.find(([rx]) => rx.test(said.replace(/\bnot (?:too |so |that )?(?:good|great|easy|fine)\b/gi, 'tough')))?.[1] ?? null;

export const after_ride: Look = {
  name: 'after_ride', about: 'When they say how a ride, run or swim felt: keeps that, finds why it cost more than it should have (sleep, hard days in a row, heart, heat, wind), and offers an easier next hard day when two things agree.',
  takes: [{ name: 'which', about: 'its name or its day; left out: the last one', is: 'text', may: true }, { name: 'felt', about: 'how hard it felt, 1 very easy to 10 everything they had. Awful is 9', is: 'number', may: true }],
  busy: () => 'Looking at how it went',
  async run(asked, c) {
    const help = helpFirst(c); if (help) return help; const on = carried(c, 'after_ride', asked), k = clockOf(c), { today, zone } = k, fit = await c.read('fitness.get', {}); if (fit.home !== 'here') return told([HERE], { no: HERE });
    const which = await whichOne(c, wordIn(on.args, 'which')); if (!which) return told(['Nothing they’ve done is in InFlite yet, so there’s nothing to look at.']); const it = await c.read('fitness.activity', { params: { id: which.one.id } }), felt = Math.round(numberIn(on.args, 'felt', 1, 10) ?? 0) || feltIn(c.asked) || it.effort || null;
    const [t, plan, nights, was, ahead] = await Promise.all([tracesOf(c, it), soon(c.read('plan.get', { query: { from: addDays(it.day, -6), to: addDays(today, 12) } })), soon(c.read('fitness.nights', { query: { from: addDays(it.day, -LATE), to: addDays(it.day, 1) } })), it.indoor ? null : soon(c.r.days(it.day, it.day)), soon(c.r.days(today, addDays(today, 11)))]);
    const from = Date.parse(it.starts), hours = (was?.[0]?.weather?.hours ?? []).filter((h) => Date.parse(h.at) + 36e5 > from && Date.parse(h.at) < from + it.minutes * 6e4), top = (all: (number | undefined)[]) => { const some = all.filter((x): x is number => x !== undefined); return some.length ? Math.max(...some) : undefined; };
    const sky: Weathered = it.indoor ? {} : { wind: top(hours.map((h) => h.wind)), gust: top(hours.map((h) => h.gust)), warm: t?.warm ?? top(hours.map((h) => h.temp)) }, why = whyOf({ it, felt, all: which.all.filter((a) => a.day <= it.day && daysFrom(a.day, it.day) <= 42), plan, nights: nights?.nights ?? [], fit, sky, today });
    const n = usedOf(fit.numbers), said = named(it.title), recent = daysFrom(it.day, today) <= 3, two = agree(why, felt), free = new Map((ahead ?? []).map((d) => [d.date, freeOn(taken(d.date, d.moments.filter((m) => m.type !== 'activity'), zone))]));
    const easing = recent && two && plan ? easingOf(it, felt ?? 8, plan, fit.settings.days, today, (d) => free.get(d) ?? 840) : null, own = easing && await soon(c.read('session.get', { params: { id: easing.from.id } })), easier = own?.instead.find((x) => !x.is.hard && x.is.minutes <= 60 && x.workout.sport === easing!.from.sport), easy = easing && (easier?.workout ?? easing.easy), minutes = easing && (easier?.is.minutes ?? easing.minutes);
    const steps: Step[] = [], acts: ReturnType<typeof act>[] = [], tell = felt !== null && felt !== it.effort, work = easing && named(easing.from.workout.name);
    if (tell && it.session) steps.push({ id: `${on.key}-felt`, do: 'training', target: it.session.id, say: `Say “${said}” felt ${feltSaid(felt)}`, training: { what: 'went', completion: it.session.went?.completion ?? 'completed', reason: it.session.went?.reason ?? 'none', effort: felt } });
    else if (tell) acts.push(act(on.key, `Say “${said}” felt ${feltSaid(felt)}`, async () => { const t = await telling(c), at = await t.call('fitness.activity', { params: { id: it.id } }), { journal } = await t.call('fitness.change', { params: { id: it.id }, body: { version: at.version, effort: felt } }); t.fresh(); return { undo: async () => { await t.call('journal.undo', { params: { id: journal } }); t.fresh(); } }; }, 'no'));
    if (easing) {
      const { from: s, to } = easing, time = s.starts ? timeAt(zone, s.starts) : to ? fit.settings.at[dayNumber(to)] ?? '09:00' : '09:00';
      if (to) steps.push({ id: `${on.key}-move`, do: 'move-session', target: s.id, say: `Move “${work}” to ${weekdayName(to)}`, args: { starts: instantOn(zone, to, time) } }); steps.push({ id: `${on.key}-easy`, do: 'training', say: `Make ${inDay(s.day, today)} easy: ${easy!.name}, ${lengthName(minutes!)}`, training: { what: 'session', day: s.day, ...(s.starts ? { starts: s.starts } : {}), workout: easy! } });
    }
    const finds = why.slice(0, 4).map((w) => w.find), picture = t ? effortPicture(t, said) : undefined, offer = easing ? `So make ${dayShort(easing.from.day, today)} easy? ${easing.to ? `${work} would go to ${weekdayName(easing.to)}.` : `${work} would wait for another week.`}` : null;
    const change = steps.length || acts.length ? waiting(c, on, { steps, ...(acts.length ? { acts } : {}), picture, keep: easing ? `Yes, ease ${dayShort(easing.from.day, today)}` : 'Keep how it felt', day: easing?.from.day ?? it.day, notes: easing ? ['If anything hurts, or you feel ill, say so and leave it out altogether.'] : [], blocks: [...(finds.length ? [{ id: `${on.key}-found`, b: 'finds' as const, items: finds }] : []), ...(offer ? [{ id: `${on.key}-offer`, b: 'words' as const, text: offer, large: true as const }] : [quiet(`${on.key}-felt`, `It’ll say ${said} felt ${feltSaid(felt!)}.`)])] }) : undefined;
    return told([oneSaid(it, n, today), felt ? `It felt ${feltSaid(felt)} to them, ${felt} of 10.` : 'They haven’t said how it felt. Ask.', ...why.map((w) => w.line), !why.length && 'Nothing recorded says why. Say so, and that some days are like that.', !nights?.nights.length && 'Their sleep isn’t in InFlite, so it can’t be said whether that was it.', heldOf(it) && `${heldOf(it)!.say}.`,
      easing ? `Two things agree, so ${inDay(easing.from.day, today)} can be easier: ${easy!.name}, ${lengthName(minutes!)}, in place of ${work}, ${lengthName(easing.from.is.minutes)}. ${easing.to ? `${work} would go to ${inDay(easing.to, today)}, with nothing hard beside it.` : `There’s nowhere sensible for ${work} this week, so it’s left out. Nothing’s added to make up for it.`} It waits for their yes.` : !recent ? null : !two ? 'Only one sign of it, so nothing needs easing. Don’t suggest changing the plan.' : 'There’s nothing hard in the next four days to ease.', fit.today.off && plan?.sessions.some((s) => s.day >= today && stopped(fit.today.off, s)) && 'They’ve said they’re ill or hurt, and the plan goes round that already.', change && !easing && 'How it felt can be kept with a yes.', which.one !== which.all[0] && `They’ve done ${count(which.all.indexOf(which.one), 'other')} since.`],
      { finds, picture, change, ...(change ? {} : { blocks: [figures('after-figures', figuresIn(it, n))] }) });
  },
};
/** Load and length of a workout by InFlite's own sums. */
export const sizeOf = (w: Workout, n: Used) => measured(w, n);
