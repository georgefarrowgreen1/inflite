// What's found, as facts: each a figure, a day, a name or somebody's words, that knows which look-up it came from, what it was worked out from, or that it was only allowed for. A page's lines hold these and nothing else, so that nothing on it can be anything but what was found. Pure.
import type { Placed } from '../records.ts';
import { clockOf, firstName, minutesOf } from '../records.ts';
import type { Clock } from '../when.ts';
import { dateName, dayAt, dayShort, timeAt, weekdayName } from '../../../parts/words.ts';
import { hrefOf } from '../../../parts/kinds.ts';
import { cutTo } from '../mind/brain.ts';
import { called } from '../mind/change.ts';

export type Kind = 'time' | 'span' | 'day' | 'length' | 'count' | 'person' | 'item' | 'session' | 'sky' | 'quote' | 'state' | 'none';
/** Times are minutes from midnight of their day, where they live. */
export type Value = { at: number; day: string } | { from: number; to: number; day: string } | { day: string; to?: string } | { minutes: number } | { n: number; of: string } | { text: string } | { name: string };
export type Op = 'less' | 'floor' | 'gap' | 'days' | 'age' | 'count' | 'ends' | 'free';
/** `look`: a look-up by its usual name, and the thing it found. `sum`: InFlite's own, from others here. `set`: they've told it. `idea`: it's only allowed for, and that's always said. */
export type From = { look: string; thing?: string; version?: number; href?: string; quote?: string; by?: string } | { sum: Op; of: string[] } | { set: 'words' } | { idea: true };
export interface Fact {
  id: string; kind: Kind; value: Value; /** what it is or is of, in a word or two: "Out", "Dentist", "Ada’s email" */ of?: string; /** the figure alone, as in a line: "7:20" */ put: string; /** whole, with what it's of: "Dentist at 10:00 on Thursday". `put` is in it */ says: string; from: From;
  /** in ms, when it stops being so: "in 20 minutes" */ until?: number; /** `body`: how their body is, which is never for anybody else. `theirs`: somebody else's words */ keep?: 'body' | 'theirs'; /** the more use it is, the higher */ use: number;
}
export type Found = Omit<Fact, 'id'>;
/** Thirty-nine others beside one that matters are more than anybody's shown, and as many as a small model has room for is fewer. */
export const ROOM = { large: 40, small: 14 } as const;

const low = (s: string): string => s.toLowerCase();
/** Everything that was found for one question. `sealed`: the ids of what's sealed, none of which is ever a fact. */
export class Facts {
  readonly zone: string; readonly #sealed: ReadonlySet<string>; readonly #all: Fact[] = []; readonly #by = new Map<string, Fact>();
  constructor(o: { zone: string; sealed?: ReadonlySet<string> }) { this.zone = o.zone; this.#sealed = o.sealed ?? new Set(); }
  /** Throws where it isn't a fact: whoever asked makes no page of it, and the question goes the way it did before there were any (./page.ts). */
  add(f: Found): Fact {
    const no = (why: string): never => { throw new Error(`That’s no fact: ${why}`); }, from = f.from as From | undefined; if (!from || 'look' in from && !from.look) return no('it doesn’t say where it’s from'); if (!f.put.trim() || !f.says.trim() || low(f.says.trim()) === low(f.put.trim())) return no('it doesn’t say what it is'); if (!low(f.says).includes(low(f.put))) return no(`“${f.put}” isn’t in what it says`);
    if ('sum' in from) { if (!from.of.length) return no('there’s nothing it was worked out from'); if (!from.of.every((id) => this.#by.has(id))) return no('something it was worked out from isn’t here'); } if ('thing' in from && from.thing && this.#sealed.has(from.thing)) return no('it’s sealed');
    const its: Fact = { ...f, id: `f${this.#all.length + 1}` }; this.#all.push(its); this.#by.set(its.id, its); return its;
  }
  get(id: string): Fact | undefined { return this.#by.get(id); }
  all(): Fact[] { return [...this.#all]; }
  /** Those most use first, as many as there's room for, and none without all that it was worked out from. */
  most(size: 'large' | 'small'): Fact[] { const room = ROOM[size], out = new Set<Fact>(); for (const f of this.#all.toSorted((a, b) => b.use - a.use)) { const need = [f, ...above(f, this.#by)].filter((x) => !out.has(x)); if (out.size + need.length <= room) for (const x of need) out.add(x); } return [...out]; }
}
/** All that one was worked out from, and what that was, each once. */
function above(f: Fact, by: ReadonlyMap<string, Fact>, had = new Set<Fact>()): Fact[] { if ('sum' in f.from) for (const id of f.from.of) { const x = by.get(id); if (x && !had.has(x)) { had.add(x); above(x, by, had); } } return [...had]; }
/** What a sum came from, to the bottom, each once. One that isn't a sum is its own. */
export function roots(id: string, all: readonly Fact[]): Fact[] { const by = new Map(all.map((f) => [f.id, f])), f = by.get(id); return f ? [f, ...above(f, by)].filter((x) => !('sum' in x.from)) : []; }
/** A sum, and all it came from on the way down to that. */
export function within(id: string, all: readonly Fact[]): Fact[] { const by = new Map(all.map((f) => [f.id, f])), f = by.get(id); return f ? [f, ...above(f, by)] : []; }

/* ---- how each is put ---- */
/** "7:20", as it'd be said. */
export const clockPut = (n: number): string => clockOf(n).replace(/^0(?=\d:)/, '');
/** "30 minutes", "an hour" as a figure: "1 hour", "2 hours 15 minutes", and "2 days 8 hours" for what goes on that long. */
export function longPut(n: number): string { const m = Math.round(n), h = Math.floor(m / 60), over = m % 60, of = (x: number, one: string) => `${x} ${one}${x === 1 ? '' : 's'}`; if (m >= 1440) return `${of(Math.floor(m / 1440), 'day')}${m % 1440 ? ` ${longPut(m % 1440)}` : ''}`; return m < 60 || m < 120 && over ? of(m, 'minute') : over ? `${of(h, 'hour')} ${of(over, 'minute')}` : of(h, 'hour'); }
/** "Friday 29 January", which is never "Thursday" for two of them. */
export const dayWhole = (day: string, today: string): string => `${weekdayName(day)} ${dateName(day, today)}`;
/** After a word that isn't "on": "today", and "on Thursday". */
export const onPut = (put: string): string => /^(?:today|tomorrow|yesterday|this|next|last|tonight)\b/i.test(put) ? put : `on ${put}`;
/** As much of a name as a title has room for. */
export const nameOf = (s: string, most = 40): string => cutTo(called(s), most);

/* ---- something in the diary ---- */
/** It has times, and isn't for the whole of a day: what goes on past midnight is there on its later days as if it were all day, with the times it began and ends. */
export const clocked = (m: Pick<Placed, 'slot' | 'at' | 'until'>): boolean => !!m.at && (m.slot === 'timed' || m.slot === 'all-day' && !!m.until);
/** From when to when it is on that day, in minutes: from the very start where it began before then, and to the very end where it goes on after. An hour, where it doesn't say. */
export function spanOf(m: Placed, zone: string): [number, number] { const here = (t: string | number) => { const d = dayAt(zone, t); return d < m.day ? 0 : d > m.day ? 1440 : minutesOf(timeAt(zone, t)); }, from = here(m.at!); return [from, m.until ? here(m.until) : Math.min(1440, from + 60)]; }
/** All of that day is taken up by it, and it began on one before or is over on one after. */
export const through = (m: Placed, zone: string): boolean => m.slot === 'all-day' && clocked(m) && spanOf(m, zone).join() === '0,1440';
/** Each thing that it says of itself, and none that it doesn't. */
export interface OfMoment { name: Found; day: Found; at?: Found; ends?: Found; long?: Found; leave?: Found; where?: Found; who: Found[] }
/** What's in the diary that's sealed is its time and nothing else, as it is everywhere else. Its name's only ever "something sealed", as it's said part of the way through a line. */
export function ofMoment(m: Placed, c: Clock, look: string): OfMoment {
  const shut = !!m.sealed, title = shut ? 'Something sealed' : nameOf(m.title), from: From = shut ? { look } : { look, ...(m.item ? { thing: m.item } : {}), href: hrefOf(m) }, put = dayShort(m.day, c.today), on = onPut(put), timed = clocked(m), clock = (t: string): number => minutesOf(timeAt(c.zone, t)), one = (f: Omit<Found, 'from' | 'use' | 'of'> & { use?: number; of?: string }): Found => ({ from, use: 1, of: title, ...f });
  const long = timed && m.until ? Math.round((Date.parse(m.until) - Date.parse(m.at!)) / 6e4) : 0, name = one({ kind: shut ? 'state' : m.type === 'activity' ? 'session' : 'item', value: { name: title }, put: shut ? low(title) : title, says: `${title}, in your diary ${on}`, use: 3 }), day = one({ kind: 'day', value: { day: m.day }, put, says: `${title} is ${on}`, use: 2 });
  const whole = shut || !m.where?.trim() ? '' : called(m.where), place = cutTo(whole.split(',')[0]!.trim(), 40), its = { ...(place ? { where: one({ kind: 'state', value: { text: whole }, put: place, says: `${title} is at ${whole.startsWith(place) ? whole : place}` }) } : {}), who: shut ? [] : (m.with ?? []).slice(0, 4).map((p) => one({ kind: 'person', value: { name: called(p.name) }, put: firstName(nameOf(p.name)), says: `${title} is with ${called(p.name)}` })) };
  if (!timed) return { name, day, ...its }; const at = clock(m.at!), began = dayAt(c.zone, m.at!) === m.day, over = long > 0 ? dayAt(c.zone, m.until!) : m.day, end = long > 0 ? `${clockPut(clock(m.until!))}${over === m.day ? '' : ` ${onPut(dayShort(over, c.today))}`}` : '';
  // (it ends when it ends, on whatever day that is, and a time it began at on a day before isn't one of this day's)
  return { name, day, ...its, ...(began ? { at: one({ kind: 'time', value: { at, day: m.day }, put: clockPut(at), says: `${title} at ${clockPut(at)} ${on}`, use: 2 }) } : {}), ...(end ? { ends: one({ kind: 'time', value: { at: clock(m.until!), day: over }, put: end, says: `${title} is until ${end}${over === m.day ? ` ${on}` : ''}` }), long: one({ kind: 'length', value: { minutes: long }, put: longPut(long), says: `${title} is ${longPut(long)}` }) } : {}),
    ...(!shut && m.leave && dayAt(c.zone, m.leave) === m.day ? { leave: one({ kind: 'time', value: { at: clock(m.leave), day: m.day }, put: clockPut(clock(m.leave)), says: `Leave at ${clockPut(clock(m.leave))} for ${title}` }) } : {}) };
}
