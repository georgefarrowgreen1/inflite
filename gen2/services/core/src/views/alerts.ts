// Reminders due between two times: as long before an event as its owner asked, when it's time to set off, and when a to-do is due.
import type { AnswerOf } from '@inflite/contract';
import { iso, type Handlers } from '@inflite/server';
import type { Env } from '../env.ts';
import { toItem, visible } from '../store.ts';
import { among } from './day.ts';
import { cap, clip, dayName } from './say.ts';
import { DAY, HOUR, MIN, addDays, dayAt, happens, instantOn, shortOf, timeAt, windowOf, zoneOr } from './when.ts';

type Alert = AnswerOf<'day.alerts'>['alerts'][number];
/** How far ahead the next one is looked for. Whoever asks looks again sooner than that. */
const AHEAD = 7 * DAY, EARLIEST = 28 * DAY;
export const alertViews: Pick<Handlers<'core', Env>, 'day.alerts'> = {
  async 'day.alerts'(c) {
    const from = Date.parse(c.query.from), to = Date.parse(c.query.to), last = to + AHEAD, zone = zoneOr(c.actor.zone), db = c.env.DB, spaces = await visible(db, c.actor), all: Alert[] = [], add = (id: string, at: number, title: string, body: string, item: string, place?: string) => { if (at >= from && at <= last) all.push({ id, at: iso(at), title: clip(title, 200), ...(body ? { body: clip(body, 400) } : {}), url: `/item/${item}`, ...(place ? { place: clip(place, 200) } : {}) }); };
    const w = windowOf(zone, dayAt(zone, from - DAY), addDays(dayAt(zone, last + EARLIEST), 1));
    const [events, tasks] = await Promise.all([
      among(db, spaces, "type = 'event' AND (json_extract(data, '$.alerts[0]') IS NOT NULL OR json_extract(data, '$.leave') IS NOT NULL) AND (repeats = 1 OR (starts >= ?1 AND starts < ?2) OR (all_day >= ?3 AND all_day < ?4))", w.from, w.to, w.fromDay, w.toDay),
      among(db, spaces, "type = 'task' AND json_extract(data, '$.done') IS NULL AND (json_extract(data, '$.alert') IS NOT NULL OR length(json_extract(data, '$.due')) > 10)")]);
    for (const r of events) {
      const i = toItem(r, c.actor); if (i.type !== 'event') continue; const d = i.data;
      for (const o of happens({ starts: r.starts ?? undefined, ends: r.ends ?? undefined, allDay: r.all_day ?? undefined, allDayUntil: r.all_day_until ?? undefined }, zoneOr(d.zone, zone), w, { repeat: d.repeat, except: d.except, short: shortOf(r) })) {
        // (a whole day has no time to be ten minutes before: it counts back from nine that morning)
        const starts = o.starts ?? instantOn(zone, o.allDay!, '09:00'), when = (at: number) => { const day = dayName(dayAt(zone, starts), dayAt(zone, at)), time = o.starts === undefined ? '' : ` at ${timeAt(zone, starts)}`; return cap(`${day}${time}`); };
        for (const m of new Set(d.alerts ?? [])) add(`${i.id}:${m}`, starts - m * MIN, i.title, [when(starts - m * MIN), d.location].filter(Boolean).join(', '), i.id);
        if (d.leave && r.starts !== null && o.starts !== undefined) { const before = r.starts - Date.parse(d.leave); if (before > 0 && before < 12 * HOUR) add(`${i.id}:leave`, o.starts - before, `Time to set off for ${i.title}`, `It starts at ${timeAt(zone, o.starts)}${d.location ? `, ${d.location}` : ''}.`, i.id, d.location?.trim()); }
      }
    }
    for (const r of tasks) { const i = toItem(r, c.actor); if (i.type !== 'task') continue; const at = i.data.alert ?? i.data.due!; add(`${i.id}:due`, Date.parse(at), i.title, i.data.alert && i.data.due && i.data.due !== i.data.alert ? `Due ${i.data.due.length > 10 ? `${dayName(dayAt(zone, Date.parse(i.data.due)), dayAt(zone, Date.parse(at)))} at ${timeAt(zone, Date.parse(i.data.due))}` : dayName(i.data.due, dayAt(zone, Date.parse(at)))}` : 'Due now', i.id); }
    all.sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
    // (one whose time passed while it was in the Bin isn't rung as it comes back, but for the last minute: taken out by mistake and put straight back, it's still worth saying)
    const its = (a: Alert) => a.url.slice(6), due = all.filter((a) => Date.parse(a.at) <= to), { results: away } = due.length ? await db.prepare("SELECT item, json_extract(before, '$.deleted') AS gone, at AS back FROM journal WHERE item IN (SELECT value FROM json_each(?1)) AND at > ?2 AND json_extract(before, '$.deleted') IS NOT NULL")
      .bind(JSON.stringify([...new Set(due.map(its))]), from).all<{ item: string; gone: number; back: number }>() : { results: [] }, missed = (a: Alert) => { const at = Date.parse(a.at); return away.some((w) => w.item === its(a) && w.gone <= at && at < w.back - MIN); };
    return { alerts: due.filter((a) => !missed(a)), next: all.find((a) => Date.parse(a.at) > to)?.at ?? null };
  },
};
