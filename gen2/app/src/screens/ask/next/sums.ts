// The sums about a day, by code and never by a model. Each is a fact that knows what it was worked out from, so that whoever's shown one can see why, and each is put with the others as it's made. Null: it can't be, as it'd be the day before. Pure.
import { DAY as WHOLE_DAY, MIN, dayAt, daysFrom, instantOn, timeAt } from '../../../parts/words.ts';
import { clockOf, gaps, minutesOf } from '../records.ts';
import { clockPut, longPut, type Fact, type Facts, type From } from './facts.ts';

/** What one's called, and how it's said whole. */
export interface Say { of?: string; says(put: string): string; use?: number; until?: number; /** it may be over the night, up to so many minutes */ far?: number }
type At = { at: number; day: string }; const at = (f: Fact): At => f.value as At, mins = (f: Fact): number => (f.value as { minutes: number }).minutes, inMs = (zone: string, x: At): number => x.at >= 1440 ? Date.parse(instantOn(zone, x.day, '00:00')) + WHOLE_DAY : Date.parse(instantOn(zone, x.day, clockOf(x.at)));
const named = (s: Say, put: string) => ({ put, says: s.says(put), use: s.use ?? 4, ...(s.of ? { of: s.of } : {}), ...(s.until ? { until: s.until } : {}) });

/** A time less a length, down to five minutes and never up: nobody's told that they can go later than they can. (by the clock there, so that it's right on the nights it's put on and back) */
export function minus(facts: Facts, from: Fact, long: Fact, s: Say): Fact | null {
  const x = at(from), ms = inMs(facts.zone, x) - mins(long) * MIN; if (dayAt(facts.zone, ms) !== x.day) return null; const n = minutesOf(timeAt(facts.zone, ms)), to = n - n % 5; return facts.add({ kind: 'time', value: { at: to, day: x.day }, from: { sum: 'less', of: [from.id, long.id] }, ...named(s, clockPut(to)) });
}
/** So long after a time of that day. Null past midnight. */
export function plus(facts: Facts, from: Fact, long: Fact, s: Say): Fact | null { const x = at(from), to = x.at + mins(long); return to > 1440 ? null : facts.add({ kind: 'time', value: { at: to, day: x.day }, from: { sum: 'ends', of: [from.id, long.id] }, ...named(s, clockPut(to)) }); }
/** A time down to five minutes. */
export function floor(facts: Facts, from: Fact, s: Say): Fact { const x = at(from), to = x.at - x.at % 5; return facts.add({ kind: 'time', value: { at: to, day: x.day }, from: { sum: 'floor', of: [from.id] }, ...named(s, clockPut(to)) }); }
/** How long it is from one time of a day to a later one. */
export function gap(facts: Facts, from: Fact, to: Fact, s: Say): Fact | null { const a = at(from), b = at(to), n = a.day === b.day || s.far ? Math.round((inMs(facts.zone, b) - inMs(facts.zone, a)) / MIN) : 0; return n > 0 && n <= (s.far ?? 1440) ? facts.add({ kind: 'length', value: { minutes: n }, from: { sum: 'gap', of: [from.id, to.id] }, ...named(s, s.far && n >= 1440 ? hoursPut(n) : longPut(n)) }) : null; }
/** In hours, however many, as that's what's asked for: “73 hours”. */
const hoursPut = (n: number): string => `${Math.round(n / 60)} hours`;
const weeks = (n: number): string => { const w = Math.floor(n / 7), d = n % 7; return n > 13 ? ` (${w} weeks${d ? ` and ${d} day${d === 1 ? '' : 's'}` : ''})` : ''; };
/** How many days it is between two, whichever's first. Null: they're the one day. */
export function daysBetween(facts: Facts, a: Fact, b: Fact, s: Say): Fact | null { const day = (f: Fact) => (f.value as { day: string }).day, n = Math.abs(daysFrom(day(a), day(b))), put = `${n} day${n === 1 ? '' : 's'}`; return n ? facts.add({ kind: 'length', value: { minutes: n * 1440 }, from: { sum: 'days', of: [a.id, b.id] }, ...named({ ...s, says: (p) => `${s.says(p)}${weeks(n)}` }, put) }) : null; }
/** How old somebody is on a day. With no year of birth there's no telling. Born on 29 February, they're a year older on the 28th where there isn't one, as everywhere else in InFlite. */
export function ageOn(facts: Facts, born: Fact, day: string, s: Say): Fact | null { const b = (born.value as { day: string }).day; if (!/^\d{4}-/.test(b)) return null; const leap = b.endsWith('-02-29') && new Date(Date.UTC(Number(day.slice(0, 4)), 2, 0)).getUTCDate() < 29, n = Number(day.slice(0, 4)) - Number(b.slice(0, 4)) - (day.slice(5) < (leap ? '02-28' : b.slice(5)) ? 1 : 0); return n < 0 ? null : facts.add({ kind: 'count', value: { n, of: 'years' }, from: { sum: 'age', of: [born.id] }, ...named(s, String(n)) }); }
const WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** How many: "two things", and "12 things". `many`: for more than one, where that isn't only an s. */
export function counted(facts: Facts, of: readonly Fact[], noun: string, s: Say, many = `${noun}s`): Fact { const n = of.length; return facts.add({ kind: 'count', value: { n, of: noun }, from: { sum: 'count', of: of.map((f) => f.id) }, ...named(s, `${WORDS[n] ?? n} ${n === 1 ? noun : many}`) }); }

/* ---- what's free ---- */
/** `opens`, `shuts`: it's as far as the day was looked at, and not as far as something that's in it. */
export interface Gap { from: Fact; to: Fact; minutes: number; opens: boolean; shuts: boolean }
/** Every gap of a day that's long enough: each from when one thing ends until the next begins. `busy`: what's taken, as spans. `edge_`: why it's looked at from then on, where that isn't only where InFlite starts a day. */
export function freeOf(facts: Facts, day: string, busy: readonly Fact[], [lo, hi]: readonly [number, number], long: number, edge_: From = { look: 'day' }): Gap[] {
  // (what begins after the end of it takes nothing from it)
  type Span = { from: number; to: number }; const all = busy.map((f) => ({ f, ...(f.value as Span) })).filter((x) => x.from <= hi).sort((a, b) => a.from - b.from);
  return gaps(all, lo, hi, long).map(([a, b]): Gap => {
    const before = all.filter((x) => x.to === a).at(-1)?.f, next = all.find((x) => x.from === b)?.f, edge = (n: number, by: Fact | undefined, word: string) => facts.add({ kind: 'time', value: { at: n, day }, of: 'Free', put: clockPut(n), says: `Free ${word} ${clockPut(n)}`, from: by ? { sum: 'ends', of: [by.id] } : n === lo ? edge_ : { look: 'day' }, use: 3 }); return { from: edge(a, before, 'from'), to: edge(b, next, 'until'), minutes: b - a, opens: !before, shuts: !next };
  });
}

/* ---- still in time ---- */
/** The latest that something long can begin for them still to be somewhere by then. `way`: getting there. `after`: what they need when it's over. Each step goes down to five minutes, as somebody would have it, so up to fifteen are lost and always on the safe side. `spare`: what's left over if it all goes by these. */
export function latest(facts: Facts, o: { fixed: Fact; long: Fact; way?: Fact; after?: Fact }): { out: Fact; home: Fact; go?: Fact; there?: Fact; spare?: Fact } | null {
  const { fixed, long, way, after } = o, go = way && minus(facts, fixed, way, { of: 'Leave', says: (p) => `Leave at ${p}` }); if (way && !go) return null; const by = go ?? fixed, home = after ? minus(facts, by, after, { of: 'Home', says: (p) => `Home by ${p}` }) : floor(facts, by, { of: 'Home', says: (p) => `Home by ${p}` }); if (!home) return null; const out = minus(facts, home, long, { of: 'Out', says: (p) => `Out by ${p}`, use: 9 }); if (!out) return null;
  const there = go && way ? facts.add({ kind: 'time', value: { at: at(go).at + mins(way), day: at(go).day }, of: 'There', put: clockPut(at(go).at + mins(way)), says: `There at ${clockPut(at(go).at + mins(way))}`, from: { sum: 'ends', of: [go.id, way.id] }, use: 3 }) : undefined, last = there ?? facts.add({ kind: 'time', value: { at: at(home).at + (after ? mins(after) : 0), day: at(home).day }, of: 'Ready', put: clockPut(at(home).at + (after ? mins(after) : 0)), says: `Ready at ${clockPut(at(home).at + (after ? mins(after) : 0))}`, from: { sum: 'ends', of: after ? [home.id, after.id] : [home.id] }, use: 1 }), spare = gap(facts, last, fixed, { of: 'To spare', says: (p) => `${p} to spare` });
  return { out, home, ...(go ? { go } : {}), ...(there ? { there } : {}), ...(spare ? { spare } : {}) };
}
