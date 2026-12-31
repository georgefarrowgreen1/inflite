// The day: everything someone can see that happens on it, as lines ready to draw. A line says what, when, the one thing
// worth knowing about it, where it came from, and what can be done from there. Each day depends only on its own date and
// the time now, so it reads the same alone or in a run of days. Anything that can't be read is named in `missing`, and
// everything else still shows.
import { Refused, type Actor, type AnswerOf, type Item, type ItemOf } from '@inflite/contract';
import { chunks, iso, marks, type Handlers } from '@inflite/server';
import { broke, type Env } from '../env.ts';
import { gone, type Step } from '../gone.ts';
import { unsaid } from '../fitness/alone.ts';
import { onceEach } from '../fitness/week.ts';
import { textOf } from '../html.ts';
import { dataOf, findAll, toItem, type Row } from '../store.ts';
import { typesFor, visible, within } from '../spaces.ts';
import { cap, clip, count, dayName, distanceOf, firstLine, heightOf, lengthOf, listOf, money, possessive, sentence, timesOf } from './say.ts';
import { owedAfter, type Payer } from './shares.ts';
import { atNow, forecast, homeOf, oldSince, outdoors, strip, type Forecast } from './weather.ts';
import { purseFor } from '../weather/budget.ts';
import { groundAt } from '../weather/ground.ts';
import { recordFor } from '../weather/record.ts';
import { DAY, HOUR, MIN, addDays, dayAt, daysFrom, eachDay, happens, instantOn, nextBirthday, nextDay, shortOf, timeAt, touches, windowOf, zoneOr, type Once, type Repeat, type Short, type Window } from './when.ts';

type Core = Handlers<'core', Env>; type Answer = AnswerOf<'day.get'>; type View = Answer['days'][number]; type Missing = Answer['missing'][number];
export type Moment = View['moments'][number]; type Action = Moment['actions'][number]; type Hours = Forecast['hours'];
const LONGEST = 62, OLDEST = 400 * DAY;

/* ---- what's asked of the database ---- */
export interface SpaceInfo { name: string; edit: boolean }
export async function spacesOf(db: D1Database, actor: Actor): Promise<Map<string, SpaceInfo>> {
  const { results } = await db.prepare(`SELECT s.id, s.name, m.role FROM members m JOIN spaces s ON s.id = m.space WHERE m.account = ?1${within(actor, 'm.space')}`).bind(actor.account).all<{ id: string; name: string; role: string }>();
  return new Map([[actor.account, { name: '', edit: true }], ...results.map((r) => [r.id, { name: r.name, edit: r.role !== 'view' }] as const)]);
}
/** Rows from any of these spaces. `?1` and on are `values`; the spaces come after. */
export async function among(db: D1Database, spaces: string[], where: string, ...values: (string | number)[]): Promise<Row[]> {
  const all = await Promise.all([...chunks(spaces, 80)].map((some) => db.prepare(`SELECT * FROM items WHERE deleted IS NULL AND space IN (${marks(some.length, values.length + 1)}) AND ${where}`).bind(...values, ...some).all<Row>()));
  return all.flatMap((r) => r.results);
}
const PART = {
  events: 'Events', repeats: 'Things that repeat', tasks: 'To-dos', money: 'Bills', messages: 'Pigeons', trips: 'Trips', people: 'Birthdays', polls: 'Votes', plans: 'Suggestions',
} as const;
type Part = keyof typeof PART;
/** A key that sees your day sees your events, to-dos and trips; money, messages and rides are each their own permission. */
const daily = (actor: Actor) => new Set<string>([...typesFor(actor), 'event', 'task', 'trip', 'person']);
async function gather(db: D1Database, actor: Actor, spaces: string[], w: Window, now: number, missing: Missing[]): Promise<Record<Exclude<Part, 'plans'>, Row[]>> {
  const may = daily(actor), only = (type: string, get: () => Promise<Row[]>) => may.has(type) ? get() : Promise.resolve([]), timed = may.has('activity') ? "('event', 'activity')" : "('event')";
  const early = iso(Math.min(w.from, now) - 2 * DAY).slice(0, 10), late = addDays(w.toDay, 2), ask = (where: string, ...v: (string | number)[]) => among(db, spaces, where, ...v), told = unsaid(actor, 'items.id');
  const parts: Record<Exclude<Part, 'plans'>, () => Promise<Row[]>> = {
    events: async () => (await Promise.all([ask(`type IN ${timed} AND repeats = 0 AND starts >= ?1 AND starts < ?2 AND (starts >= ?3 OR ends > ?3)${told}`, w.from - OLDEST, w.to, w.from), ask(`type IN ${timed} AND repeats = 0 AND all_day >= ?1 AND all_day < ?2 AND (all_day >= ?3 OR all_day_until >= ?3)${told}`, addDays(w.fromDay, -400), w.toDay, w.fromDay)])).flat(),
    // (the plus has it look among what repeats, items_repeats, and not through every event and ride they've ever had. In order, as of two that are the same it's the first that's shown)
    repeats: () => ask(`repeats = 1 AND +type IN ${timed}${told} ORDER BY space, +type, updated, n`),
    tasks: () => ask("type = 'task' AND (json_extract(data, '$.done') IS NULL OR json_extract(data, '$.done') >= ?1) AND (json_extract(data, '$.done') IS NOT NULL OR (json_extract(data, '$.due') IS NULL AND json_extract(data, '$.list') IS NULL) OR json_extract(data, '$.due') < ?2)", early, late),
    money: () => only('money', () => ask("type = 'money' AND json_extract(data, '$.kind') IN ('bill', 'subscription') AND (json_extract(data, '$.due') < ?1 OR json_extract(data, '$.paid') >= ?2)", late, early)),
    messages: () => only('message', () => ask("type = 'message' AND json_extract(data, '$.kind') = 'pigeon' AND json_extract(data, '$.lands') >= ?1 AND json_extract(data, '$.lands') < ?2", early, late)),
    trips: () => ask("type = 'trip'"),
    people: async () => await db.prepare("SELECT mode FROM rules WHERE account = ?1 AND id = 'birthdays'").bind(actor.account).first<string>('mode') === 'quiet' ? [] : ask("type = 'person' AND json_extract(data, '$.birthday') IS NOT NULL"),
    polls: () => ask("type = 'event' AND starts IS NULL AND all_day IS NULL AND json_extract(data, '$.poll') IS NOT NULL AND json_extract(data, '$.poll.settled') IS NULL"),
  };
  const out = {} as Record<Exclude<Part, 'plans'>, Row[]>;
  await Promise.all((Object.keys(parts) as (keyof typeof parts)[]).map(async (k) => { try { out[k] = await parts[k](); } catch (e) { out[k] = []; broke(`day:${k}`, e); missing.push({ source: k, label: PART[k], message: `${PART[k]} couldn’t be read just now.` }); } }));
  return out;
}

/* ---- lines ---- */
/** What a rule would like to do, waiting for a yes. */
interface Offer { plan: string; title: string; step: { do: string; say?: string; target?: string; item?: Record<string, unknown>; patch?: { starts?: string | null }; args?: { starts?: unknown } } }
export interface Look { actor: Actor; zone: string; now: number; today: string; spaces: Map<string, SpaceInfo>; /** first names */ people: Map<string, string>; hours: Hours; offers: Offer[] }
const at = (s: string) => Date.parse(s);
/** One sentence stands without its full stop; two or more have theirs. */
const lines = (all: (string | undefined | null | false)[]) => { const s = all.filter((x): x is string => !!x && !!x.trim()); return s.length > 1 ? clip(s.map(sentence).join(' '), 200) : s[0] ? clip(/[.!?…] /.test(s[0]) ? s[0] : s[0].replace(/(?<![.…])\.$/, ''), 200) : undefined; };
/** The part of why it's here that's worth a line in the day. That someone merely added it isn't, unless there's nothing else to say; and
 *  what its chip says already, as "From your mail", isn't said again. */
function reason(r: Row, i: Item): { strong?: string; weak?: string } {
  const b = i.because; if (!b || b.by === 'you') return {};
  if (b.by === 'rule' || b.by === 'connector') return { strong: lines([b.title !== r.chip && b.title, b.text]) };
  return b.text && b.by !== 'ask' ? { strong: b.text } : { weak: b.title };
}
const SOURCES: Record<string, string> = { mail: 'From Mail', 'gen1-calendar': 'Calendar', 'gen1-reminders': 'Reminders', 'gen1-fitness': 'Fitness', 'gen1-day': 'InFlite', 'calendar-link': 'Calendar', icloud: 'iCloud' };
/** What it's from, in words. (One there can be several of has a `~` and which it is after its name) */
const sourceName = (source: string) => { const from = source.split('~')[0]!; return SOURCES[from] ?? cap(from.replace(/^gen1-/, '').replaceAll('-', ' ')); };
export function chip(r: Row, i: Item, look: Pick<Look, 'spaces'>): string | undefined {
  if (i.because?.by === 'ask') return 'Ask'; if (r.chip) return clip(r.chip, 80);
  const space = i.space === 'me' ? '' : look.spaces.get(r.space)?.name; if (space) return i.type === 'event' ? `${space} calendar` : space;
  if (r.source !== 'inflite') return sourceName(r.source);
  return i.type === 'activity' ? 'Fitness' : i.type === 'money' && i.data.from ? 'From Mail' : undefined;
}
const canChange = (r: Row, look: Look) => !r.readonly && look.spaces.get(r.space)?.edit === true;
const patch = (i: Item, kind: Action['kind'], label: string, data: Record<string, unknown>): Action => ({ kind, label, route: 'items.change', params: { id: i.id }, body: { version: i.version, data } });
function base(r: Row, i: Item, look: Look, day: string, first: boolean): Pick<Moment, 'id' | 'item' | 'type' | 'source' | 'from' | 'space' | 'sealed' | 'because' | 'actions'> {
  const from = chip(r, i, look), undo: Action[] = i.because?.undo && i.because.journal && i.because.by !== 'member' && canChange(r, look) ? [{ kind: 'undo', label: 'Undo', route: 'journal.undo', params: { id: i.because.journal } }] : [];
  return { id: first ? i.id : `${i.id}@${day}`, item: i.id, type: i.type, source: i.source, ...(from ? { from } : {}), space: i.space, ...(i.sealed ? { sealed: true } : {}), ...(i.because ? { because: i.because } : {}), actions: undo };
}
/** Where a stretch of time sits on one day of it. */
function place(once: Once, day: string, w: Window, look: Look): Pick<Moment, 'slot' | 'at' | 'until' | 'past'> & { span?: string } {
  if (once.starts === undefined) {
    const last = once.allDayUntil ?? once.allDay!, all = daysFrom(once.allDay!, last) + 1;
    return { slot: 'all-day', past: day < look.today, ...(all > 1 ? { span: `Day ${daysFrom(once.allDay!, day) + 1} of ${all}` } : {}) };
  }
  const ends = once.ends !== undefined && once.ends > once.starts ? once.ends : undefined, past = (ends ?? once.starts) <= look.now, till = ends === undefined ? {} : { until: iso(ends) };
  if (once.starts >= w.from) return { slot: 'timed', at: iso(once.starts), ...till, past };
  // (it began before today: it has no time of its own here, only when it ends)
  return { slot: 'all-day', at: iso(once.starts), ...till, past, span: ends! < w.to ? `Until ${timeAt(look.zone, ends!)}` : `Until ${dayName(dayAt(look.zone, ends! - 1), day)}` };
}
const withPeople = (ids: string[] | undefined, look: Look) => { const n = (ids ?? []).flatMap((id) => look.people.get(id) ?? []); return n.length ? `with ${listOf(n.length > 3 ? [...n.slice(0, 2), count(n.length - 2, 'other')] : n)}` : ''; };
/** What can be done about it from the day itself: who to tell, where to go, and whether its times are this person's to change. */
const doing = (r: Row, look: Look): Pick<Moment, 'yours'> => r.owner === look.actor.account && r.space === look.actor.account && !r.repeats && canChange(r, look) ? { yours: r.version } : {};
function offerFor(i: Item, look: Look): Action[] {
  const o = look.offers.find((x) => x.step.target === i.id); if (!o) return []; const to = o.step.patch?.starts ?? (typeof o.step.args?.starts === 'string' ? o.step.args.starts : null), t = to ? at(to) : NaN;
  if (Number.isNaN(t)) return [{ kind: 'approve', label: clip(o.title, 60), route: 'plans.approve', params: { id: o.plan } }];
  if (t <= look.now) return []; const day = dayAt(look.zone, t), same = i.starts && dayAt(look.zone, at(i.starts)) === day;
  return [{ kind: 'move', label: `Move to ${same ? '' : `${dayName(day, look.today)} at `}${timeAt(look.zone, t)}`, route: 'plans.approve', params: { id: o.plan } }];
}
function eventLine(r: Row, i: ItemOf<'event'>, once: Once, day: string, w: Window, look: Look): Moment {
  const why = reason(r, i), { span, ...where } = place(once, day, w, look), b = base(r, i, look, once.day === day ? once.day : day, !r.repeats && !span?.startsWith('Until') && !/^Day (?!1 )/.test(span ?? ''));
  // (a repeat's time to leave is as long before each one as it is before the first)
  const leave = i.data.leave && i.starts && once.starts !== undefined && !span ? once.starts - (at(i.starts) - at(i.data.leave)) : undefined, going = leave !== undefined && leave < once.starts! && !where.past && !why.strong?.includes(timeAt(look.zone, leave)) ? `Leave at ${timeAt(look.zone, leave)}` : undefined;
  const spot = i.data.location ? clip(i.data.location, 80) : '', who = withPeople(i.data.people, look), at2 = spot && who ? `${spot}, ${who}` : spot || cap(who);
  const main = [span, why.strong, going].filter(Boolean), detail = lines(main.length ? main : [at2 || firstLine(i.data.notes && textOf(i.data.notes)) || why.weak]);
  const who2 = (i.data.people ?? []).flatMap((id) => { const name = look.people.get(id); return name ? [{ id, name }] : []; }).slice(0, 8);
  return { ...b, ...where, title: i.title, ...(detail ? { detail } : {}), ...(leave !== undefined && leave < once.starts! ? { leave: iso(leave) } : {}), ...(i.data.location?.trim() ? { where: clip(i.data.location.trim(), 200) } : {}), ...(who2.length ? { with: who2 } : {}), ...doing(r, look), actions: [...b.actions, ...(canChange(r, look) && !where.past ? offerFor(i, look) : [])] };
}
const OUTSIDE = new Set(['ride', 'run', 'walk', 'other']);
function activityLine(r: Row, i: ItemOf<'activity'>, once: Once, day: string, w: Window, look: Look): Moment {
  const d = i.data, done = !d.planned || !!d.done, why = reason(r, i), ends = once.starts === undefined ? undefined : once.ends ?? (d.minutes ? once.starts + d.minutes * MIN : undefined), { span, ...where } = place({ ...once, ends }, day, w, look), b = base(r, i, look, day, !r.repeats && !span);
  if (done) { const detail = lines([[d.distance ? distanceOf(d.distance, look.actor.units) : '', d.climb ? `${heightOf(d.climb, look.actor.units)} climbing` : '', d.minutes ? lengthOf(d.minutes) : ''].filter(Boolean).join(', ')]); return { ...b, ...where, past: where.past || d.done === true, title: i.title, ...(detail ? { detail } : {}) }; }
  const long = d.minutes ? lengthOf(d.minutes) : '', told = /\d\s?(min|h|hours?)\b/i.test(i.title), hours = d.indoor || !OUTSIDE.has(d.sport) || where.past ? [] : look.hours;
  const wx = why.strong ? null : once.starts !== undefined ? outdoors(hours, once.starts, ends ?? once.starts + HOUR, look.actor.units) : dryPart(hours, day, look);
  const detail = lines([span, why.strong, wx?.say, !why.strong && !wx && (d.effort && !i.title.toLowerCase().includes(d.effort.toLowerCase()) ? d.effort : why.weak)]);
  return { ...b, ...where, title: long && !told ? `${i.title}, ${long}` : i.title, ...(detail ? { detail } : {}), session: { sport: d.sport, indoor: !!d.indoor }, ...doing(r, look), actions: [...b.actions, ...(canChange(r, look) && !where.past ? offerFor(i, look) : [])] };
}
/** For a session with no time yet: how much of the day is dry. */
function dryPart(hours: Hours, day: string, look: Look) {
  const from = Math.max(look.now, instantOn(look.zone, day, '07:00')), to = instantOn(look.zone, day, '20:00'); if (from >= to) return null;
  // (dry all through: how warm it is is of the day, and not of seven in the morning)
  const all = outdoors(hours, from, to, look.actor.units); return all && !all.rain ? all : outdoors(hours, from, from + HOUR, look.actor.units);
}
/** On the day itself. (A day that's looked at before it comes, or after, isn't today) */
const onTheDay = (word: 'Due' | 'Comes' | 'Renews', day: string, look: Look) => day === look.today ? `${word} today` : word;
/** (Money that's to come in comes, as Money itself has it. `is`: which of the two it does) */
const dueSay = (due: string, day: string, look: Look, is: 'Due' | 'Comes' = 'Due') => due === day ? onTheDay(is, day, look) : due < day ? `Was due ${/^\d/.test(dayName(due, day)) ? 'on ' : ''}${dayName(due, day)}` : `${is} ${dayName(due, day)}`;
/** The occurrence someone still has to do or pay: for a repeat, the first not yet covered by the last time it was. */
export function current(due: string, repeat: Repeat | undefined, settled: string | undefined, how: Short): string | null {
  if (!settled) return due; if (!repeat) return null; return nextDay(repeat, due, settled > due ? settled : due, how);
}
function taskLine(r: Row, i: ItemOf<'task'>, day: string, look: Look): Moment | null {
  const { due, done } = i.data, timed = due && due.length > 10 ? at(due) : null, on = timed === null ? due : dayAt(look.zone, timed), b = base(r, i, look, day, true), note = firstLine(i.data.notes), why = reason(r, i);
  if (done) { if (dayAt(look.zone, at(done)) !== day) return null; return { ...b, slot: 'timed', at: done, title: i.title, detail: 'Done', past: true, actions: canChange(r, look) ? [patch(i, 'undo', 'Not done', { done: null })] : [] }; }
  // (one that comes round again is worth seeing on its days ahead, though it's only the next that can be done)
  if (on !== undefined && i.data.repeat && day > on && day > look.today && nextDay(i.data.repeat, on, addDays(day, -1), shortOf(r)) === day) return { ...b, id: `${i.id}@${day}`, ...(timed === null ? { slot: 'to-do' } : { slot: 'timed', at: iso(instantOn(look.zone, day, timeAt(look.zone, timed))) }), title: i.title, ...(note ? { detail: note } : {}), repeats: true, past: false, actions: [] };
  // what's late, and what has no date, belongs to today
  if (on !== undefined && on >= look.today ? on !== day : day !== look.today) return null;
  const late = on !== undefined && on < day, detail = lines([why.strong, late ? dueSay(on, day, look) : note || (on && !timed ? onTheDay('Due', day, look) : why.weak)]), actions = [...b.actions, ...(canChange(r, look) ? [patch(i, 'done', 'Done', { done: iso(look.now) })] : [])];
  return { ...b, ...(on !== undefined ? { due: on } : {}), ...(timed !== null && !late ? { slot: 'timed', at: iso(timed) } : { slot: 'to-do' }), title: i.title, ...(detail ? { detail } : {}), ...(timed !== null && !late ? doing(r, look) : {}), ...(i.data.repeat && on !== undefined ? { repeats: true } : {}), past: false, actions };
}
/** What marking it paid does: a bill that comes again moves on to its next day, and one that doesn't is done with. Either way,
 *  what the others owe `by` for a shared one is put down. */
export function paidPatch(i: ItemOf<'money'>, due: string, when: number, how: Short, by: Payer): Record<string, unknown> {
  const p = i.data.repeat, base2 = i.data.due ?? due, owed = owedAfter(i.data, by); if (!p) return { paid: iso(when), ...owed };
  let gone = 1; if (p.count) for (let d: string | null = base2; d && d < due; d = nextDay(p, base2, d, how)) gone++;
  const next = p.count && p.count <= gone ? null : nextDay({ ...p, count: undefined }, base2, due, how); if (!next) return { paid: iso(when), ...owed };
  // (moved on to a short month, a bill for the 31st still means the 31st)
  return { due: next, paid: null, ...owed, ...(p.every === 'month' || p.every === 'year' || p.count ? { repeat: { ...p, ...(p.every === 'month' || p.every === 'year' ? { day: p.day ?? Number(base2.slice(8)) } : {}), ...(p.count ? { count: p.count - gone } : {}) } } : {}) };
}
/** Marking it paid, from wherever it's listed. */
/** One found in mail can't be edited, but that it's paid is ours to say (OURS in ../store.ts). A repeat is paid by moving its day on, which isn't. */
export const payable = (r: Pick<Row, 'readonly'>, i: ItemOf<'money'>) => !r.readonly || !i.data.repeat;
export const payAction = (i: ItemOf<'money'>, due: string, when: number, how: Short, by: Payer): Action => patch(i, 'pay', i.data.amount > 0 ? 'It came' : 'Mark paid', paidPatch(i, due, when, how, by));
function moneyLine(r: Row, i: ItemOf<'money'>, day: string, look: Look): Moment | null {
  const d = i.data, is = d.amount > 0 ? 'Comes' : 'Due', title = d.amount && !i.title.includes(money(d.amount, d.currency)) ? `${i.title}, ${money(d.amount, d.currency)}` : i.title, b = base(r, i, look, day, false), paidOn = d.paid ? dayAt(look.zone, at(d.paid)) : undefined;
  if (paidOn === day && d.kind === 'bill') return { ...b, slot: 'all-day', title, detail: d.amount > 0 ? 'Came' : 'Paid', past: true };
  if (!d.due) return null; const due = current(d.due, d.repeat, paidOn, shortOf(r)); if (!due) return null;
  if (d.kind === 'subscription') {
    for (let x: string | null = due; x && x <= day; x = d.repeat ? nextDay(d.repeat, d.due, x < addDays(day, -1) ? addDays(day, -1) : x, shortOf(r)) : null) if (x === day) return { ...b, slot: 'all-day', title, detail: onTheDay('Renews', day, look), past: day < look.today };
    return null;
  }
  // On its day; and today, if it's due tomorrow or up to a fortnight late. (Past that it was paid some other way, or never will be.)
  const now = day === look.today, late = due < day; if (day < look.today || !(due === day || (now && due === addDays(day, 1)) || (now && late && daysFrom(due, day) <= 14))) return repeatsOn(i, due, day, r) ? { ...b, slot: 'all-day', title, detail: onTheDay(is, day, look), past: day < look.today } : null;
  return { ...b, slot: 'to-do', [d.amount > 0 ? 'comes' : 'due']: due, title, detail: lines([reason(r, i).strong, dueSay(due, day, look, is)])!, past: false, actions: [...b.actions, ...(payable(r, i) && look.spaces.get(r.space)?.edit ? [payAction(i, due, look.now, shortOf(r), { who: look.actor.account, on: look.today })] : [])] };
}
/** Further on, a repeating bill is still worth seeing on its days. */
const repeatsOn = (i: ItemOf<'money'>, due: string, day: string, r: Row) => !!i.data.repeat && day > due && nextDay(i.data.repeat, i.data.due!, addDays(day, -1), shortOf(r)) === day;
function pigeonLine(r: Row, i: ItemOf<'message'>, day: string, look: Look): Moment | null {
  const lands = i.data.lands ? at(i.data.lands) : NaN; if (Number.isNaN(lands) || dayAt(look.zone, lands) !== day) return null;
  // (a pigeon's are miles for anyone who's never chosen, as they are in the first generation)
  const from = i.data.from?.split(' ')[0], far = !i.data.miles ? '' : look.actor.units ? distanceOf(i.data.miles * 1609.344, look.actor.units) : count(Math.round(i.data.miles), 'mile'), detail = lines([[far, i.data.preview].filter(Boolean).join(', ')]);
  return { ...base(r, i, look, day, true), slot: 'timed', at: iso(lands), title: from ? `${possessive(from)} pigeon ${lands <= look.now ? 'landed' : 'lands'}` : i.title, ...(detail ? { detail } : {}), past: lands <= look.now };
}
const GOING = { flight: 'Flight', train: 'Train', ferry: 'Ferry', coach: 'Coach', car: 'Car' } as Partial<Record<string, string>>;
function tripLines(r: Row, i: ItemOf<'trip'>, day: string, w: Window, look: Look): Moment[] {
  const parts = i.data.parts.map((p) => ({ p, starts: at(p.starts), ends: p.ends ? at(p.ends) : undefined })), days = [...parts.map((x) => x.starts), ...parts.flatMap((x) => x.ends ?? [])].map((t) => dayAt(look.zone, t)).sort();
  const from = i.allDay ?? (i.starts ? dayAt(look.zone, at(i.starts)) : days[0]), to = i.allDay ? i.allDayUntil ?? i.allDay : i.ends ? dayAt(look.zone, at(i.ends) - 1) : days[days.length - 1], b = base(r, i, look, day, false), out: Moment[] = [];
  if (from && to && from <= day && day <= to) { const all = daysFrom(from, to) + 1, detail = lines([reason(r, i).strong, all > 1 ? `Day ${daysFrom(from, day) + 1} of ${all}` : i.data.place && i.data.place !== i.title ? i.data.place : undefined]); out.push({ ...b, slot: 'all-day', title: i.title, ...(detail ? { detail } : {}), past: day < look.today }); }
  for (const { p, starts, ends } of parts) {
    if (!touches({ starts, ends: p.kind === 'stay' ? undefined : ends }, w)) continue;
    const { span, ...where } = place({ day, starts, ends }, day, w, look), way = GOING[p.kind] && p.from && p.to ? `${p.from} to ${p.to}` : p.from ?? p.to, till = p.kind === 'stay' && ends ? `Until ${dayName(dayAt(look.zone, ends), day)}` : undefined;
    const detail = lines([span, till, way && !p.title.includes(way) ? way : undefined, p.reference ? `Reference ${p.reference}` : undefined, !way && !till && !p.reference && firstLine(p.notes)]);
    out.push({ ...b, id: `${i.id}@${day}#${p.id}`, ...where, title: p.title, ...(detail ? { detail } : {}), actions: [] });
  }
  return out;
}
function birthdayLine(r: Row, i: ItemOf<'person'>, day: string, look: Look): Moment | null {
  const b = nextBirthday(i.data.birthday, day); if (!b || b.date !== day) return null; const { actions: _, because: __, ...rest } = base(r, i, look, day, false);
  return { ...rest, slot: 'all-day', title: `${possessive(i.title)} birthday`, ...(b.turns ? { detail: `Turns ${b.turns}` } : {}), past: day < look.today, actions: [] };
}
function pollLines(r: Row, i: ItemOf<'event'>, day: string, w: Window, look: Look): Moment[] {
  // (read as it's kept: an app's copy of it says how many, and not who, which here is only counted)
  const poll = dataOf<'event'>(r).poll!, all = poll.options.map((o) => ({ ...o, at: at(o.starts) })).filter((o) => o.at > look.now).sort((a, b) => a.at - b.at); if (!all.length) return [];
  const mine = look.actor.account, times = all.map((o) => ({ day: dayAt(look.zone, o.at), time: timeAt(look.zone, o.at) })), voted = poll.options.some((o) => o.yes.includes(mine)), b = base(r, i, look, day, false), title = i.title.replace(/\?*$/, '?'), out: Moment[] = [];
  if (day === look.today && !voted) out.push({ ...b, slot: 'to-do', title: `Vote: ${i.title}`, detail: cap(timesOf(times.slice(0, 4), look.today)) + (times.length > 4 ? ` and ${count(times.length - 4, 'more time')}` : ''), past: false, actions: [] });
  for (const o of all) if (o.at >= w.from && o.at < w.to) {
    const yes = o.yes.includes(mine), n = o.yes.length;
    out.push({ ...b, id: `${i.id}@${day}#${o.id}`, slot: 'timed', at: iso(o.at), ...(o.ends ? { until: o.ends } : {}), title, detail: `One of ${count(poll.options.length, 'time')} to vote on. ${n ? `${yes ? n === 1 ? 'Only you have' : `You and ${count(n - 1, 'other')} have` : `${count(n, 'person', 'people')} ${n === 1 ? 'has' : 'have'}`} said yes.` : 'No one has said yes yet.'}`, past: false,
      actions: [{ kind: 'vote', label: yes ? 'I can’t' : 'I can', route: 'items.vote', params: { id: i.id }, body: { option: o.id, yes: !yes } }, ...(canChange(r, look) && n ? [{ kind: 'approve' as const, label: 'Settle on this', route: 'items.settle', params: { id: i.id }, body: { option: o.id, version: i.version } }] : [])] });
  }
  return out;
}
/** Something a rule suggests adding, shown where it would go. */
function offerLines(day: string, look: Look): Moment[] {
  return look.offers.flatMap((o): Moment[] => {
    const n = o.step.item as { type?: Moment['type']; title?: string; starts?: string; ends?: string; allDay?: string; data?: { due?: string } } | undefined; if (o.step.do !== 'create' || !n?.type || !n.title) return [];
    const t = n.starts ? at(n.starts) : null, on = t !== null ? dayAt(look.zone, t) : n.allDay ?? n.data?.due?.slice(0, 10); if (on !== day || (t !== null && t <= look.now)) return [];
    return [{ id: o.plan, type: n.type, slot: t !== null ? 'timed' : n.type === 'task' || n.type === 'money' ? 'to-do' : 'all-day', ...(t !== null ? { at: iso(t) } : {}), ...(n.ends ? { until: iso(at(n.ends)) } : {}), title: clip(n.title, 500), detail: clip(o.title, 200), source: 'inflite', from: 'Suggested', space: 'me', past: false, actions: [{ kind: 'approve', label: 'Add to today', route: 'plans.approve', params: { id: o.plan } }, { kind: 'dismiss', label: 'Not now', route: 'plans.dismiss', params: { id: o.plan } }] }];
  });
}

/* ---- putting a day together ---- */
/** The same thing from two calendars is one line: the one that says most, or that can be changed. */
function once(all: { m: Moment; r: Row }[]): Moment[] {
  const best = new Map<string, { m: Moment; r: Row }>(), worth = (x: { m: Moment; r: Row }) => (x.m.because?.undo ? 8 : 0) + (x.m.space !== 'me' ? 4 : 0) + (x.r.readonly ? 0 : 2) + (x.m.detail ? 1 : 0);
  all.forEach((x, n) => {
    const same = x.r.type === 'event' || x.r.type === 'person' ? `${x.r.type}\n${x.m.title.trim().toLowerCase()}\n${x.m.slot}\n${x.m.at}\n${x.m.until}` : `#${n}`, had = best.get(same);
    if (!had) best.set(same, x); else if (had.r.source === x.r.source && had.r.space === x.r.space && x.r.type === 'event') best.set(`#${n}`, x); else if (worth(x) > worth(had)) best.set(same, x);
  });
  return [...best.values()].map((x) => x.m);
}
/** Whole days first, then the clock. Things to do sit before the evening. */
export function order(all: Moment[], day: string, zone: string): Moment[] {
  const evening = instantOn(zone, day, '18:00'), key = (m: Moment) => m.slot === 'all-day' ? 0 : m.slot === 'to-do' ? evening + 1 : at(m.at!);
  return all.map((m) => ({ m, k: key(m) })).sort((a, b) => a.k - b.k || Number(a.m.past) - Number(b.m.past) || (a.m.title < b.m.title ? -1 : 1)).map((x) => x.m);
}
export interface Made { days: View[]; missing: Missing[]; look: Look }
export async function makeDays(env: Env, actor: Actor, from: string, to: string, now: number, space?: string, later?: (p: Promise<unknown>) => void): Promise<Made> {
  const db = env.DB, zone = zoneOr(actor.zone), w = windowOf(zone, from, to), today = dayAt(zone, now), missing: Missing[] = [], spaces = await visible(db, actor, space);
  const [rows, info, offers, wx] = await Promise.all([gather(db, actor, spaces, w, now, missing), spacesOf(db, actor), space && space !== 'me' ? [] : offersFor(db, actor, now, missing), homeWeather(env, actor, w, now, missing, later)]);
  const bad = new Set<string>(), read = (r: Row): Item | null => { try { return toItem(r, actor); } catch { bad.add(r.source); return null; } };
  const all = [...rows.events, ...rows.repeats].flatMap((r) => { const i = read(r); return i ? [{ r, i }] : []; });
  // when each happens, worked out once for the whole run of days
  const when = all.flatMap(({ r, i }) => {
    try { const d = i.data as ItemOf<'event'>['data'], poll = i.type === 'event' && d.poll && !d.poll.settled && r.starts === null; if (poll) return []; return happens({ starts: r.starts ?? undefined, ends: r.ends ?? undefined, allDay: r.all_day ?? undefined, allDayUntil: r.all_day_until ?? undefined }, zoneOr(d.zone, zone), w, { repeat: d.repeat, except: d.except, short: shortOf(r) }).map((o) => ({ r, i, o })); } catch { bad.add(r.source); return []; }
  });
  const ids = when.flatMap(({ i }) => i.type === 'event' ? i.data.people ?? [] : []), people = new Map<string, string>();
  if (ids.length) for (const [id, r] of await findAll(db, ids).catch(() => new Map<string, Row>())) { const p = spaces.includes(r.space) && r.type === 'person' && r.deleted === null ? read(r) : null; if (p?.type === 'person' && p.data.account !== actor.account) people.set(id, p.data.kind === 'business' ? p.title : p.title.split(' ')[0]!); }
  const look: Look = { actor, zone, now, today, spaces: info, people, hours: wx?.forecast.hours ?? [], offers }, days: View[] = [], old = wx && oldSince(wx.forecast, now);
  for (const day of eachDay(from, to)) {
    const d = windowOf(zone, day, addDays(day, 1)), found: { m: Moment; r: Row }[] = [], add = (r: Row, make: (i: Item) => Moment | Moment[] | null) => { try { const i = read(r), m = i && make(i); if (m) for (const x of Array.isArray(m) ? m : [m]) found.push({ m: x, r }); } catch (e) { broke('day:line', e); bad.add(r.source); } };
    const mine = when.filter(({ o }) => touches(o, d)), ridden = onceEach(mine.flatMap(({ i }) => i.type === 'activity' && !i.data.planned ? [i] : [])), rode = new Set(ridden.map((i) => i.data.sport)), kept = new Set(ridden.map((i) => i.id));
    for (const { r, i, o } of mine) add(r, () => i.type === 'event' ? eventLine(r, i, o, day, d, look) : i.type === 'activity' ? (i.data.planned ? i.data.done && rode.has(i.data.sport) : !kept.has(i.id)) ? null : activityLine(r, i, o, day, d, look) : null);
    for (const r of rows.tasks) add(r, (i) => i.type === 'task' ? taskLine(r, i, day, look) : null);
    for (const r of rows.money) add(r, (i) => i.type === 'money' ? moneyLine(r, i, day, look) : null);
    for (const r of rows.messages) add(r, (i) => i.type === 'message' ? pigeonLine(r, i, day, look) : null);
    for (const r of rows.trips) add(r, (i) => i.type === 'trip' ? tripLines(r, i, day, d, look) : null);
    for (const r of rows.people) add(r, (i) => i.type === 'person' ? birthdayLine(r, i, day, look) : null);
    for (const r of rows.polls) add(r, (i) => i.type === 'event' && i.data.poll ? pollLines(r, i, day, d, look) : null);
    const strip1 = wx && strip(wx.forecast, d.from, d.to, now, actor.units), whole = wx?.forecast.days.find((x) => x.date === day);
    days.push({ date: day, zone, weather: wx && strip1 ? { place: wx.label, ...strip1, temp: actor.units?.temp ?? 'c', ...(old ? { old } : {}), ...wx.ground, ...(whole ? { day: { sky: whole.sky, high: whole.high, low: whole.low, ...(whole.sunrise ? { sunrise: whole.sunrise } : {}), ...(whole.sunset ? { sunset: whole.sunset } : {}) } } : {}) } : null, moments: order([...once(found), ...offerLines(day, look)], day, zone) });
  }
  for (const source of bad) missing.push({ source, label: sourceName(source), message: 'Something from here couldn’t be read, so it isn’t shown.' });
  return { days, missing, look };
}
async function offersFor(db: D1Database, actor: Actor, now: number, missing: Missing[]): Promise<Offer[]> {
  // (what InFlite suggests can name what's in any space, so an app that wasn't given them all has none of it)
  if (actor.spaces !== undefined) return [];
  try {
    const { results } = await db.prepare("SELECT id, title, steps, created FROM plans WHERE account = ?1 AND state = 'proposed' AND by = 'rule' AND created > ?2 ORDER BY created DESC LIMIT 40").bind(actor.account, now - 7 * DAY).all<{ id: string; title: string; steps: string; created: number }>();
    const may = daily(actor); return results.flatMap((p) => { const steps = JSON.parse(p.steps) as Offer['step'][], type = steps[0]?.item?.type; return steps.length === 1 && (type === undefined || may.has(type as string)) && !gone(steps[0] as unknown as Step, p.created, now, actor.zone) ? [{ plan: p.id, title: p.title, step: steps[0]! }] : []; });
  } catch (e) { broke('day:plans', e); missing.push({ source: 'plans', label: PART.plans, message: 'Suggestions couldn’t be read just now.' }); return []; }
}
/** The weather at home, when home and the days are ones a forecast covers. */
async function homeWeather(env: Env, actor: Actor, w: Window, now: number, missing: Missing[], later?: (p: Promise<unknown>) => void): Promise<{ label: string; forecast: Forecast; ground: { ground?: number } } | null> {
  if (w.to < now - DAY || w.from > now + 16 * DAY) return null; const home = await homeOf(env, actor, now); if (!home) return null;
  const purse = purseFor(actor, true); try { const [f, ground] = await Promise.all([forecast(env, home, now, purse, { later }).then((x) => atNow(x, now)), groundAt(env, home, now, purse, later)]); later?.(recordFor(env, home, now, purse)); return { label: home.label, forecast: f, ground }; } catch { missing.push({ source: 'weather', label: 'Weather', message: 'The forecast isn’t answering, so the day has no weather.' }); return null; }
}

export const dayViews: Pick<Core, 'day.get'> = {
  async 'day.get'(c) {
    const from = c.query.from, to = c.query.to ?? addDays(from, 1), n = daysFrom(from, to);
    if (n < 1) throw new Refused('bad_request', 'The last day comes before the first.', { field: 'to' }); if (n > LONGEST) throw new Refused('bad_request', `Ask for ${LONGEST} days or fewer at a time.`, { field: 'to' });
    const { days, missing } = await makeDays(c.env, c.actor, from, to, +c.now, c.query.space, c.later); return { days, now: iso(+c.now), missing };
  },
};
