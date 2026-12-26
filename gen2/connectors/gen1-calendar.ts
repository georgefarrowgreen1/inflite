// The first generation's Calendar: its own events, both ways, and the calendars it subscribes to, which only read.
import { connector, Refused, type Api, type Found } from '@inflite/contract';
import { changed, dayAfter, found, needEvent, placed, windowAt, zoneOf } from './lib/events.ts';
import { ask, fit, linksOf, longTitle, pullRecords, save, settled, short, updatedOf, type Rec } from './lib/gen1.ts';
import { differing, type Marks } from './lib/since.ts';
import { cursorOf, splitExtras, withExtras } from './lib/text.ts';
import { DAY, HOUR, addDays, dayOf, zoneNamed } from './lib/time.ts';

/** (each of `feeds` ends with the start of its calendar's id) */
interface Cursor { known?: Record<string, string>; feeds?: Marks }
interface Feed { id: string; name: string; version: number; syncedAt: number; provider: string }
interface FeedEvent { id: string; /** which event, and which time of it: 'uid:20261224T090000' */ uid?: string; calendarId: string; calendarName: string; title: string; description?: string; allDay: boolean; timezone?: string; start?: number; end?: number; startDate?: string; endDate?: string }
const LABELS = ['Where', 'Title'];
const parts = (r: Rec | null) => { const { notes, extras } = splitExtras(String(r?.description ?? ''), LABELS); return { notes, where: extras.Where?.[0] ?? '', title: longTitle(r?.title ?? '', extras.Title?.[0]) }; };
/** (the first generation says an all-day event ends the day after) */
const time = (e: { allDay?: unknown; timezone?: unknown; start?: unknown; end?: unknown; startDate?: unknown; endDate?: unknown; title?: unknown }) => e.allDay ? { allDay: String(e.startDate), allDayUntil: addDays(String(e.endDate), -1) } : { starts: Number(e.start), ends: Number(e.end), zone: zoneNamed(String(e.timezone)) ?? undefined };
function event(r: Rec): { found: Found } {
  const p = parts(r), f = found({ id: r.id, title: p.title, notes: p.notes, location: p.where, ...time(r), updated: updatedOf(r) }, { links: linksOf(r) });
  // (it has no repeats or alerts, so what InFlite knows of those stays)
  const { except: _, ...data } = f.data, { clear: _c, ...rest } = f; return { found: { ...rest, data } };
}
/** Whether it came from a file someone chose, with no link to read it from again. */
const chosen = (c: Feed) => c.provider === 'Imported calendar', calendarsOf = async (api: Api) => (await ask<{ calendars: Feed[] }>(api, '/api/account/today/organise/calendars')).body.calendars, short8 = (id: string) => id.slice(0, 8);
/** What's in them between two times, by id. A calendar with over a thousand has the asking refused, and all of them together stop at a thousand without saying so: either way, half as much is asked for. */
async function between(api: Api, from: number, to: number, take: (e: FeedEvent) => void): Promise<void> {
  const { status, body, said } = await ask<{ events: FeedEvent[] }>(api, '/api/account/today/organise/calendar-events', { method: 'POST', body: { from, to }, take: [400] });
  if ((status === 400 || body.events.length >= 1000) && to - from > 2 * DAY) { const half = from + Math.round((to - from) / 2 / DAY) * DAY; await between(api, from, half, take); await between(api, half, to, take); return; }
  if (status === 400) throw new Refused('cannot', said || undefined); body.events.forEach(take);
}
const YEAR = 360 * DAY;
async function years(api: Api, from: number, to: number, take: (e: FeedEvent) => void) { for (; from < to; from += YEAR) await between(api, from, Math.min(to, from + YEAR), take); }
const feedEvent = (e: FeedEvent) => { const { clear: _c, ...f } = found({ id: `feed:${e.id}`, title: e.title, notes: e.description, ...time(e), from: e.calendarName, readonly: true }); return f; };
/** What's in the calendars it subscribes to, but for any in `not`, and which calendar each is in. */
async function feeds(api: Api, not: Set<string>): Promise<{ items: Found[]; of: Map<string, string> }> {
  const calendars = (await calendarsOf(api)).filter((c) => !not.has(c.id)), out = new Map<string, FeedEvent>(), of = new Map<string, string>(); if (!calendars.length) return { items: [], of };
  // (nothing there brings them up to date unless it's asked; one that can't be is read as it is)
  for (const c of calendars) if (!chosen(c) && +api.now - c.syncedAt > 15 * 6e4) await ask(api, '/api/account/today/organise/calendar-refresh', { method: 'POST', body: { id: c.id, version: c.version }, take: [400, 403, 404, 409, 413] }).catch(() => {});
  const w = windowAt(api.now); await years(api, w.from, w.to, (e) => { if (!not.has(e.calendarId)) out.set(e.id, e); });
  return { items: [...out.values()].map((e) => { of.set(`feed:${e.id}`, short8(e.calendarId)); return feedEvent(e); }), of };
}

/** Every calendar that came from a file, for when someone's calendar moves here and those are theirs: `items` are as `pull` gives them, `refs` say which are whose.
 *  What comes round again is each time of it between `from` and `until`; what happens once is there from further on too. The same each time it's asked, whatever's been settled. */
export async function imported(api: Api): Promise<{ calendars: { id: string; name: string; refs: string[] }[]; items: Found[]; from: string; until: string }> {
  const mine = new Map((await calendarsOf(api)).filter(chosen).map((c) => [c.id, { id: c.id, name: c.name, refs: [] as string[] }])), w = windowAt(api.now), out = new Map<string, FeedEvent>(), far = new Map<string, FeedEvent>(), past = w.from - (3660 - 366) * DAY; let from = w.from;
  const into = (all: Map<string, FeedEvent>) => (e: FeedEvent) => { if (mine.has(e.calendarId) && !out.has(e.id)) all.set(e.id, e); }, series = (e: FeedEvent) => `${e.calendarId} ${e.uid ? e.uid.slice(0, e.uid.lastIndexOf(':')) : e.id}`;
  if (mine.size) {
    await years(api, w.from, w.to, into(out));
    // (nearest first: once there's plenty, only what happened once is brought from before that)
    while (from > past && out.size < 10000) { const at = Math.max(past, from - YEAR); await between(api, at, from, into(out)); from = at; }
    await years(api, past, from, into(far)); await years(api, w.to, w.to + 4 * YEAR, into(far));
    const times = new Map<string, number>(); for (const e of [...out.values(), ...far.values()]) times.set(series(e), (times.get(series(e)) ?? 0) + 1); for (const e of far.values()) if (times.get(series(e)) === 1) out.set(e.id, e);
  }
  for (const e of out.values()) mine.get(e.calendarId)!.refs.push(`feed:${e.id}`);
  return { calendars: [...mine.values()], items: (await differing(undefined, [...out.values()].map(feedEvent))).items, from: dayOf(from), until: dayOf(w.to - DAY) };
}

export default connector({
  id: 'gen1-calendar', name: 'InFlite Calendar', kind: 'inflite', gives: 'Your events, and the calendars you subscribe to', label: 'Calendar',
  signIn: { how: 'none' }, reads: ['event'], writes: ['event'], hosts: [], every: 10,
  async pull({ since, api }) {
    const c = cursorOf<Cursor>(since), { known, ...own } = await pullRecords(api, 'calendar', c.known, event); if (own.more) return { ...own, cursor: JSON.stringify({ ...c, known }) };
    // `mine`: from a file, and theirs here now, so what's said there of it isn't heard, not even that it has gone.
    // `without`: read from its own address now, so the copies that came this way go.
    const mine = settled(api, 'own'), at = new Set([...mine].map(short8)), { items, of } = await feeds(api, new Set([...mine, ...settled(api, 'without')]));
    // (a mark that doesn't say which calendar it's of may be one of theirs)
    const had = c.feeds && Object.fromEntries(Object.entries(c.feeds).filter(([, m]) => { const cal = m.split('.')[2]; return cal ? !at.has(cal) : !mine.size; })), d = await differing(had, items, dayOf(windowAt(api.now).from));
    return { items: [...own.items, ...d.items], gone: [...own.gone ?? [], ...d.gone], cursor: JSON.stringify({ known, feeds: Object.fromEntries(Object.entries(d.marks).map(([ref, m]) => [ref, `${m}.${of.get(ref)}`])) }) };
  },
  async push({ change: c, api }) {
    if (c.item.ref?.startsWith('feed:')) throw new Refused('cannot', 'That calendar only reads. Change it where it’s kept.');
    if (c.did === 'made' && (!placed(c.item) || c.item.data.repeat)) return;
    if (c.did === 'removed') return save(api, 'calendar', c, async () => ({}));
    const i = c.item; needEvent(i);
    return save(api, 'calendar', c, async (now) => {
      const what = changed(now ? c : { ...c, did: 'made' }), old = parts(now), full = what.has('title') ? i.title : old.title, { title, extra } = short(full);
      const description = fit(withExtras(what.has('notes') ? i.data.notes ?? '' : old.notes, [['Where', what.has('location') ? i.data.location ?? '' : old.where], ...extra]), 4000, 'An event in Calendar');
      if (now && !what.has('time')) return { title, description, allDay: now.allDay, timezone: now.timezone, ...(now.allDay ? { startDate: now.startDate, endDate: now.endDate } : { start: now.start, end: now.end }) };
      const timezone = zoneNamed(zoneOf(i, api.zone)) ?? 'UTC';
      if (i.allDay) { const endDate = dayAfter(i); if (endDate > addDays(i.allDay, 366)) throw new Refused('cannot', 'Calendar holds events of up to a year.'); return { title, description, allDay: true, timezone, startDate: i.allDay, endDate }; }
      const start = Date.parse(i.starts!), end = i.ends && Date.parse(i.ends) > start ? Date.parse(i.ends) : start + HOUR; if (end - start > 31 * DAY) throw new Refused('cannot', 'Calendar holds events of up to 31 days. Make it an all-day one instead.');
      return { title, description, allDay: false, timezone, start, end };
    });
  },
});
