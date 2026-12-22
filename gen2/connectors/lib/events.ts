// What every calendar has in common, whichever way it's sent: events, repeats, and single times of a repeat that were
// moved or cancelled. Becomes items here, and a person's change becomes the few fields that differ.
import type { Change, Found, Item, ItemOf } from '@inflite/contract';
import { Refused } from '@inflite/contract';
import { enough, expand, fits, tooMuch, type Repeat, type Work } from './repeat.ts';
import { DAY, addDays, dayIn, dayOf, instantAt, iso, wallAt, wallOf } from './time.ts';
import { notesOf, titled, clip } from './text.ts';

export interface Ev {
  /** its id at the source, unique in this connector; one time of a repeat has its own */
  id: string; title?: string; notes?: string; location?: string;
  starts?: number; ends?: number; allDay?: string; allDayUntil?: string; zone?: string;
  rule?: string; /** extra days it happens, as instants or days */ also?: string[]; /** starts that don't happen */ not?: string[];
  /** a moved or cancelled time of this repeat, and when it would have been */
  of?: string; was?: string; cancelled?: boolean;
  alerts?: number[]; readonly?: boolean; updated?: string; from?: string;
}
/** `work`: shared by everything read in one go. */
export interface Window { from: number; to: number; work?: Work }
/** What's asked for: a year back, and a little over a year on. `from` stays where it was when a calendar was first read, so nothing falls out of the past. */
export const windowAt = (now: Date, from?: number): Window => ({ from: from ?? Math.floor(+now / DAY) * DAY - 366 * DAY, to: Math.floor(+now / DAY) * DAY + 400 * DAY, work: enough() });
const midnight = (day: string) => `${day}T00:00:00.000Z`;
const inside = (e: Ev, w: Window) => e.allDay ? wallOf(e.allDayUntil ?? e.allDay) + DAY > w.from && wallOf(e.allDay) < w.to : e.starts !== undefined && (e.ends ?? e.starts) >= w.from && e.starts < w.to;
const longest = (e: Ev) => e.allDay ? wallOf(e.allDayUntil ?? e.allDay) - wallOf(e.allDay) : e.ends !== undefined ? e.ends - e.starts! : 0;

const times = (e: Ev) => { const ends = e.ends !== undefined && e.ends > e.starts! ? e.ends : undefined; return e.allDay ? { allDay: e.allDay, ...(e.allDayUntil && e.allDayUntil > e.allDay ? { allDayUntil: e.allDayUntil } : {}) } : { starts: iso(e.starts!), ...(ends ? { ends: iso(ends) } : {}) }; };
export function found(e: Ev, more: { repeat?: Repeat; except?: string[]; links?: string[] } = {}): Extract<Found, { type: 'event' }> {
  return {
    type: 'event', ref: e.id, title: titled(e.title, 'Untitled event'),
    ...times(e),
    data: { ...(e.zone ? { zone: e.zone } : {}), location: clip(e.location, 300), notes: notesOf(e.notes), except: (more.except ?? []).slice(-500), ...(more.repeat ? { repeat: more.repeat } : {}), ...(e.alerts ? { alerts: [...new Set(e.alerts)].filter((n) => Number.isInteger(n) && n >= 0 && n <= 40320).slice(0, 5) } : {}) },
    ...(more.repeat ? {} : { clear: ['repeat'] }), ...(e.from ? { from: clip(e.from, 80) } : {}), ...(e.readonly ? { readonly: true } : {}), ...(e.updated ? { updated: e.updated } : {}), ...(more.links ? { links: more.links } : {}),
  };
}
export interface Series { items: Extract<Found, { type: 'event' }>[]; /** which items each repeat became, so that later ones that aren't there any more can be taken away */ kids: Record<string, string[]> }
/** Events and their moved times, as items. A repeat InFlite can keep is one item; any other is each time it happens. */
export function series(all: Ev[], w: Window): Series {
  const items: Series['items'] = [], kids: Series['kids'] = {}, moved = new Map<string, Ev[]>(), known = new Set(all.filter((e) => !e.of).map((e) => e.id)), work = w.work ?? enough(); let words = 0;
  for (const e of all) if (e.of && known.has(e.of)) { const had = moved.get(e.of); if (had) had.push(e); else moved.set(e.of, [e]); }
  for (const e of all) {
    if (items.length > 20000) throw tooMuch();
    if (e.cancelled || (e.starts === undefined && !e.allDay)) continue;
    if (e.of && known.has(e.of)) continue;
    // (one moved time of a repeat that wasn't sent, such as an invitation to a single one, is just an event)
    if (!e.rule && !e.also?.length) { if (inside(e, w)) items.push(found(e)); continue; }
    const mine = moved.get(e.id) ?? [], zone = e.allDay ? null : e.zone ?? 'UTC', start = e.allDay ? wallOf(e.allDay) : wallAt(zone!, e.starts!);
    const dayKey = (x: string) => /^\d{4}-\d\d-\d\d$/.test(x) ? midnight(x) : iso(Date.parse(x)), not = [...(e.not ?? []), ...mine.flatMap((m) => m.was ? [m.was] : [])].filter((x) => !Number.isNaN(Date.parse(x))).map(dayKey);
    const repeat = e.rule && !e.also?.length ? fits(e.rule, start, zone) : null, refs: string[] = [];
    if (repeat) items.push(found(e, { repeat, except: [...new Set(not)].sort() }));
    else {
      const skip = new Set(not), wide = longest(e), from = zone ? wallAt(zone, w.from) : w.from, to = zone ? wallAt(zone, w.to) : w.to;
      const walls = new Set(e.rule ? expand(e.rule, start, zone, from - wide, to, work) : [start]), base = found(e), size = base.title.length + (base.data.notes?.length ?? 0) + (base.data.location?.length ?? 0);
      for (const x of e.also ?? []) { const wall = e.allDay ? wallOf(x.slice(0, 10)) : wallAt(zone!, Date.parse(x)); if (wall >= from - wide && wall < to) walls.add(wall); }
      for (const wall of [...walls].sort((a, b) => a - b)) {
        if ((work.left -= 10) < 0) throw tooMuch();
        const at = zone ? instantAt(zone, wall) : wall, was = zone ? iso(at) : midnight(dayOf(wall)); if (skip.has(was)) continue;
        const one: Ev = { ...e, id: timeId(e.id, was, !!e.allDay), ...(e.allDay ? { allDay: dayOf(wall), allDayUntil: e.allDayUntil ? dayOf(wall + wide) : undefined } : { starts: at, ends: e.ends === undefined ? undefined : at + wide }) };
        if (inside(one, w)) { if ((words += size) > 30_000_000) throw tooMuch(); items.push({ ...base, ref: one.id, ...times(one) } as typeof base); refs.push(one.id); }
      }
    }
    for (const m of mine) if (!m.cancelled && (m.starts !== undefined || m.allDay) && inside(m, w)) { items.push(found({ ...m, title: m.title ?? e.title }, repeat ? { links: [e.id] } : {})); refs.push(m.id); }
    if (refs.length) kids[e.id] = refs;
  }
  return { items, kids };
}
/** The id of one time of a repeat: the repeat's, and when it would have been. */
export const timeId = (id: string, was: string, allDay: boolean) => `${id}#${allDay ? was.slice(0, 10).replaceAll('-', '') : was.replace(/[-:]|\.\d+/g, '')}`;
export function readTimeId(ref: string): { id: string; was: string | null; allDay: boolean } {
  const m = /^(.*)#(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)Z)?$/s.exec(ref); if (!m) return { id: ref, was: null, allDay: false };
  const day = `${m[2]}-${m[3]}-${m[4]}`; return { id: m[1]!, was: m[5] ? `${day}T${m[5]}:${m[6]}:${m[7]}.000Z` : midnight(day), allDay: !m[5] };
}
/** What went when a repeat was read again: the times it no longer has. */
export function goneFrom(before: Record<string, string[]> | undefined, now: Record<string, string[]>, ids: Iterable<string>): string[] { const out: string[] = []; for (const id of ids) { const left = new Set(now[id] ?? []); for (const r of before?.[id] ?? []) if (!left.has(r)) out.push(r); } return out; }

/* ---- the other way ---- */
export type EventItem = ItemOf<'event'>;
/** What of an event a person changed. `made`: all of it. */
export function changed(c: Change): Set<'title' | 'time' | 'location' | 'notes' | 'repeat' | 'except' | 'alerts'> {
  const a = c.item as EventItem, b = c.did === 'made' ? undefined : c.before as EventItem | undefined, same = (x: unknown, y: unknown) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null), empty = (s?: string) => s || undefined, out = new Set<'title' | 'time' | 'location' | 'notes' | 'repeat' | 'except' | 'alerts'>();
  if (!b || a.title !== b.title) out.add('title');
  if (!b || !same([a.starts, a.ends, a.allDay, a.allDayUntil, a.data.zone], [b.starts, b.ends, b.allDay, b.allDayUntil, b.data.zone])) out.add('time');
  if (!b || empty(a.data.location) !== empty(b.data.location)) out.add('location');
  if (!b || empty(a.data.notes) !== empty(b.data.notes)) out.add('notes');
  if (!b || !same(a.data.repeat, b.data.repeat)) out.add('repeat');
  if (!b || !same(a.data.except ?? [], b.data.except ?? [])) out.add('except');
  if (!b || !same(a.data.alerts, b.data.alerts)) out.add('alerts');
  return out;
}
/** An event is somewhere in time, or it isn't one yet: a vote that hasn't settled stays in InFlite. */
export const placed = (i: Item): i is EventItem => i.type === 'event' && !i.sealed && (i.starts !== undefined || i.allDay !== undefined) && !(i.data.poll && !i.data.poll.settled);
export function needEvent(i: Item): asserts i is EventItem { if (i.type !== 'event' || (i.starts === undefined && i.allDay === undefined)) throw new Refused('cannot', 'It needs a time before it can go in that calendar.'); }
/** Where its clocks are. */
export const zoneOf = (i: EventItem, zone: string) => i.data.zone ?? zone;
/** The first day after an all-day event, which is how every calendar but this one says where it ends. */
export const dayAfter = (i: { allDay?: string; allDayUntil?: string }) => addDays(i.allDayUntil ?? i.allDay!, 1);
export const firstDay = (i: EventItem, zone: string) => i.allDay ?? dayIn(zoneOf(i, zone), Date.parse(i.starts!));
/** A time left out of a repeat, once the repeat is at another time of day: the same day, at the new time. */
export const onClock = (i: EventItem, zone: string, x: string) => { const start = wallAt(zone, Date.parse(i.starts!)); return iso(instantAt(zone, wallOf(dayIn(zone, Date.parse(x))) + start - wallOf(dayOf(start)))); };
