// Whether today's and tomorrow's would be better the other way round: how rested they are, the weather, and what's in the diary. For InFlite to
// say by itself, so it only speaks when there's a clear reason, and never when it would put two hard days together. (`worthSwapping`)
import type { AnswerOf, Session } from '@inflite/contract';
import type { Find, Side } from '../../../native/parts-mind.ts';
import { sizeOf } from '../../../parts/fit/workout.ts';
import { addDays, cap, dayName, instantOn, lengthName, timeAt } from '../../../parts/words.ts';
import { indoors } from '../../fitness/starts.ts';
import { outThen } from '../../fitness/week.ts';
import { clockOf as clockFrom, minutesOf, taken, type DayView, type Forecast, type Step } from '../records.ts';
import { helpFirst } from './coach-care.ts';
import { NOT_BEST, wellnessNow } from './well.ts';
import { stopped } from './coach-life.ts';
import { freeOn, hardDay } from './coach-ride.ts';
import { saidToThem, signsOf } from './coach-session.ts';
import { HERE, carried, clockOf, dayIn, dayNumber, find, inDay, named, soon, told, waiting, wordIn } from './coach-reads.ts';
import type { Ctx, Look } from './types.ts';

type Fit = AnswerOf<'fitness.get'>; type Plan = AnswerOf<'plan.get'>;
export interface Two { a: string; b: string; /** what's on each: null is a rest */ on: Session | null; next: Session | null; fit: Fit; plan: Plan; done: AnswerOf<'fitness.activities'>['activities']; days: DayView[]; sky: (Forecast | null)[]; zone: string; now: number }
export interface Swap { why: Find[]; /** why not, when it isn't worth it, or can't be */ not?: string; moves: { s: Session; to: string; at: string }[] }
const outside = (s: Session) => !indoors(s) && (s.sport === 'ride' || s.sport === 'run' || s.sport === 'walk');

/** Whether they'd be better the other way round, and why. */
export function swapOf(o: Two): Swap {
  const { a, b, on, next, fit, plan, zone, now } = o, no = (not: string): Swap => ({ why: [], moves: [], not }); if (!on && !next) return no('There’s nothing planned on either day.'); const both = [on, next].filter((s): s is Session => !!s);
  if (both.some((s) => s.state !== 'planned')) return no('One of them’s been done already.'); if (both.some((s) => s.workout.kind === 'Event') || fit.race && (fit.race.day === a || fit.race.day === b)) return no('One of them’s a race, so it stays where it is.'); if (both.some((s) => s.held)) return no('One of them was put there by hand, so it’s left where it is.'); if (both.some((s) => s.version < 1)) return no('They aren’t in the diary yet.'); if (both.some((s) => stopped(fit.today.off, s))) return no('They’re ill or hurt, and the plan goes round that already.');
  // (wherever the hard one's going, both the days beside it are looked at, without the two that change places. And nothing hard comes to today when two things say to go easy)
  const hard = (d: string) => d === a || d === b ? !!(d === a ? next : on)?.is.hard : hardDay(d, o.done, plan) || plan.sessions.some((s) => s.day === d && s.state === 'planned' && s.is.hard), said = (d: string) => inDay(d, fit.today.day), single = !!on?.is.hard !== !!next?.is.hard;
  if (single && next?.is.hard) { if (hard(addDays(a, -1))) return no(a === fit.today.day ? 'The day before was hard, so today stays easy.' : `The day before’s a hard one, so ${said(a)} stays easy.`); if (hard(addDays(a, 1))) return no(`The day after ${said(a).replace(/^on /, '')} is a hard one, so it would put two together.`); const signs = a === fit.today.day ? signsOf(fit) : []; if (signs.length > 1) return no(`${cap(saidToThem(signs[0]!))}, and ${saidToThem(signs[1]!)}, so today stays easy.`); }
  if (single && on?.is.hard) { if (hard(addDays(b, 1))) return no('The day after’s a hard one, so it would put two together.'); if (hard(addDays(b, -1))) return no(`The day before ${said(b).replace(/^on /, '')} is a hard one, so it would put two together.`); }
  const view = (d: string) => o.days.find((x) => x.date === d), busy = (d: string) => { const v = view(d); return v ? taken(d, v.moments.filter((m) => m.type !== 'activity'), zone) : []; }, usual = (d: string) => fit.settings.at[dayNumber(d)] ?? '09:00', today = fit.today.day;
  /** When a session of this long would go on that day: at its usual time, or the first there is. */
  const timeOn = (d: string, minutes: number, at: string): string | null => { const early = d === today ? minutesOf(timeAt(zone, now)) + 30 : 420, all = busy(d), fits = (m: number) => m >= early && m + minutes <= 1290 && all.every((t) => t.to <= m || t.from >= m + minutes), first = minutesOf(at); if (fits(first)) return at; for (let m = Math.ceil(Math.max(early, 420) / 15) * 15; m + minutes <= 1290; m += 15) if (fits(m)) return clockFrom(m); return null; };
  const time = (s: Session, d: string) => s.starts ? timeAt(zone, s.starts) : usual(d), put = [...(on ? [{ s: on, to: b, at: timeOn(b, on.is.minutes, next ? time(next, b) : time(on, b)) }] : []), ...(next ? [{ s: next, to: a, at: timeOn(a, next.is.minutes, on ? time(on, a) : time(next, a)) }] : [])]; if (put.some((p) => p.at === null)) return no('There isn’t room in the diary for them the other way round.'); const moves = put as Swap['moves'], why: Find[] = [];
  // how rested they are: two signs have to agree
  const signs = a === today && on?.is.hard && !next?.is.hard ? signsOf(fit) : []; if (signs.length > 1) { const say = signs.map((x) => cap(x).replace(/^They\b/, 'You').replace(/^Their\b/, 'Your').replace(/\btheir\b/g, 'your').replace(/\bthey don’t\b/g, 'you don’t')); why.push(find('swap-ready', 'heart', 'heart', `${say[0]}`, say[1], '/fitness/today')); }
  // the weather, for what's done outside
  const cost = (s: Session | null, d: string, at: string | null) => { const f = o.sky[d === a ? 0 : 1]; return !s || !at || !f || !outside(s) ? { cost: 0, say: '' } : outThen(f.hours, Date.parse(instantOn(zone, d, at)), s.is.minutes) ?? { cost: 0, say: '' }; }, nowOn = cost(on, a, on && time(on, a)), nowNext = cost(next, b, next && time(next, b)), thenOn = cost(on, b, put.find((p) => p.s === on)?.at ?? null), thenNext = cost(next, a, put.find((p) => p.s === next)?.at ?? null), gain = nowOn.cost + nowNext.cost - thenOn.cost - thenNext.cost; if (gain >= 5) { const main = nowOn.cost - thenOn.cost >= nowNext.cost - thenNext.cost; why.push(find('swap-sky', 'cloud', 'rain', main ? `${dayName(b, today)}: ${thenOn.say}` : `${dayName(a, today)}: ${thenNext.say}`, main ? `${dayName(a, today)}: ${nowOn.say}` : `${dayName(b, today)}: ${nowNext.say}`, '/weather')); }
  // what's in the way
  const clash = (s: Session | null, d: string) => { if (!s) return null; const v = view(d); if (!v) return null; const at = s.starts ? minutesOf(timeAt(zone, s.starts)) : null, its = busy(d), hit = at === null ? undefined : its.find((t) => t.from < at + s.is.minutes && t.to > at); return hit ? hit : freeOn(its) < s.is.minutes ? its.sort((x, y) => (y.to - y.from) - (x.to - x.from))[0] ?? null : null; }, one = clash(on, a), two = clash(next, b), it = one ?? two; if (it) why.push(find('swap-diary', 'calendar', 'calm', `${named(it.title)}, ${clockFrom(it.from)} to ${clockFrom(it.to)}`, `It’s in the way of ${named((one ? on : next)!.workout.name)} ${inDay(one ? a : b, today)}`));
  return why.length ? { why, moves } : no('Nothing says they’d be better the other way round.');
}
const sideOf = (s: Session | null, day: string, on?: true): Side => ({ day, glyph: !s ? 'moon' : s.sport === 'ride' ? 'bike' : 'fitness', title: s ? named(s.workout.name) : 'Rest', ...(s ? { detail: lengthName(s.is.minutes) } : {}), ...(on ? { on } : {}) });

/** All that's needed to say, read through `c`. Null when their training isn't here. */
export async function readTwo(c: Ctx, a: string, b: string): Promise<Two | null> {
  const { zone, now, today } = clockOf(c), fit = await c.read('fitness.get', {}); if (fit.home !== 'here') return null; const { home } = c.r, [plan, done, days, x, y] = await Promise.all([c.read('plan.get', { query: { from: addDays(a, -2), to: addDays(b, 3) } }), soon(c.read('fitness.activities', { query: { from: addDays(today, -42), to: addDays(today, 1), limit: 100 } })), soon(c.r.days(a, b)), home ? soon(c.r.weather(home, a)) : null, home ? soon(c.r.weather(home, b)) : null]);
  const on = (d: string) => plan.sessions.find((s) => s.day === d && s.state !== 'skipped' && s.state !== 'missed') ?? null; return { a, b, on: on(a), next: on(b), fit, plan, done: done?.activities ?? [], days: days ?? [], sky: [x, y], zone, now };
}
/** For InFlite to offer by itself: the look-up's own answer, or null when there's nothing worth saying. */
export async function worthSwapping(c: Ctx): Promise<Awaited<ReturnType<Look['run']>> | null> { const f = await soon(swap_days.run({}, c)); return f?.change ? f : null; }

export const swap_days: Look = {
  name: 'swap_days', about: 'Whether today’s and tomorrow’s training would be better the other way round, and why: how rested they are, the weather, the diary. Use it when they ask to swap two days, or what to do today instead.',
  takes: [{ name: 'day', about: 'the first of the two; left out: today', is: 'text', may: true }, { name: 'with', about: 'the other; left out: the next day', is: 'text', may: true }, { name: 'asked', about: 'they asked for the swap themselves', is: 'yes', may: true }], busy: () => 'Looking at both days',
  async run(asked, c) {
    const help = helpFirst(c); if (help) return help; const on = carried(c, 'swap_days', asked), k = clockOf(c), { today, zone } = k, x = dayIn(wordIn(on.args, 'day'), k) ?? today, y = dayIn(wordIn(on.args, 'with'), k) ?? addDays(x, 1), [a, b] = x < y ? [x, y] : [y, x]; if (a < today || a === b) return told(['Those aren’t two days to come. Ask which two they mean.']);
    const two = await readTwo(c, a, b); if (!two) return told([HERE], { no: HERE }); const theirs = on.args['asked'] === true || on.args['asked'] === 'true', line = (s: Session | null, d: string) => `${dayName(d, today)}: ${s ? `${named(s.workout.name)}, ${sizeOf(s.is, s.sport)}, ${s.is.hard ? 'hard' : 'easy'}${s.starts ? `, at ${timeAt(zone, s.starts)}` : ''}` : 'rest'}.`; let w = swapOf(two);
    // (they may want it for reasons of their own: then it only has to be able to be done)
    if (theirs && w.not === 'Nothing says they’d be better the other way round.') w = { why: [], moves: movesOf(two) }; const how = !w.not && two.next?.is.hard && !two.on?.is.hard ? wellnessNow(c) : 'no'; if (how !== 'no') w = { why: [], moves: [], not: `${NOT_BEST[how]}, so nothing hard comes to ${inDay(a, today).replace(/^on /, '')}.` }; if (w.not || !w.moves.length) return told([line(two.on, a), line(two.next, b), `Don’t swap them. ${w.not ?? ''}`]);
    const steps: Step[] = w.moves.map((m, i) => ({ id: `${on.key}-${i}`, do: 'move-session', target: m.s.id, say: `Move “${named(m.s.workout.name)}” to ${inDay(m.to, today)} at ${m.at}`, args: { starts: instantOn(zone, m.to, m.at) } })), picture = { p: 'swap' as const, a: sideOf(two.next, dayName(a, today), true), b: sideOf(two.on, dayName(b, today)), says: `${dayName(a, today)} would be ${two.next ? named(two.next.workout.name) : 'a rest'}, and ${inDay(b, today)} ${two.on ? named(two.on.workout.name) : 'a rest'}.` };
    const change = waiting(c, on, { steps, picture, keep: 'Swap them', day: a, notes: [], blocks: w.why.length ? [{ id: `${on.key}-found`, b: 'finds', items: w.why }] : [] });
    return told([line(two.on, a), line(two.next, b), ...(w.why.length ? ['They’d be better the other way round:'] : []), ...w.why.map((f) => `${f.title}${f.detail ? `. ${f.detail}` : ''}.`), ...w.moves.map((m) => `${named(m.s.workout.name)} would be ${inDay(m.to, today)} at ${m.at}, ${lengthName(m.s.is.minutes)}.`), 'It waits for their yes.'], { finds: w.why, picture, change });
  },
};
/** The same two, moved, when there's no reason but their own. */
function movesOf(o: Two): Swap['moves'] { const at = (s: Session, d: string) => s.starts ? timeAt(o.zone, s.starts) : o.fit.settings.at[dayNumber(d)] ?? '09:00', out = [...(o.on ? [{ s: o.on, to: o.b, at: at(o.next ?? o.on, o.b) }] : []), ...(o.next ? [{ s: o.next, to: o.a, at: at(o.on ?? o.next, o.a) }] : [])]; return out.some((m) => Date.parse(instantOn(o.zone, m.to, m.at)) < o.now) ? [] : out; }
