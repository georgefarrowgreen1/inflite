// What Ask may read, and finding the one thing someone means among it. The app reads through reads.ts; a test hands over
// its own. Names and titles are only ever compared with what was typed here: none of them is read as a request. Pure.
import type { Show } from './ribbon.ts';
import type { AnswerOf, Brief, Item, ItemOf, NewItem } from '@inflite/contract';
import type { Entry, Moment, Space } from '../../parts/kinds.ts';
import { detailOf, hrefOf } from '../../parts/kinds.ts';
import { HOUR, addDays, dayAt, dayShort, daysFrom, instantOn, timeAt, weekday } from '../../parts/words.ts';
import type { Back, Gone } from '../../parts/bin.ts';
import type { Bin, Wanted } from './bin.ts';
import { keywords, type Sport } from './read.ts';
import { addMonths, type Clock, type Repeat } from './when.ts';

export type DayView = AnswerOf<'day.get'>['days'][number]; export type Listed = AnswerOf<'people.list'>['people'][number]; export type Forecast = AnswerOf<'weather.get'>; export type Money = Pick<AnswerOf<'money.get'>, 'due' | 'subscriptions' | 'accounts' | 'investments' | 'kept' | 'watching' | 'isa'>; export type Income = AnswerOf<'money.income'>; export type Week = Pick<AnswerOf<'fitness.week'>, 'days'>; export type Fit = Pick<AnswerOf<'fitness.get'>, 'form' | 'today'>; export type Plan = AnswerOf<'plans.list'>['plans'][number]; /** A step as it's sent: what it makes needn't say everything an item has. Putting something back is Ask's own: this device does that, as mail is in the Bin too and InFlite's plans have no such step. */ export type Step = Omit<Plan['steps'][number], 'item' | 'do'> & { do: Plan['steps'][number]['do'] | 'restore'; item?: NewItem; /** what's put back, and once it has been, where it is */ gone?: Gone; back?: Back; /** the space that's shared in */ space?: string }; export type Letter = AnswerOf<'mail.list'>['threads'][number];
export type { Entry, Moment, Space };
export interface Spot { label: string; lat: number; lon: number; place?: string }
export interface Records {
  clock: Clock; account: string; home: Spot | null; /** there's no connection: only what this device has kept */ offline: boolean;
  /** Every item this device has. */ things(): Promise<Item[]>;
  /** Whole days, both ends included. */ days(from: string, to: string): Promise<DayView[]>;
  people(): Promise<Listed[]>; spaces(): Promise<Space[]>; search(q: string): Promise<(Brief & { snippet?: string })[]>;
  money(): Promise<Money>; /** what investments have paid and may: everything, or what's in the tax year that starts in `year` */ income(year?: number): Promise<Income>; week(from: string): Promise<Week>; /** how their training is today. Null when it isn't here */ fit(): Promise<Fit | null>; /** the next two days' hours, or all of the hours of one `day`. With no connection it can be fewer: `reaches` says */ weather(at: Spot, day?: string): Promise<Forecast>; places(q: string): Promise<Spot[]>; mail(q: { person?: string; q?: string }): Promise<Letter[]>; /** the newest from people, how many of theirs are unread, and how many updates */ unread(): Promise<{ threads: Letter[]; people: number; updates: number }>; plans(): Promise<Plan[]>;
  /** What's been removed and can be put back, mail with the rest, the latest to go first. */ bin(q: Wanted): Promise<Bin>;
}
/** A line saying what an answer used, and where to look at it. */
export interface Used { id: string; title: string; detail?: string; href: string }
/** What's said back. `choices` ask which was meant: each says the whole request again, with the name put right. */
export interface Answer { say: string; detail?: string; /** it only says that there's no answer */ lost?: true; used: Used[]; choices?: { label: string; detail?: string; as: string }[]; /** somewhere to carry on */ next?: { label: string; href: string }; /** what's drawn under what's said */ show?: Show; /** nothing here answers it, so what's nearest is worth saying */ none?: true }

/* ---- words ---- */
export const flat = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’']s\b/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const stem = (w: string) => w.length > 4 ? w.replace(/ies$/, 'y').replace(/(?<=[^s])s$/, '') : w;
const wordsOf = (s: string) => flat(s).split(' ').filter(Boolean).map(stem);
/** How well a title answers to what was typed: 0 is not at all, 1 is exactly. Every word typed has to be there. */
export function fits(q: string, title: string): number {
  const asked = keywords(q).flatMap(wordsOf), has = wordsOf(title); if (!asked.length || !has.length) return 0; if (flat(q) === flat(title)) return 1;
  let exact = 0; for (const w of asked) { if (has.includes(w)) exact++; else if (!has.some((h) => w.length > 2 && h.startsWith(w) || h.length > 3 && w.startsWith(h))) return 0; } return .3 + .4 * asked.length / Math.max(asked.length, has.length) + .2 * exact / asked.length;
}
/** The ones that fit best. A close second is still in: only the person knows which they meant. */
export function best<T>(q: string, all: T[], title: (x: T) => string): T[] { const s = all.map((x) => ({ x, n: fits(q, title(x)) })).filter((r) => r.n > 0).sort((a, b) => b.n - a.n); return s[0]?.n === 1 ? s.filter((r) => r.n === 1).map((r) => r.x) : s.map((r) => r.x); }
export const SPORTS: Record<Sport, RegExp> = { ride: /^(?:rides?|cycles?|cycling|bike rides?)$/i, run: /^(?:runs?|jogs?|running)$/i, swim: /^(?:swims?|swimming)$/i, walk: /^(?:walks?|hikes?|walking)$/i, strength: /^(?:gym|weights|strength|workouts?|gym sessions?)$/i, other: /^(?:sessions?|training|workouts?)$/i };
/** What a word for a kind of thing means: "my ride" is any ride, whatever it's called. */
export function kindAsked(q: string): ((i: { type: Item['type']; data?: unknown }) => boolean) | null {
  const t = flat(q), sport = (Object.keys(SPORTS) as Sport[]).find((s) => SPORTS[s].test(t)); if (sport) return (i) => i.type === 'activity' && (sport === 'other' || !i.data || (i.data as { sport?: string }).sport === sport);
  const type = ({ event: 'event', appointment: 'event', meeting: 'event', trip: 'trip', holiday: 'trip', todo: 'task', 'to do': 'task', task: 'task', reminder: 'task', bill: 'money', session: 'activity' } as Record<string, Item['type']>)[t.replace(/s$/, '')]; return type ? (i) => i.type === type && (t.replace(/s$/, '') !== 'bill' || owes(i)) : null;
}

/** What can be paid, moved and ticked off: not what someone owns, follows or has put by, though it's in Money too. */
export const owes = (i: { type: Item['type']; data?: unknown }) => i.type !== 'money' || !['holding', 'watch', 'isa', 'account'].includes((i.data as { kind?: string } | undefined)?.kind ?? '');

/* ---- people ---- */
/** Everyone a name could be: a whole name first, then a first name or the start of one. */
export function peopleNamed(q: string, all: Listed[]): Listed[] {
  const n = flat(q.replace(/^my\s+/i, '')); if (!n) return []; const whole = all.filter((p) => flat(p.name) === n); if (whole.length) return whole;
  const first = all.filter((p) => flat(p.name).split(' ')[0] === n); if (first.length) return first; const part = all.filter((p) => { const w = flat(p.name).split(' '); return n.split(' ').every((x) => w.includes(x)); }); if (part.length) return part;
  return n.length > 2 ? all.filter((p) => flat(p.name).split(' ').some((w) => w.startsWith(n))) : [];
}
/** What they've told Ask someone is to them: "My partner is Tom" makes "my partner" Tom. */
export function knownAs(q: string, facts: string[]): string {
  const n = flat(q.replace(/^my\s+/i, '')); for (const f of facts) { const m = /^my (.{2,30}?) is (?:called |named )?([\p{L}][\p{L}’' -]{0,40})$/iu.exec(f.trim()) ?? /^()(?:([\p{L}][\p{L}’' -]{0,40}) is my (.{2,30}))$/iu.exec(f.trim()); if (!m) continue; const who = m[2]!, what = m[1] || m[3]!; if (flat(what) === n && !/^(?:on|in|at|the|a)\b/i.test(who)) return who.trim(); } return q;
}
export const recordOf = (p: Listed, all: Item[]) => {
  // (somebody else's record, in a space that's shared, may say it's of anyone: only their own is believed about that)
  const is = (ok: (i: ItemOf<'person'>) => boolean) => all.find((i): i is ItemOf<'person'> => i.type === 'person' && ok(i)); return is((i) => i.id === p.id) ?? is((i) => !!p.account && i.space === 'me' && i.data.account === p.account);
};
export const firstName = (name: string) => name.split(' ')[0] ?? name;

/* ---- days ---- */
export const onDay = (day: string, today: string) => { const s = dayShort(day, today); return /^(?:today|tomorrow|yesterday)$/.test(s) ? s : `on ${s}`; };
/** A line of a day with the day it's on. */
export interface Placed extends Moment { day: string }
export const momentsOf = (days: DayView[]): Placed[] => days.flatMap((d) => d.moments.map((m) => ({ ...m, day: d.date })));
export const usedOf = (i: Item, c: Clock, detail?: string): Used => ({ id: i.id, title: i.sealed ? 'Something sealed' : i.title || 'Untitled', href: hrefOf(i), ...(detail ?? detailOf(i, c.zone, c.now) ? { detail: detail ?? detailOf(i, c.zone, c.now) } : {}) });
export const usedMoment = (m: Placed, c: Clock): Used => ({ id: m.id, title: m.title, detail: `${dayShort(m.day, c.today)}${m.slot === 'timed' && m.at ? ` at ${timeAt(c.zone, m.at)}` : ''}`.replace(/^./, (x) => x.toUpperCase()), href: hrefOf(m) });
/** The days something that repeats falls on, between two. */
export function falls(first: string, r: Repeat, from: string, to: string): string[] {
  const out: string[] = [], n = r.interval ?? 1; let seen = 0; if (r.every === 'week') { const on = r.on?.length ? r.on : [weekday(first)], week = addDays(first, 1 - weekday(first)); for (let d = first; d <= to && seen < (r.count ?? 1e4) && d <= (r.until ?? '9999'); d = addDays(d, 1)) if (on.includes(weekday(d)) && Math.floor(daysFrom(week, d) / 7) % n === 0) { seen++; if (d >= from) out.push(d); } return out; }
  for (let i = 0; i < 2000 && seen < (r.count ?? 1e4); i++) { const d = r.every === 'day' ? addDays(first, i * n) : addMonths(first, i * n * (r.every === 'year' ? 12 : 1)); if (d > to || d > (r.until ?? '9999')) break; seen++; if (d >= from) out.push(d); } return out;
}
/** The same days made from what this device has kept, for when there's no connection: what's booked, due and owed. */
export function daysFromThings(all: Item[], from: string, to: string, c: Clock): DayView[] {
  const by = new Map<string, Moment[]>(); for (let d = from; d <= to; d = addDays(d, 1)) by.set(d, []);
  const put = (i: Item, day: string, slot: Moment['slot'], at?: string, until?: string) => { const last = until ? Date.parse(until) : at ? Date.parse(at) : Date.parse(instantOn(c.zone, addDays(day, 1), '00:00')); by.get(day)?.push({ id: day === (i.starts ? dayAt(c.zone, i.starts) : i.allDay ?? day) ? i.id : `${i.id}@${day}`, item: i.id, type: i.type, slot, title: i.title, source: i.source, space: i.space, actions: [], past: last <= c.now, ...(at ? { at } : {}), ...(until ? { until } : {}), ...(i.type === 'event' && i.data.location ? { detail: i.data.location } : {}) }); };
  for (const i of all) {
    if (i.sealed && !i.title) continue; const r = (i.data as { repeat?: Repeat }).repeat;
    if (i.type === 'event' || i.type === 'activity' || i.type === 'trip') {
      const first = i.starts ? dayAt(i.type === 'event' ? i.data.zone ?? c.zone : c.zone, i.starts) : i.allDay; if (!first) continue; const zone = i.type === 'event' ? i.data.zone ?? c.zone : c.zone, long = i.ends && i.starts ? Date.parse(i.ends) - Date.parse(i.starts) : i.type === 'activity' && i.data.minutes ? i.data.minutes * 6e4 : 0, out = i.type === 'event' ? i.data.except ?? [] : [];
      for (const d of r ? falls(first, r, from, to) : [first]) { if (i.starts) { const at = r ? instantOn(zone, d, timeAt(zone, i.starts)) : i.starts; if (!out.some((x) => Date.parse(x) === Date.parse(at))) put(i, dayAt(c.zone, at), 'timed', at, long ? new Date(Date.parse(at) + long).toISOString() : undefined); } else if (!out.some((x) => x.startsWith(d))) for (let x = d, n = daysFrom(first, i.allDayUntil ?? first); n >= 0; n--, x = addDays(x, 1)) put(i, x, 'all-day'); }
    } else if (i.type === 'task' && !i.data.done && i.data.due) { const day = i.data.due.length > 10 ? dayAt(c.zone, i.data.due) : i.data.due; put(i, day < c.today && from <= c.today ? c.today : day, 'to-do'); }
    else if (i.type === 'money' && i.data.due && !i.data.paid) put(i, i.data.due, 'to-do');
  }
  return [...by].map(([date, moments]) => ({ date, zone: c.zone, weather: null, moments: moments.sort((a, b) => (a.at ?? '') < (b.at ?? '') ? -1 : 1) }));
}
/** When a stretch of a day is. An evening runs to midnight. */
export const PARTS = { morning: ['06:00', '12:00'], afternoon: ['12:00', '17:00'], evening: ['17:00', '24:00'] } as const;
export const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
export const clockOf = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** What's already taken on a day, in minutes from midnight there: what's timed, for as long as it says or an hour. */
export function taken(day: string, all: Moment[], zone: string): { from: number; to: number; title: string; item?: string }[] {
  const start = Date.parse(instantOn(zone, day, '00:00')), end = Date.parse(instantOn(zone, addDays(day, 1), '00:00')), at = (t: number) => t >= end ? 1440 : t <= start ? 0 : minutesOf(timeAt(zone, t));
  return all.flatMap((m) => { if (m.slot !== 'timed' || !m.at || m.type === 'message') return []; const from = Date.parse(m.at), to = m.until ? Date.parse(m.until) : from + HOUR; return to <= start || from >= end ? [] : [{ from: at(from), to: at(to), title: m.title, item: m.item }]; }).sort((a, b) => a.from - b.from);
}
/** The gaps of at least `least` minutes between two times of a day. */
export function gaps(busy: { from: number; to: number }[], from: number, to: number, least: number): [number, number][] { const out: [number, number][] = []; let at = from; for (const b of busy) { if (b.from - at >= least && b.from <= to) out.push([at, b.from]); at = Math.max(at, b.to); } if (to - at >= least) out.push([at, to]); return out.filter(([a]) => a < to); }
export const AHEAD = 61, soonest = (all: Placed[]) => all.filter((m) => !m.past).sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : (a.at ?? '') < (b.at ?? '') ? -1 : 1);
