// The first generation's reminders, both ways. It gives each its own id, and comes round again by itself when a
// repeating one is finished.
import { connector, Refused, TryLater, type Api, type Change, type Found, type ItemOf } from '@inflite/contract';
import { ask, fit, leftOf, linksOf, longTitle, settled, short, type Link, type There } from './lib/gen1.ts';
import { differing, type Marks } from './lib/since.ts';
import { clean, cursorOf, hash, splitExtras, withExtras } from './lib/text.ts';
import { HOUR, dayOf, instantAt, iso, isDay, wallAt, wallOf, weekday, zoneNamed } from './lib/time.ts';

interface Rule { frequency: 'daily' | 'weekly' | 'monthly' | 'yearly'; timezone: string; anchorDay?: number }
interface Action { id: string; title: string; notes: string; dueAt: number | null; notify: boolean; status: 'open' | 'done' | 'deleted'; source: Link | null; /** files of theirs there */ files?: { id: string }[]; version: number; createdAt?: number; updatedAt: number; completedAt: number | null; recurrence: Rule | null }
type Task = ItemOf<'task'>;
const at = '/api/account/today/system/', LABELS = ['Title', 'Alert'], EVERY = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' } as const, NAMED = { day: 'daily', week: 'weekly', month: 'monthly', year: 'yearly' } as const;
/** What one is called for the moment between being made and being filled in, so that making it twice makes one. */
const EMPTY = 'New reminder';
/** (someone may call one that themselves: with anything in it, or a day after it was made, it's theirs) */
const making = (r: Action, now: Date) => r.version === 1 && r.title === EMPTY && !r.notes && r.dueAt === null && !(r.createdAt !== undefined && +now - r.createdAt > 864e5);
/** What it's linked to, as it keeps it: where it came from, and any files. */
const links = (r: Action): Link[] => [...r.source ? [r.source] : [], ...(r.files ?? []).map((f) => ({ app: 'files', id: f.id }))];
/** It only has times. A day with no time is nine in the morning and one second, which nobody picks. */
const ANY = 9 * HOUR + 1000;
const dueOf = (r: Action, zone: string) => { if (r.dueAt === null) return undefined; const wall = wallAt(zone, r.dueAt), day = dayOf(wall); return wall - wallOf(day) === ANY ? day : iso(r.dueAt); };
const at60 = (t: number, zone: string) => iso(wallAt(zone, t)).slice(0, 16).replace('T', ' ');
const alertRead = (s: string | undefined, zone: string) => { const m = /^(\d{4}-\d\d-\d\d) (\d\d):(\d\d)$/.exec(s ?? ''); return m && isDay(m[1]) ? iso(instantAt(zone, wallOf(m[1]!) + Number(m[2]) * HOUR + Number(m[3]) * 6e4)) : undefined; };
const words = (r: Action) => { const { notes, extras } = splitExtras(r.notes, LABELS); return { notes, title: longTitle(r.title, extras.Title?.[0]), alert: extras.Alert?.[0] }; };
/** `quiet`: InFlite turned its notice off there, so having none there says nothing of the alert here. */
function task(r: Action, mine: string, quiet: boolean): Found {
  const zone = zoneNamed(r.recurrence?.timezone) ?? mine, w = words(r), due = dueOf(r, zone), alert = alertRead(w.alert, mine) ?? (r.notify && r.dueAt !== null ? iso(r.dueAt) : undefined), x = r.recurrence, date = r.dueAt === null ? 0 : Number(dayOf(wallAt(zone, r.dueAt)).slice(8));
  const repeat = x ? { every: EVERY[x.frequency], interval: 1, ...(x.anchorDay && x.anchorDay !== date && ['monthly', 'yearly'].includes(x.frequency) ? { day: x.anchorDay } : {}) } : undefined;
  const done = r.status === 'done' ? iso(r.completedAt ?? r.updatedAt) : undefined, data = { ...(due ? { due } : {}), ...(done ? { done } : {}), notes: w.notes, ...(repeat ? { repeat } : {}), ...(alert ? { alert } : {}) }, to = linksOf({ links: links(r) });
  return { type: 'task', ref: r.id, title: w.title, data, clear: ['due', 'done', 'repeat', 'alert'].filter((k) => !(k in data) && !(quiet && k === 'alert')), updated: iso(r.updatedAt), ...(to.length ? { links: to } : {}) };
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
  // (turned on for a time that has gone by, it would tell them there and then. One that comes round again has to be on for the next, unless it's one of those that will be woken for it)
  if (differs('alert') || differs('due')) out.notify = alert !== null && !own && ((now.notify && due === now.dueAt) || alert > +api.now || (!!d.repeat && !settled(api, 'silenced').has(now.id)));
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
async function remove(api: Api, id: string) {
  for (let go = 0; go < 4; go++) {
    const now = await read(api, id); if (!now) return;
    const r = await ask(api, `${at}action?id=${encodeURIComponent(id)}&version=${now.version}&operation=${await hash(`${id}:${now.version}:remove`)}`, { method: 'DELETE', take: [404, 409, 410] }); if (r.status !== 409) return;
  }
  throw new TryLater(60, 'it keeps changing');
}
async function write(api: Api, c: Change, t: Task) {
  let now = c.item.ref ? await read(api, c.item.ref) : null, whole = c.did === 'made' || !now; now ??= await make(api, t);
  try {
    for (let go = 0; go < 4; go++) {
      const some = fields(t, whole ? undefined : c.before as Task | undefined, now, api); if (!Object.keys(some).length) return { ref: now.id, updated: iso(now.updatedAt) };
      const body = { id: now.id, version: now.version, ...some }, r = await ask<{ action: Action }>(api, `${at}action`, { method: 'PATCH', body: { ...body, operationId: await hash(JSON.stringify(body)) }, take: [404, 409, 410] });
      if (r.status === 200) return { ref: r.body.action.id, updated: iso(r.body.action.updatedAt) };
      const again = await read(api, now.id); if (!again) whole = true; now = again ?? await make(api, t);
    }
  } catch (e) {
    // (it won't have it, so it's only here: the empty one made for it there would come back one day as theirs)
    if (e instanceof Refused && whole && now.version === 1 && now.title === EMPTY) await remove(api, now.id); throw e;
  }
  throw new TryLater(60, 'it keeps changing');
}

async function everything(api: Api): Promise<{ all: Action[]; count: number }> {
  const all: Action[] = []; let cursor: string | null = null, count = 0;
  for (let page = 0; page < 60; page++) { const b: { actions: Action[]; counts?: { open: number; done: number }; cursor: string | null } = (await ask<{ actions: Action[]; counts?: { open: number; done: number }; cursor: string | null }>(api, `${at}actions?status=all${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)).body; all.push(...b.actions); count = b.counts ? b.counts.open + b.counts.done : all.length; cursor = b.cursor; if (!cursor) break; }
  return { all, count };
}

/** How many there are, by its own count, or by its first page if that's all of them. Null: there are more. */
export async function few(api: Api): Promise<number | null> { const { actions, counts, cursor } = (await ask<{ actions: Action[]; counts?: { open: number; done: number }; cursor: string | null }>(api, `${at}actions?status=all`)).body; if (!Array.isArray(actions)) throw new TryLater(300, 'the first generation’s list wasn’t one'); return counts ? counts.open + counts.done : cursor ? null : actions.length; }

/* ---- moving here: its notices, one reminder at a time ---- */
/** One there: its version and its time, whether it's still to be done, whether it will tell them, and when. */
export interface Bell { ref: string; v: number; updated: string; open: boolean; on: boolean; due: number | null }
const bellOf = (r: Action): Bell => ({ ref: r.id, v: r.version, updated: iso(r.updatedAt), open: r.status === 'open', on: r.notify, due: r.dueAt });
/** Everything it has, beside its own count of that, leaving out one that's being made this moment. */
export async function there(api: Api): Promise<There & { bells: Bell[] }> {
  for (let go = 0; ; go++) {
    const { all, count } = await everything(api), kept = all.filter((r) => !making(r, api.now)), said = count - (all.length - kept.length);
    // (one added or removed while it was being read: both are taken again, so that they're of the same moment)
    if (said !== kept.length && go < 2) continue;
    return { refs: kept.map((r) => [r.id, iso(r.updatedAt)]), count: said, left: kept.reduce((n, r) => n + leftOf(links(r)), 0), bells: kept.map(bellOf) };
  }
}
const soonest = (a: Bell, b: Bell) => (a.due ?? 9e15) - (b.due ?? 9e15);
/** Those that would still tell them there, the soonest first. */
export const toHush = (all: Bell[]) => all.filter((b) => b.open && b.on).sort(soonest);
/** Of those quietened, the ones to turn back on. One whose time has gone by is told of at once there, so it waits: if it comes round again, or is given another time, it's here the next time this is asked. */
export const toWake = (all: Bell[], silenced: { has(ref: string): boolean }, now: Date) => all.filter((b) => b.open && !b.on && silenced.has(b.ref) && b.due !== null && b.due > +now).sort(soonest);
/** `done`: `now` is how it is, one version on, and nobody else has touched it. `changed`: someone else had, and nothing's to be made of it but to begin again from `now`. `past`: left alone, since it would tell them at once. */
export type Told = { did: 'done' | 'changed' | 'past'; now: Bell } | { did: 'gone'; now?: undefined };
/** Asked again with the same one, after no answer, it's done once: the id of what's asked comes from what it asks. */
async function ring(api: Api, b: Pick<Bell, 'ref' | 'v'>, notify: boolean): Promise<Told> {
  const body = { id: b.ref, version: b.v, notify }, r = await ask<{ action: Action }>(api, `${at}action`, { method: 'PATCH', body: { ...body, operationId: await hash(JSON.stringify(body)) }, take: [404, 409, 410] });
  const a = r.status === 200 ? r.body.action : await read(api, b.ref); if (!a || a.status === 'deleted') return { did: 'gone' };
  return { did: r.status === 200 && a.version === b.v + 1 && a.notify === notify ? 'done' : 'changed', now: bellOf(a) };
}
/** Stops one telling them there. Write down what it was first: what comes back is InFlite's doing, not theirs. */
export const hush = (api: Api, b: Pick<Bell, 'ref' | 'v'>) => ring(api, b, false);
/** Lets one tell them there again. */
export const speak = async (api: Api, b: Bell): Promise<Told> => b.due !== null && b.due <= +api.now ? { did: 'past', now: b } : ring(api, b, true);

export default connector({
  id: 'gen1-reminders', name: 'InFlite Reminders', kind: 'inflite', gives: 'Your reminders', label: 'Reminders',
  signIn: { how: 'none' }, reads: ['task'], writes: ['task'], hosts: [], every: 10,
  async pull({ since, api }) {
    const quiet = settled(api, 'silenced'), { all } = await everything(api), had = cursorOf<{ marks: Marks }>(since).marks, d = await differing(had, all.filter((r) => had?.[r.id] || !making(r, api.now)).map((r) => task(r, zoneNamed(api.zone) ?? 'UTC', quiet.has(r.id))));
    return { items: d.items, gone: d.gone, cursor: JSON.stringify({ marks: d.marks }) };
  },
  async push({ change: c, api }) {
    const t = c.item; if (t.type !== 'task') return;
    if (c.did !== 'removed') return write(api, c, { ...t, title: clean(t.title) });
    // (one that was made there without word of it coming back is found by what made it)
    await remove(api, t.ref ?? (await make(api, t)).id);
    return { ref: t.ref ?? '' };
  },
});
