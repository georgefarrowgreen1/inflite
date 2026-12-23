// What the tests of the plan share: someone whose Fitness is here, a clock they can set, and a forecast that never asks the internet.
import type { Actor, FitSettings, ItemData, Session } from '@inflite/contract'; import type { Env } from '../src/env.ts';
import { handlers } from '../src/handlers.ts'; import { FITNESS } from '../src/fitness/home.ts'; import { findAll } from '../src/store.ts'; import { FRESH } from '../src/fitness/settings.ts';
import { addDays, instantOn } from '../src/views/when.ts'; import { ada, ctx, envWith, maya, meteo, tom, type Sky } from './scene.ts';

export const MON = '2026-11-02', ms = (day: string, time = '07:00', zone = 'Europe/London') => instantOn(zone, day, time);
/** The sky from the day before: `wet` is hours after that midnight. Null and there's no forecast to be had. */
export const sky: { now: Sky | null; from: string; past: (day: string, hour: number) => boolean | null; asked: string[] } = { now: {}, from: addDays(MON, -1), past: () => null, asked: [] };
globalThis.fetch = (async (u: string | URL | Request) => {
  const url = new URL(u instanceof Request ? u.url : String(u)); sky.asked.push(url.href); if (!sky.now || url.pathname !== '/v1/forecast') return new Response('no', { status: 503 });
  if (url.searchParams.get('past_days') === '56') { const t0 = ms(addDays(MON, -58), '00:00') / 1000, time = Array.from({ length: 58 * 24 }, (_, i) => t0 + i * 3600), wet = time.map((t) => { const w = new Date(t * 1000 + (t * 1000 < ms('2026-10-25', '01:00') ? 36e5 : 0)); return sky.past(w.toISOString().slice(0, 10), w.getUTCHours()); }); return wet.every((w) => w === null) ? new Response('no', { status: 503 }) : Response.json({ timezone: 'Europe/London', hourly: { time, precipitation: wet.map((w) => w ? 2 : 0), weather_code: wet.map((w) => w ? 63 : 1) } }); }
  return Response.json(meteo('Europe/London', sky.from, 16, sky.now));
}) as typeof fetch;
export type Told = { title: string; body?: string; url?: string; tag?: string; kind: string; until?: string };
export async function planned(o: { env?: Partial<Env>; who?: Actor[] } = {}) {
  const env = envWith(o.env), db = env.DB, run = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(...v).run(), rows = async <T = Record<string, unknown>>(sql: string, ...v: unknown[]) => (await db.prepare(sql).bind(...v).all<T>()).results; for (const a of o.who ?? [ada, maya, tom]) await run('INSERT INTO homes (account, part, at, back) VALUES (?1, ?2, 1, NULL)', a.account, FITNESS);
  const told: Told[] = [], touched: string[] = []; let now = ms(MON);
  const c = (who: Actor = ada, at = now) => { const x = ctx(env, who, at); return { ...x, tell: (n: unknown) => { told.push(n as Told); }, touch: (s: string, k?: string) => { touched.push(`${s} ${k ?? ''}`.trim()); }, later: (p: Promise<unknown>) => { p.catch(() => {}); } }; };
  // (called as the front door calls it, less the reading of what's sent: the clock is ours)
  const call = async <T = any>(name: string, a: { params?: object; query?: object; body?: object; raw?: ReadableStream; headers?: object } = {}, who: Actor = ada): Promise<T> => (handlers as unknown as Record<string, (c: object) => Promise<T>>)[name]!({ ...c(who), mine: who.account, params: {}, query: {}, headers: {}, raw: null, ...a });
  const set = async (settings: Partial<FitSettings>, who: Actor = ada) => call('fitness.set', { body: { version: (await rows<{ version: number }>('SELECT version FROM fit_people WHERE account = ?1', who.account))[0]?.version ?? 0, settings } }, who);
  const get = (from = MON, days = 14, who: Actor = ada): Promise<{ sessions: Session[]; weeks: { from: string; phase: string | null }[]; changed: { at: string; say: string }[] }> => call('plan.get', { query: { from, to: addDays(from, days) } }, who);
  const item = async (id: string) => { const r = (await findAll(db, [id])).get(id); return r && { ...r, d: JSON.parse(r.data) as ItemData['activity'] }; }, journal = () => rows<{ id: string; say: string; who: string; by: string; did: string; item: string | null }>('SELECT id, say, who, by, did, item FROM journal ORDER BY at, rowid');
  /** Everything that's kept, to see that nothing has moved. */
  const whole = async () => JSON.stringify(await Promise.all(['SELECT * FROM items ORDER BY id', 'SELECT * FROM fit_sessions ORDER BY id', 'SELECT * FROM journal ORDER BY id', 'SELECT account, data, version, planned, told FROM fit_people ORDER BY account', 'SELECT * FROM fit_activities ORDER BY item'].map((q) => rows(q))));
  return { env, db, run, rows, c, call, set, get, item, journal, whole, told, touched, now: () => now, to: (day: string, time = '07:00', zone = 'Europe/London') => { now = ms(day, time, zone); }, tick: (who: Actor = ada) => call<{ next: string | null }>('fitness.tick', {}, { ...who, via: 'system' }) };
}
/** A plan by the week: five days with time in them. */
export const RHYTHM: Partial<FitSettings> = { ...FRESH, days: [0, 60, 0, 60, 0, 120, 90], plan: { is: 'rhythm', since: MON } };
/** What they've done, straight into its table: a ride a day, on those days before `MON`, with an item each. */
export async function done(s: Awaited<ReturnType<typeof planned>>, all: { day: string; time?: string; secs?: number; load?: number; sport?: string; indoor?: number; how?: string; effort?: number; title?: string }[], who: Actor = ada): Promise<string[]> {
  const ids: string[] = []; for (const [i, a] of all.entries()) {
    const start = ms(a.day, a.time ?? '10:00'), id = `itm_done-${start}-${who.account}-${i}`, secs = a.secs ?? 5400; ids.push(id);
    await s.run("INSERT INTO items (id, type, title, space, owner, source, ref, sealed, readonly, starts, ends, repeats, links, data, version, seq, created, updated) VALUES (?1, 'activity', ?2, ?3, ?3, 'inflite', NULL, 0, 0, ?4, ?5, 0, '[]', ?6, 1, 1, 1, 1)", id, a.title ?? 'Morning ride', who.account, start, start + secs * 1000, JSON.stringify({ sport: a.sport ?? 'ride', planned: false, done: true, minutes: Math.round(secs / 60), load: a.load ?? 60, distance: 40000 }));
    await s.run("INSERT INTO fit_activities (item, account, start, day, sport, indoor, seconds, metres, load, how, sums, effort, wrote, worked, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 40000, ?8, ?9, ?10, ?11, '{}', 99, 1)", id, who.account, start, a.day, a.sport ?? 'ride', a.indoor ?? 0, secs, a.load ?? 60, a.how ?? 'power', JSON.stringify({ secs, moving: secs }), a.effort ?? null);
  } return ids;
}
