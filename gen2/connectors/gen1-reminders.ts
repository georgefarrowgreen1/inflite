// The first generation's reminders, both ways. It gives each its own id, and comes round again by itself when a
// repeating one is finished.
import { connector, Refused, TryLater, type Api, type Change, type Found, type ItemOf } from '@inflite/contract';
import { ask, fit, longTitle, short } from './lib/gen1.ts';
import { differing, type Marks } from './lib/since.ts';
import { clean, cursorOf, hash, splitExtras, withExtras } from './lib/text.ts';
import { HOUR, dayOf, instantAt, iso, isDay, wallAt, wallOf, weekday, zoneNamed } from './lib/time.ts';

interface Rule { frequency: 'daily' | 'weekly' | 'monthly' | 'yearly'; timezone: string; anchorDay?: number }
interface Action { id: string; title: string; notes: string; dueAt: number | null; notify: boolean; status: 'open' | 'done' | 'deleted'; source: { app: string; id?: string } | null; version: number; updatedAt: number; completedAt: number | null; recurrence: Rule | null }
type Task = ItemOf<'task'>;
const at = '/api/account/today/system/', LABELS = ['Title', 'Alert'], EVERY = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' } as const, NAMED = { day: 'daily', week: 'weekly', month: 'monthly', year: 'yearly' } as const;
/** What one is called for the moment between being made and being filled in, so that making it twice makes one. */
const EMPTY = 'New reminder';
/** It only has times. A day with no time is nine in the morning and one second, which nobody picks. */
const ANY = 9 * HOUR + 1000;
const dueOf = (r: Action, zone: string) => { if (r.dueAt === null) return undefined; const wall = wallAt(zone, r.dueAt), day = dayOf(wall); return wall - wallOf(day) === ANY ? day : iso(r.dueAt); };
const at60 = (t: number, zone: string) => iso(wallAt(zone, t)).slice(0, 16).replace('T', ' ');
const alertRead = (s: string | undefined, zone: string) => { const m = /^(\d{4}-\d\d-\d\d) (\d\d):(\d\d)$/.exec(s ?? ''); return m && isDay(m[1]) ? iso(instantAt(zone, wallOf(m[1]!) + Number(m[2]) * HOUR + Number(m[3]) * 6e4)) : undefined; };
const words = (r: Action) => { const { notes, extras } = splitExtras(r.notes, LABELS); return { notes, title: longTitle(r.title, extras.Title?.[0]), alert: extras.Alert?.[0] }; };
function task(r: Action, mine: string): Found {
  const zone = zoneNamed(r.recurrence?.timezone) ?? mine, w = words(r), due = dueOf(r, zone), alert = alertRead(w.alert, mine) ?? (r.notify && r.dueAt !== null ? iso(r.dueAt) : undefined), x = r.recurrence, date = r.dueAt === null ? 0 : Number(dayOf(wallAt(zone, r.dueAt)).slice(8));
  const repeat = x ? { every: EVERY[x.frequency], interval: 1, ...(x.anchorDay && x.anchorDay !== date && ['monthly', 'yearly'].includes(x.frequency) ? { day: x.anchorDay } : {}) } : undefined;
  const done = r.status === 'done' ? iso(r.completedAt ?? r.updatedAt) : undefined, data = { ...(due ? { due } : {}), ...(done ? { done } : {}), notes: w.notes, ...(repeat ? { repeat } : {}), ...(alert ? { alert } : {}) };
  return { type: 'task', ref: r.id, title: w.title, data, clear: ['due', 'done', 'repeat', 'alert'].filter((k) => !(k in data)), updated: iso(r.updatedAt), ...(r.source?.id && ['calendar', 'notes', 'people'].includes(r.source.app) ? { links: [`gen1-${r.source.app}:${r.source.id}`] } : {}) };
}
/** What of a reminder is different, as it takes it. */
function fields(t: Task, was: Task | undefined, now: Action, api: Api): Record<string, unknown> {
  const d = t.data, b = was?.data, out: Record<string, unknown> = {}, differs = (k: 'due' | 'done' | 'notes' | 'repeat' | 'alert') => !b || JSON.stringify(d[k] ?? null) !== JSON.stringify(b[k] ?? null), w = words(now), zone = zoneNamed(now.recurrence?.timezone) ?? zoneNamed(api.zone) ?? 'UTC';
  const due = d.due ? isDay(d.due) ? instantAt(zone, wallOf(d.due) + ANY) : Date.parse(d.due) : null;
  if (differs('due')) out.dueAt = due;
  if (differs('due') || differs('repeat')) {
    const r = d.repeat; if (r && (due === null || r.interval > 1 || (r.on?.length ?? 0) > 1 || r.until || r.count || (r.on?.length === 1 && r.on[0] !== weekday(wallAt(zone, due))))) throw new Refused('cannot', 'Reminders only repeats every day, week, month or year. Copy this into a new to-do to repeat it another way.');
    if (r) out.recurrence = { frequency: NAMED[r.every], timezone: zone, ...(r.every === 'month' || r.every === 'year' ? { anchorDay: r.day ?? Number(dayOf(wallAt(zone, due!)).slice(8)) } : {}) } satisfies Rule; else if (now.recurrence || !b) out.recurrence = null;
  }
  const alert = d.alert ? Date.parse(d.alert) : null, own = alert !== null && alert !== due;
  if (differs('alert') || differs('due')) out.notify = alert !== null && !own;
  if (!was || t.title !== was.title || differs('notes') || differs('alert') || differs('due')) {
    const s = short(!was || t.title !== was.title ? t.title : w.title); out.title = s.title;
    out.notes = fit(withExtras(differs('notes') ? d.notes ?? '' : w.notes, [...own ? [['Alert', at60(alert, zoneNamed(api.zone) ?? 'UTC')] as [string, string]] : [], ...s.extra]), 2000, 'A reminder’s notes');
  }
  // (finishing one that repeats would only bring round the next: this is the end of it)
  if (differs('done')) { if (d.done) { out.status = 'done'; if (now.recurrence || out.recurrence) out.recurrence = null; } else if (b || now.status === 'done') out.status = 'open'; }
  return out;
}
const read = async (api: Api, id: string) => { const r = await ask<{ action: Action }>(api, `${at}action?id=${encodeURIComponent(id)}`, { take: [400, 404] }); return r.status === 200 ? r.body.action : null; };
/** An empty one, found again however often it's asked for. */
async function make(api: Api, item: Task): Promise<Action> {
  for (let n = 0; n < 5; n++) {
    const r = await ask<{ action: Action }>(api, `${at}actions`, { method: 'POST', body: { title: EMPTY, operationId: await hash(`${item.id}:${n}`) }, take: [409, 410] });
    if (r.status === 200) return r.body.action; if (r.status === 409) throw new Refused('cannot', 'Your reminders are full. Finish or remove some first.');
  }
  throw new Refused('cannot', 'Reminders wouldn’t take that. Copy it into a new one.');
}
async function write(api: Api, c: Change, t: Task) {
  let now = c.item.ref ? await read(api, c.item.ref) : null, whole = c.did === 'made' || !now; now ??= await make(api, t);
  for (let go = 0; go < 4; go++) {
    const some = fields(t, whole ? undefined : c.before as Task | undefined, now, api); if (!Object.keys(some).length) return { ref: now.id, updated: iso(now.updatedAt) };
    const body = { id: now.id, version: now.version, ...some }, r = await ask<{ action: Action }>(api, `${at}action`, { method: 'PATCH', body: { ...body, operationId: await hash(JSON.stringify(body)) }, take: [404, 409, 410] });
    if (r.status === 200) return { ref: r.body.action.id, updated: iso(r.body.action.updatedAt) };
    const again = await read(api, now.id); if (!again) whole = true; now = again ?? await make(api, t);
  }
  throw new TryLater(60, 'it keeps changing');
}

export default connector({
  id: 'gen1-reminders', name: 'InFlite Reminders', kind: 'inflite', gives: 'Your reminders', label: 'Reminders',
  signIn: { how: 'none' }, reads: ['task'], writes: ['task'], hosts: [], every: 10,
  async pull({ since, api }) {
    const all: Action[] = []; let cursor: string | null = null;
    for (let page = 0; page < 60; page++) { const b: { actions: Action[]; cursor: string | null } = (await ask<{ actions: Action[]; cursor: string | null }>(api, `${at}actions?status=all${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)).body; all.push(...b.actions); cursor = b.cursor; if (!cursor) break; }
    const had = cursorOf<{ marks: Marks }>(since).marks, d = await differing(had, all.filter((r) => !(r.version === 1 && r.title === EMPTY && !had?.[r.id])).map((r) => task(r, zoneNamed(api.zone) ?? 'UTC')));
    return { items: d.items, gone: d.gone, cursor: JSON.stringify({ marks: d.marks }) };
  },
  async push({ change: c, api }) {
    const t = c.item; if (t.type !== 'task') return;
    if (c.did !== 'removed') return write(api, c, { ...t, title: clean(t.title) });
    for (let go = 0; go < 4 && t.ref; go++) {
      const now = await read(api, t.ref); if (!now) break;
      const r = await ask(api, `${at}action?id=${encodeURIComponent(now.id)}&version=${now.version}&operation=${await hash(`${now.id}:${now.version}:remove`)}`, { method: 'DELETE', take: [404, 409, 410] }); if (r.status !== 409) break; if (go === 3) throw new TryLater(60, 'it keeps changing');
    }
    return { ref: t.ref ?? '' };
  },
});
