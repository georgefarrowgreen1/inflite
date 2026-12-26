// Time that's free: what's left of someone's days once everything that's on is taken out of them.
import { Refused, may, type Actor } from '@inflite/contract';
import { iso, ms, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';
import { unsaid } from './fitness/alone.ts';
import { likesOf, stretches } from './likes.ts';
import { mayRead, visible } from './spaces.ts';
import { dataOf, type Row } from './store.ts';
import { whatsOn } from './views/busy.ts';
import { among } from './views/day.ts';
import { DAY, HOUR, MIN, addDays, daysFrom, eachDay, instantOn, startOf, zoneOr } from './views/when.ts';
type Core = Handlers<'core', Env>;

/** What's left of each window, where it's long enough. */
export function gaps(busy: { at: number; until: number }[], w: { from: number; to: number }[], ms: number): { start: number; end: number }[] {
  const all = [...busy].sort((a, b) => a.at - b.at), out: { start: number; end: number }[] = [];
  for (const { from, to } of w) { let start = from; const add = (end: number) => { if (end > start && end - start >= ms) out.push({ start, end }); }; for (const b of all) if (b.until > start && b.at < to) { add(b.at); start = b.until; } add(to); }
  return out;
}

const MOST = 31, OLDEST = 400 * DAY, HALF = 30 * MIN;
/** Somewhere to sleep and a hired car are things they have, and not something they're at. */
const HAD = new Set(['stay', 'car']);
/** When they're on the way, or at something they've booked. */
const booked = (r: Row): [number, number][] => dataOf<'trip'>(r).parts.flatMap((p) => { const from = ms(p.starts), to = p.ends ? ms(p.ends) : from + HALF; return HAD.has(p.kind) || to - from >= 18 * HOUR ? [] : [[from, to] as [number, number]]; });

/** One time something's on, and what it is. */
export interface Taken { from: number; to: number; r: Row }
/** Someone, as InFlite itself knows them: everything of theirs, in every space they're in. */
export const whole = (a: Actor): Actor => ({ ...a, via: 'session', spaces: undefined, scopes: '*' });
/** What they have on between two times, as whoever's asking may see it. Nothing that lasts a day or more is there, nor when a parcel may come: neither is somewhere to be. */
export async function taken(db: D1Database, a: Actor, first: number, last: number): Promise<Taken[]> {
  const day = may(a, 'day:read') || may(a, 'items:read'), types = [...(day ? ["'event'"] : []), ...(mayRead(a, 'activity') ? ["'activity'"] : [])].join(', '); if (!types) return [];
  const spaces = await visible(db, a), told = unsaid(a, 'items.id'), [once, often, trips] = await Promise.all([among(db, spaces, `type IN (${types}) AND repeats = 0 AND starts >= ?1 AND starts < ?2${told}`, first - OLDEST, last), among(db, spaces, `type IN (${types}) AND repeats = 1${told}`), day ? among(db, spaces, "type = 'trip'") : []]);
  return [...whatsOn({ rows: [...once, ...often], zone: zoneOr(a.zone) }, null, first, last).filter((o) => o.to - o.from < DAY && !o.r.ref?.startsWith('parcel:')), ...trips.flatMap((r) => booked(r).map(([from, to]) => ({ from, to, r })))];
}

export const gapViews: Pick<Core, 'day.gaps'> = {
  async 'day.gaps'(c) {
    const { from, to, minutes, after, before } = c.query, n = daysFrom(from, to), wrong = (m: string, field: string): never => { throw new Refused('bad_request', m, { field }); };
    if (n < 0) wrong('The last day comes before the first.', 'to'); if (n >= MOST) wrong(`Ask for ${MOST} days or fewer at a time.`, 'to'); if (after >= before) wrong('The end of the day has to come after its start.', 'before');
    // (what they like is their own: how early, how much room, and what's kept clear)
    const db = c.env.DB, a = c.actor, zone = zoneOr(a.zone), now = +c.now, likes = await likesOf(db, a.account), room = likes.room * MIN, w = [...eachDay(from, addDays(to, 1))].map((d) => ({ from: Math.max(now, instantOn(zone, d, likes.before && likes.before > after ? likes.before : after)), to: instantOn(zone, d, before) })), first = startOf(zone, from), last = startOf(zone, addDays(to, 1));
    // (if any of it can't be read, nothing's said to be free. One that may know when they're busy is told of the times of all of it, and it only ever hears of the rest)
    const on = await taken(db, a.busy ? whole(a) : a, first, last);
    return { gaps: gaps([...on.map((o) => ({ at: o.from - room, until: o.to + room })), ...stretches(likes, zone, from, to).map(([at, until]) => ({ at, until }))], w, minutes * MIN).map((g) => ({ start: iso(g.start), end: iso(g.end) })) };
  },
};
