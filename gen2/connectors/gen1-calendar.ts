// The first generation's Calendar: its own events, both ways, and the calendars it subscribes to, which only read.
import { connector, Refused, type Api, type Found } from '@inflite/contract';
import { changed, dayAfter, found, needEvent, placed, windowAt, zoneOf } from './lib/events.ts';
import { ask, fit, linksOf, longTitle, pullRecords, save, short, updatedOf, type Rec } from './lib/gen1.ts';
import { differing, type Marks } from './lib/since.ts';
import { cursorOf, splitExtras, withExtras } from './lib/text.ts';
import { DAY, HOUR, addDays, dayOf, zoneNamed } from './lib/time.ts';

interface Cursor { known?: Record<string, string>; feeds?: Marks }
interface Feed { id: string; version: number; syncedAt: number; provider: string }
interface FeedEvent { id: string; calendarId: string; calendarName: string; title: string; description?: string; allDay: boolean; timezone?: string; start?: number; end?: number; startDate?: string; endDate?: string }
const LABELS = ['Where', 'Title'];
const parts = (r: Rec | null) => { const { notes, extras } = splitExtras(String(r?.description ?? ''), LABELS); return { notes, where: extras.Where?.[0] ?? '', title: longTitle(r?.title ?? '', extras.Title?.[0]) }; };
/** (the first generation says an all-day event ends the day after) */
const time = (e: { allDay?: unknown; timezone?: unknown; start?: unknown; end?: unknown; startDate?: unknown; endDate?: unknown; title?: unknown }) => e.allDay ? { allDay: String(e.startDate), allDayUntil: addDays(String(e.endDate), -1) } : { starts: Number(e.start), ends: Number(e.end), zone: zoneNamed(String(e.timezone)) ?? undefined };
function event(r: Rec): { found: Found } {
  const p = parts(r), f = found({ id: r.id, title: p.title, notes: p.notes, location: p.where, ...time(r), updated: updatedOf(r) }, { links: linksOf(r) });
  // (it has no repeats or alerts, so what InFlite knows of those stays)
  const { except: _, ...data } = f.data, { clear: _c, ...rest } = f; return { found: { ...rest, data } };
}
async function feeds(api: Api): Promise<Found[]> {
  const { calendars } = (await ask<{ calendars: Feed[] }>(api, '/api/account/today/organise/calendars')).body; if (!calendars.length) return [];
  // (nothing there brings them up to date unless it's asked; one that can't be is read as it is)
  for (const c of calendars) if (c.provider !== 'Imported calendar' && +api.now - c.syncedAt > 15 * 6e4) await ask(api, '/api/account/today/organise/calendar-refresh', { method: 'POST', body: { id: c.id, version: c.version }, take: [400, 403, 404, 409, 413] }).catch(() => {});
  const w = windowAt(api.now), out = new Map<string, FeedEvent>(), read = async (from: number, to: number): Promise<void> => {
    const { events } = (await ask<{ events: FeedEvent[] }>(api, '/api/account/today/organise/calendar-events', { method: 'POST', body: { from, to } })).body;
    // (it stops at a thousand without saying so)
    if (events.length >= 1000 && to - from > 2 * DAY) { const half = from + Math.round((to - from) / 2 / DAY) * DAY; await read(from, half); await read(half, to); } else for (const e of events) out.set(e.id, e);
  };
  for (let from = w.from; from < w.to; from += 360 * DAY) await read(from, Math.min(w.to, from + 360 * DAY));
  return [...out.values()].map((e) => { const { clear: _c, ...f } = found({ id: `feed:${e.id}`, title: e.title, notes: e.description, ...time(e), from: e.calendarName, readonly: true }); return f; });
}

export default connector({
  id: 'gen1-calendar', name: 'InFlite Calendar', kind: 'inflite', gives: 'Your events, and the calendars you subscribe to', label: 'Calendar',
  signIn: { how: 'none' }, reads: ['event'], writes: ['event'], hosts: [], every: 10,
  async pull({ since, api }) {
    const c = cursorOf<Cursor>(since), { known, ...own } = await pullRecords(api, 'calendar', c.known, event); if (own.more) return { ...own, cursor: JSON.stringify({ ...c, known }) };
    const d = await differing(c.feeds, await feeds(api), dayOf(windowAt(api.now).from));
    return { items: [...own.items, ...d.items], gone: [...own.gone ?? [], ...d.gone], cursor: JSON.stringify({ known, feeds: d.marks }) };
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
