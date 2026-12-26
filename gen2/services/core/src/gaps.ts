// Time that's free: what's left of someone's days once everything that's on is taken out of them.
import { Refused } from '@inflite/contract';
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

export const gapViews: Pick<Core, 'day.gaps'> = {
  async 'day.gaps'(c) {
    const { from, to, minutes, after, before } = c.query, n = daysFrom(from, to), wrong = (m: string, field: string): never => { throw new Refused('bad_request', m, { field }); };
    if (n < 0) wrong('The last day comes before the first.', 'to'); if (n >= MOST) wrong(`Ask for ${MOST} days or fewer at a time.`, 'to'); if (after >= before) wrong('The end of the day has to come after its start.', 'before');
    // (what they like is their own: how early, how much room, and what's kept clear)
    const db = c.env.DB, a = c.actor, zone = zoneOr(a.zone), now = +c.now, likes = await likesOf(db, a.account), room = likes.room * MIN, w = [...eachDay(from, addDays(to, 1))].map((d) => ({ from: Math.max(now, instantOn(zone, d, likes.before && likes.before > after ? likes.before : after)), to: instantOn(zone, d, before) })), first = startOf(zone, from), last = startOf(zone, addDays(to, 1));
    // (a session is its own permission, as it is in the day. If any of it can't be read, nothing's said to be free)
    const spaces = await visible(db, a), types = mayRead(a, 'activity') ? "('event', 'activity')" : "('event')", told = unsaid(a, 'items.id'), [once, often, trips] = await Promise.all([among(db, spaces, `type IN ${types} AND repeats = 0 AND starts >= ?1 AND starts < ?2${told}`, first - OLDEST, last), among(db, spaces, `type IN ${types} AND repeats = 1${told}`), among(db, spaces, "type = 'trip'")]);
    // (nor is anything that lasts a day or more, or when a parcel may come, somewhere to be)
    const on = whatsOn({ rows: [...once, ...often], zone }, null, first, last).filter((o) => o.to - o.from < DAY && !o.r.ref?.startsWith('parcel:')).map((o): [number, number] => [o.from, o.to]);
    return { gaps: gaps([...[...on, ...trips.flatMap(booked)].map(([at, until]) => ({ at: at - room, until: until + room })), ...stretches(likes, zone, from, to).map(([at, until]) => ({ at, until }))], w, minutes * MIN).map((g) => ({ start: iso(g.start), end: iso(g.end) })) };
  },
};
