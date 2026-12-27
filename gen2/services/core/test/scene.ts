// What the tests of the views share: a database, people, a way to add things as the store does, and a forecast that never asks the internet.
import type { Actor, ItemPatch, NewItem } from '@inflite/contract';
import { testActor, testDb } from '@inflite/server/testing.ts';
import type { Ctx, Env } from '../src/env.ts';
import { change, make, makeAll, type Extra, type Why } from '../src/store.ts';
import { instantOn, addDays, startOf } from '../src/views/when.ts';

export const home = { label: 'Lewes', lat: 50.87, lon: 0.01 };
export const ada = testActor({ account: 'acc_ada', name: 'Ada', home }), maya = testActor({ account: 'acc_maya', name: 'Maya' }), tom = testActor({ account: 'acc_tom', name: 'Tom' });
export const at = (day: string, time: string, zone = 'Europe/London') => new Date(instantOn(zone, day, time)).toISOString();
/** (a store has nothing in it to list, unless a test says so) */
export const envWith = (o: Partial<Env> = {}): Env => { const FILES = (o.FILES ?? {}) as R2Bucket; FILES.list ??= (async () => ({ objects: [], truncated: false })) as never; return { DB: testDb(new URL('../migrations', import.meta.url).pathname), ...o, FILES }; };
export function ctx(env: Env, actor: Actor, now: number | string): Ctx & { touched: string[] } { const touched: string[] = []; return { env, actor, now: new Date(now), touched, touch: (s) => { touched.push(s); }, tell: () => {}, later: (p) => { p.catch(() => {}); } }; }
export const add = async (env: Env, actor: Actor, item: NewItem, x: Extra = {}, now: number | string = '2026-12-01T09:00:00Z') => (await make(ctx(env, actor, now), item, { source: 'inflite', ...x })).item;
export const addAll = async (env: Env, actor: Actor, all: NewItem[], x: Extra = {}, now: number | string = '2026-12-01T09:00:00Z') => (await makeAll(ctx(env, actor, now), all, { source: 'inflite', ...x })).map((d) => d.item);
export const alter = async (env: Env, actor: Actor, id: string, p: ItemPatch, why: Why = {}, now: number | string = '2026-12-01T10:00:00Z') => (await change(ctx(env, actor, now), id, p, why)).item;
export async function shared(env: Env, id: string, name: string, members: [Actor, 'owner' | 'edit' | 'view'][]) {
  await env.DB.prepare("INSERT INTO spaces (id, name, kind, created) VALUES (?1, ?2, 'household', 1)").bind(id, name).run();
  for (const [a, role] of members) await env.DB.prepare('INSERT INTO members (space, account, name, role, joined) VALUES (?1, ?2, ?3, ?4, 1)').bind(id, a.account, a.name, role).run();
}

/** Makes its database take a moment over each thing it's asked, no two alike, as a real one does: what's asked for at one moment then really overlaps. */
export function slowly(env: Env): void {
  const db = env.DB, prepare = db.prepare.bind(db), batch = db.batch.bind(db), moment = async () => { for (let n = Math.floor(Math.random() * 6); n >= 0; n--) await new Promise((go) => { setImmediate(go); }); };
  const slow = (st: D1PreparedStatement): D1PreparedStatement => new Proxy(st, { get: (o, k) => { const f = Reflect.get(o, k) as unknown; return typeof f !== 'function' ? f : k === 'bind' ? (...a: unknown[]) => slow(o.bind(...a)) : k === 'first' || k === 'run' || k === 'all' ? async (...a: unknown[]) => { await moment(); const x = await f.apply(o, a); await moment(); return x; } : f.bind(o); } });
  db.prepare = (q) => slow(prepare(q)); db.batch = (async (all: D1PreparedStatement[]) => { await moment(); return batch(all); }) as typeof db.batch;
}

/* ---- the weather ---- */
export interface Sky { temp?: (h: number) => number; /** the hours it rains in, from the first day's midnight */ wet?: number[]; code?: number; gust?: number }
/** What Open-Meteo sends: `days` days from `from`, by the hour. The rain it gives an hour is what fell in the hour before. */
export function meteo(zone: string, from: string, days: number, o: Sky = {}) {
  const t0 = startOf(zone, from) / 1000, n = Math.round((startOf(zone, addDays(from, days)) / 1000 - t0) / 3600), hours = Array.from({ length: n }, (_, i) => i), wet = new Set(o.wet ?? []), temp = o.temp ?? (() => 9);
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i)), start = dates.map((d) => startOf(zone, d) / 1000);
  return {
    timezone: zone, elevation: 20, current: { temperature_2m: temp(12), apparent_temperature: temp(12) - 2, wind_speed_10m: 12, weather_code: wet.has(12) ? 63 : o.code ?? 2, is_day: 1, precipitation: wet.has(12) ? 1.2 : 0, cloud_cover: 50 },
    hourly: { time: hours.map((h) => t0 + h * 3600), temperature_2m: hours.map((h) => temp(h % 24)), precipitation_probability: hours.map((h) => wet.has(h - 1) ? 90 : 5), precipitation: hours.map((h) => wet.has(h - 1) ? 1.2 : 0), weather_code: hours.map((h) => wet.has(h) ? 63 : o.code ?? 2), wind_speed_10m: hours.map(() => 12), wind_gusts_10m: hours.map(() => o.gust ?? 20), wind_direction_10m: hours.map(() => 220), is_day: hours.map((h) => h % 24 > 7 && h % 24 < 16 ? 1 : 0), cloud_cover: hours.map(() => 50), pressure_msl: hours.map((h) => 1020 - h * .5), cape: hours.map(() => 0) },
    daily: { time: start, weather_code: start.map(() => 2), temperature_2m_max: start.map(() => 11), temperature_2m_min: start.map(() => 4), sunrise: start.map((s) => s + 8 * 3600), sunset: start.map((s) => s + 16 * 3600), precipitation_sum: dates.map((_, i) => [...wet].filter((h) => Math.floor(h / 24) === i).length * 1.2), precipitation_probability_max: start.map(() => 40), wind_speed_10m_max: start.map(() => 20) },
  };
}
/** Stands where the internet is while `run` runs. Anything not answered here fails the test that asked for it. */
export async function online<T>(answer: (url: URL) => unknown, run: (asked: string[]) => Promise<T>): Promise<T> {
  const real = globalThis.fetch, asked: string[] = [];
  globalThis.fetch = (async (u: string | URL | Request) => { const url = new URL(u instanceof Request ? u.url : String(u)); asked.push(url.href); const a = answer(url); return a instanceof Response ? a : a === undefined ? new Response('no', { status: 503 }) : Response.json(a); }) as typeof fetch;
  try { return await run(asked); } finally { globalThis.fetch = real; }
}
/** The first generation, answering these paths and nothing else. */
export const gen1 = (paths: Record<string, unknown>) => { const asked: string[] = []; return { asked, fetch: async (r: Request | string, init?: RequestInit) => { const u = new URL(typeof r === 'string' ? r : r.url); asked.push(u.pathname + u.search); void init; const a = paths[u.pathname]; return a instanceof Response ? a.clone() : a === undefined ? Response.json({ error: 'No' }, { status: 404 }) : Response.json(a); } }; };
