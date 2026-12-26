// Finding times: the dry, free one nearest what was wanted, and times that work for several things at once. Pure: it's told the
// time, the day, the forecast and what someone likes, and asks nothing. The same things asked for always get the same answer.
import { iso, ms } from '@inflite/server';
import { oldSince, type Forecast, type Spot } from './weather/forecast.ts';
import { outdoors } from './weather/say.ts';
import { light, type Point } from './weather/sun.ts';
import { DAY, HOUR, MIN, addDays, dayAt, daysFrom, eachDay, instantOn, startOf, wallAt, wallOf, weekday, zoneOr } from './views/when.ts';

const STEP = 15 * MIN; export const NOTICE = 2 * HOUR;
/** The dry time nearest the one it has, on the same day, in daylight and clear of everything else; null when there isn't one. */
export function drier(f: Forecast, starts: number, ends: number, o: { zone: string; now: number; busy: [number, number][] }): number | null {
  const day = dayAt(o.zone, starts), length = ends - starts, sun = f.days.find((d) => d.date === day), open = Math.max(instantOn(o.zone, day, '07:00'), sun?.sunrise ? ms(sun.sunrise) : 0, o.now + NOTICE), shut = Math.min(instantOn(o.zone, day, '21:00'), sun?.sunset ? ms(sun.sunset) : Infinity);
  let best: number | null = null;
  for (let at = Math.ceil(open / STEP) * STEP; at + length <= shut; at += STEP) {
    if (outdoors(f.hours, at, at + length)?.rain !== false || o.busy.some(([a, b]) => at < b + STEP && at + length > a - STEP)) continue;
    if (best === null || Math.abs(at - starts) < Math.abs(best - starts)) best = at;
  }
  return best;
}
/** The first thing a ride runs into, or that's within a quarter of an hour of it (`room`): what `drier` leaves round everything too, so that a ride it moved is never moved again for this. */
export const clashOf = <T extends { from: number; to: number }>(ride: { from: number; to: number }, on: T[], room = STEP): T | null => on.filter((x) => x.from < ride.to + room && x.to > ride.from - room).reduce<T | null>((a, x) => a && a.from <= x.from ? a : x, null);
const far = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => { const rad = Math.PI / 180, x = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
/** Minutes from door to door, by distance alone: a walk if it's near, and roads that bend and slow down in towns if it isn't. */
export function travel(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number | null {
  const d = far(a, b) * 1.3; if (d < .3 || d > 500) return null;
  return Math.ceil((d < 1.6 ? d / 4.8 * 60 : 8 + 60 * (Math.min(d, 15) / 26 + Math.max(0, Math.min(d, 60) - 15) / 45 + Math.max(0, d - 60) / 75)) / 5) * 5;
}

/* ---- times for several things ---- */
type Day = string; type Instant = string; /** "09:30" */ type HHMM = string;
/** Something to find a time for, on one of the days from `from` to `to`. `around`: when they had in mind. `out`: it's outdoors, so it has to be dry and light. `at`: where it is, which has to be got to from home and back; null when it's somewhere nobody can place. `held`: it's at `around` as it is, and stays there unless something's in the way. */
export interface Wish { key: string; minutes: number; from: Day; to: Day; around?: Instant; out?: boolean; at?: { lat: number; lon: number } | null; held?: true }
/** `before`: nothing starts before this. `room`: minutes between things. `clear`: kept free, by ISO weekday; one that ends before it starts ends the next day. */
export interface Likes { before: HHMM | null; room: number; clear: { days: number[]; from: HHMM; to: HHMM }[] }
/** `times`: the one to have first, then up to two on other days, as near as they can be to the same time of day. `moved`: why the first isn't when they had in mind, unless that had gone by, was too late in the day for anything or was on a day they didn't ask for. `none`: why there isn't one: `full` is a day that's taken or kept clear, and `never` is that nothing could have been, however free they were, as the days have gone by or it's too long for one. `unchecked`: what couldn't be looked at for at least one of them; only a time whose weather was has a `sky`. */
export interface Offer { key: string; times: { start: Instant; end: Instant; leave?: Instant; sky?: string }[]; moved?: 'busy' | 'far' | 'wet' | 'dark' | 'likes'; none?: 'full' | 'wet' | 'far' | 'dark' | 'never'; unchecked?: ('weather' | 'travel' | 'dark')[]; /** with `whys`: everything that `moved` it, that first */ also?: NonNullable<Offer['moved']>[] }

const OPENS = '07:00', SHUTS = '21:00', ROOM = 15, LONGEST = 500, /** km that a forecast's good for, from where it's of */ LOCAL = 40;
/** What stops something being at a time, each its own bit, as there may be several. FAR: only the way there or back is in the way. */
const BUSY = 1, FAR = 2, WET = 4, DARK = 8, LIKES = 16, WHY = [[BUSY, 'busy'], [FAR, 'far'], [WET, 'wet'], [DARK, 'dark'], [LIKES, 'likes']] as const;
type Taken = [from: number, to: number]; type Count = (from: number, to: number) => number;
interface Slot { at: number; day: Day; bits: number }
/** `leg`: how long the way there is, or null when that can't be said. `off`: how far a time is from the one they had in mind. */
interface Job { w: Wish; place: number; length: number; leg: number | null; /** it's too far off for the forecast there is */ away: boolean; dark: Count; unlit: Count; off: (at: number) => number; around: number | null; slots: Slot[]; first?: Slot }

/** The minutes there, none for next door, or null: there's no home to set off from, or it's too far to say by road. */
const legOf = (home: Point | null, at: Point | null | undefined): number | null => at === undefined ? 0 : !at || !home || far(home, at) * 1.3 > LONGEST ? null : (travel(home, at) ?? 0) * MIN;
/** How many quarter hours of a stretch something's true of, looked up once for all of them. */
function counting(from: number, to: number, is: (at: number) => boolean): Count {
  const sums = [0]; for (let at = from; at < to; at += STEP) sums.push(sums[sums.length - 1]! + (is(at) ? 1 : 0));
  const upTo = (n: number) => sums[Math.min(sums.length - 1, Math.max(0, n))]!; return (a, b) => upTo(Math.ceil((b - from) / STEP)) - upTo(Math.floor((a - from) / STEP));
}
/** Whether a quarter hour's dark: by the forecast's own sunrise and sunset, and past the end of it by where the sun is. With neither, nobody can say, and `unlit` is how many are like that. */
function darkness(f: Forecast | null, from: number, to: number): (spot: Point | null) => { dark: Count; unlit: Count } {
  const days = new Map(f?.days.flatMap((d) => d.sunrise && d.sunset ? [[d.date, [ms(d.sunrise), ms(d.sunset)]] as const] : [])), told = new Map<number, boolean>(), had = new Map<string, { dark: Count; unlit: Count }>();
  if (f) for (let at = from; at < to; at += STEP) { const sun = days.get(dayAt(f.zone, at)); if (sun) told.set(at, at < sun[0]! || at + STEP > sun[1]!); }
  return (spot) => {
    const k = spot ? `${spot.lat},${spot.lon}` : '', was = had.get(k); if (was) return was; let next = NaN, lit = false;
    // (it's light at the end of one quarter hour if it is at the start of the next, so that's asked once)
    const up = (at: number) => at === next ? lit : light(at, spot!), dark = counting(from, to, (at) => { const said = told.get(at); if (said !== undefined || !spot) return said ?? false; const a = up(at); lit = light(next = at + STEP, spot); return !a || !lit; });
    const c = { dark, unlit: spot ? () => 0 : counting(from, to, (at) => !told.has(at)) }; had.set(k, c); return c;
  };
}
const best = (j: Job, slots: Slot[]) => slots.reduce<Slot | undefined>((a, x) => a && j.off(a.at) <= j.off(x.at) ? a : x, undefined);

/** Times that work for all of them together. What has the fewest goes first, so that something easy never takes the only time there was for something hard. */
export function times(wishes: Wish[], o: { zone: string; now: number; busy: [number, number][]; likes: Likes; home: Spot | null; forecast: Forecast | null; whys?: boolean }): Offer[] {
  const { now, home, likes } = o, zone = zoneOr(o.zone), all = wishes.filter((w) => w.from <= w.to); if (!all.length) return wishes.map((w) => ({ key: w.key, times: [], none: 'never' }));
  const days = [...eachDay(all.map((w) => w.from).sort()[0]!, addDays(all.map((w) => w.to).sort().at(-1)!, 1))], from = Math.floor(startOf(zone, days[0]!) / STEP) * STEP, to = startOf(zone, addDays(days.at(-1)!, 1)), room = (likes.room ?? ROOM) * MIN;
  const f = o.forecast && !oldSince(o.forecast, now) ? o.forecast : null, rain = new Map(f?.hours.flatMap((h) => [0, 1, 2, 3].map((q) => [ms(h.at) + q * STEP, h.rain] as const))), wet = counting(from, to, (at) => rain.get(at) === true), known = counting(from, to, (at) => rain.has(at));
  // (a day either side, for the way there and back, and one more as what's kept clear from the day before can last nearly all of the next)
  const kept = [...eachDay(addDays(days[0]!, -2), addDays(days.at(-1)!, 2))].flatMap((day) => likes.clear.filter((c) => c.days.includes(weekday(day))).map((c): Taken => [instantOn(zone, day, c.from), instantOn(zone, c.to > c.from ? day : addDays(day, 1), c.to)])), darkAt = darkness(f, from, to);

  /** What's in the way of it then. (With no way there or back, whatever's in the way is in the way of the thing itself.) */
  const stops = (j: Job, at: number, taken: Taken[]): number => {
    const end = at + j.length, leg = j.leg ?? 0; let bits = at >= now && at - leg < now ? FAR : 0;
    for (const [a, b] of taken) if (at - leg < b + room && end + leg > a - room) bits |= at < b + room && end > a - room ? BUSY : FAR;
    for (const [a, b] of kept) if (at - leg < b && end + leg > a) bits |= at < b && end > a ? LIKES : FAR;
    return j.w.out ? bits | (!j.away && wet(at, end) ? WET : 0) | (j.dark(at, end) ? DARK : 0) : bits;
  };
  // (nowhere there's a way to is a day away, so only what's on a day either side can be in the way)
  const nearby = new Map(days.map((day) => { const a = instantOn(zone, day, '00:00') - DAY - room, b = a + 3 * DAY + 2 * room; return [day, o.busy.filter((x) => x[0] < b && x[1] > a)]; }));
  // (clocks only ever change by a quarter hour or more, and so every quarter hour there is one here)
  const jobs = wishes.map((w, place): Job => {
    const around = w.around === undefined ? null : ms(w.around), length = w.minutes * MIN, j: Job = { w, place, length, leg: legOf(home, w.at), away: !!w.at && !!home && far(home, w.at) > LOCAL, ...(w.out ? darkAt(w.at ?? home) : { dark: () => 0, unlit: () => 0 }), off: (at) => around === null ? at : Math.abs(at - around), around, slots: [] };
    if (w.from <= w.to) for (const day of eachDay(w.from, addDays(w.to, 1))) { const shut = instantOn(zone, day, SHUTS); for (let at = Math.ceil(Math.max(instantOn(zone, day, likes.before ?? OPENS), now) / STEP) * STEP; at + length <= shut; at += STEP) j.slots.push({ at, day, bits: stops(j, at, nearby.get(day)!) }); }
    return j;
  });
  const span = (j: Job): Taken => [j.first!.at - (j.leg ?? 0), j.first!.at + j.length + (j.leg ?? 0)], free = new Map(jobs.map((j) => [j, j.slots.filter((s) => !s.bits).length])), said = new Map<Job, Pick<Offer, 'moved' | 'none' | 'also'>>(), had: Taken[] = [];
  const inOrder = [...jobs].sort((a, b) => free.get(a)! - free.get(b)! || (a.w.key < b.w.key ? -1 : a.w.key > b.w.key ? 1 : a.place - b.place));
  // (what has a time keeps it, before anything without one is given any)
  for (const j of inOrder) if (j.w.held) { j.first = j.slots.find((s) => s.at === j.around && !s.bits && !stops(j, s.at, had)); if (j.first) had.push(span(j)); }
  for (const j of inOrder) {
    if (j.first) continue;
    j.first = best(j, j.slots.filter((s) => !s.bits && !stops(j, s.at, had)));
    if (!j.first) {
      // (one thing in the way says more than several. A time that's free, whatever else is wrong with it, is never said to be full)
      const all = new Set(j.slots.map((s) => s.bits | stops(j, s.at, had))), but = (bits: number) => all.has(bits); said.set(j, { none: !all.size ? 'never' : but(WET) ? 'wet' : but(FAR) ? 'far' : but(DARK) ? 'dark' : but(WET | FAR) ? 'wet' : [...all].some((b) => !(b & (BUSY | LIKES))) ? 'dark' : 'full' }); continue;
    }
    // (why it isn't when they had in mind, which is asked of the quarter hour nearest that)
    const meant = j.around === null ? null : Math.round(j.around / STEP) * STEP, on = meant === null ? '' : dayAt(zone, meant); if (meant !== null && meant >= now && on >= j.w.from && on <= j.w.to) { const bits = stops(j, meant, [...o.busy, ...had]) | (likes.before && meant < instantOn(zone, on, likes.before) ? LIKES : 0), why = WHY.flatMap(([b, w]) => bits & b ? [w] : []); if (why.length) said.set(j, { moved: why[0]!, ...(o.whys ? { also: why } : {}) }); }
    had.push(span(j));
  }
  return jobs.map((j): Offer => {
    if (!j.first) return { key: j.w.key, times: [], ...said.get(j) }; const picked = [j.first], others = jobs.filter((x) => x !== j && x.first).map(span), left = j.slots.filter((s) => !s.bits && !stops(j, s.at, others));
    // (by the clock on the wall, so that six o'clock is still six o'clock once the clocks have changed. Of two days as near, the later)
    const meant = j.around ?? j.first.at, on = dayAt(zone, meant), clock = wallAt(zone, meant) - wallOf(on), off = (s: Slot) => Math.abs(wallAt(zone, s.at) - wallOf(s.day) - clock);
    const ranked = left.map((s) => ({ s, off: off(s), days: daysFrom(on, s.day) })).sort((a, b) => a.off - b.off || Math.abs(a.days) - Math.abs(b.days) || b.days - a.days || a.s.at - b.s.at);
    for (const { s } of ranked) if (picked.length < 3 && picked.every((p) => p.day !== s.day)) picked.push(s);
    const seen = (s: Slot) => !j.away && known(s.at, s.at + j.length) === Math.ceil(j.length / STEP), unchecked: Offer['unchecked'] = [...(j.w.out && !picked.every(seen) ? ['weather' as const] : []), ...(j.leg === null ? ['travel' as const] : []), ...(picked.some((s) => j.unlit(s.at, s.at + j.length)) ? ['dark' as const] : [])];
    const time = (s: Slot) => { const sky = j.w.out && f && seen(s) ? outdoors(f.hours, s.at, s.at + j.length)?.say : undefined; return { start: iso(s.at), end: iso(s.at + j.length), ...(j.leg ? { leave: iso(s.at - j.leg) } : {}), ...(sky ? { sky } : {}) }; };
    return { key: j.w.key, times: picked.map(time), ...said.get(j), ...(unchecked.length ? { unchecked } : {}) };
  });
}
