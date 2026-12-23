// What the tests of what's been done share: a store that remembers, rides made up and written as a watch would, and someone whose Fitness is here.
import type { Actor, NewItem } from '@inflite/contract'; import { fitFromActivity, gpxFromActivity, tcxFromActivity, type Samples } from '@inflite/fit';
import { createHash } from 'node:crypto'; import { background } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts';
import { handlers } from '../src/handlers.ts'; import type { Env } from '../src/env.ts'; import { FITNESS } from '../src/fitness/home.ts'; import { ada, envWith, maya, tom } from './scene.ts';

/** What a store does, and no more: `hooks` are asked before each put and each get, and may throw. */
export function store() {
  const all = new Map<string, Uint8Array>(), hooks: { put?: (key: string) => void; get?: (key: string) => void } = {}, bytesOf = async (v: unknown) => new Uint8Array(await new Response(v as BodyInit).arrayBuffer());
  const files = { async put(k: string, v: unknown) { hooks.put?.(k); all.set(k, await bytesOf(v)); return {}; }, async head(k: string) { const b = all.get(k); return b ? { size: b.length } : null; }, async get(k: string) { hooks.get?.(k); const b = all.get(k); return b ? { size: b.length, body: new Response(b as BodyInit).body } : null; }, async delete(k: string | string[]) { for (const x of [k].flat()) all.delete(x); }, async list() { return { objects: [], truncated: false }; } };
  return { files: files as unknown as R2Bucket, all, hooks };
}
export interface Ride { start: number; secs?: number; watts?: number; beats?: number; speed?: number; lat?: number; lon?: number; name?: string; sport?: 'ride' | 'run'; /** no places */ indoor?: boolean }
/** A ride round a square, a sample a second, at much the same watts all the way. */
export function finished(o: Ride) {
  const n = (o.secs ?? 1800) + 1, v = o.speed ?? 8, t = Array.from({ length: n }, (_, i) => i), side = n * v / 4, at = (i: number) => { const d = i * v, k = Math.floor(d / side) % 4, x = d % side; return k === 0 ? [x, 0] : k === 1 ? [side, x] : k === 2 ? [side - x, side] : [0, side - x]; };
  const s: Samples = { t, lat: o.indoor ? null : t.map((i) => (o.lat ?? 50.87) + at(i)[1]! / 111320), lon: o.indoor ? null : t.map((i) => (o.lon ?? .01) + at(i)[0]! / 70200), ele: o.indoor ? null : t.map((i) => 40 + 30 * Math.sin(i / 300)), hr: o.beats ? t.map((i) => o.beats! + i % 5) : null, cad: null, pwr: o.watts ? t.map((i) => o.watts! + i % 3) : null, spd: t.map(() => v), dist: t.map((i) => i * v) };
  return { sport: o.sport ?? 'ride', indoor: !!o.indoor, start: o.start, name: o.name ?? '', device: 'Garmin Edge', s, laps: [] };
}
export const asFit = (o: Ride): Uint8Array<ArrayBuffer> => fitFromActivity(finished(o)); const text = (s: string) => new TextEncoder().encode(s);
export const asGpx = (o: Ride) => text(gpxFromActivity(finished(o))!), asTcx = (o: Ride) => text(tcxFromActivity(finished(o)));
export const sha = async (b: Uint8Array) => Buffer.from(await crypto.subtle.digest('SHA-256', b as BufferSource)).toString('hex');

export const HOUR = 36e5, DAY = 24 * HOUR, NOW = Date.now(), T0 = Math.floor((NOW - 3 * DAY) / 6e4) * 6e4, iso = (t: number) => new Date(t).toISOString();
export async function stage(o: Partial<Env> = {}) {
  const box = store(), env = envWith({ FILES: box.files, ...o }), core = tester('core', handlers, env), db = env.DB, run = (sql: string, ...v: unknown[]) => db.prepare(sql).bind(...v).run(), rows = async <T = Record<string, unknown>>(sql: string, ...v: unknown[]) => (await db.prepare(sql).bind(...v).all<T>()).results;
  for (const a of [ada, tom, maya]) await run('INSERT INTO homes (account, part, at, back) VALUES (?1, ?2, 1, NULL)', a.account, FITNESS);
  const list = (source: string, items: object[], gone: string[] = [], who: Actor = ada) => core.ok(background(who, 'connector'), 'item.apply', { body: { connector: source, items: items as Record<string, unknown>[], gone } });
  const send = async (who: Actor, bytes: Uint8Array, q: Record<string, unknown> = {}) => { const r = await core.raw(who, 'fitness.add', { query: { name: 'ride.fit', ...q }, raw: bytes as BodyInit }), b = await r.json() as { added: string[]; already: string[]; unread: { name: string; say: string }[]; kept: { id: string; size: number; sha256: string } | null; error?: { code: string; message: string } }; if (b.error) throw new Error(`${b.error.code}: ${b.error.message}`); return b; };
  const ingest = async (connector: string, ref: string, bytes: Uint8Array, kind = 'fit') => { const r = await core.raw(background(ada, 'connector'), 'fitness.ingest', { query: { connector, ref, kind }, raw: bytes as BodyInit }), b = await r.json() as { id: string; fresh: boolean; error?: { code: string; message: string } }; if (b.error) throw new Error(`${b.error.code}: ${b.error.message}`); return b; };
  return { ...box, env, core, db, run, rows, list, send, ingest, one: (id: string, who: Actor = ada) => core.ok(who, 'fitness.activity', { params: { id } }), done: (q: Record<string, unknown> = {}, who: Actor = ada) => core.ok(who, 'fitness.activities', { query: q }),
    alive: () => rows<{ id: string; title: string }>("SELECT id, title FROM items WHERE type = 'activity' AND deleted IS NULL ORDER BY starts"), loose: async () => { const named = new Set((await rows<{ k: string }>('SELECT file AS k FROM fit_activities WHERE file IS NOT NULL UNION SELECT streams FROM fit_activities WHERE streams IS NOT NULL UNION SELECT key FROM fit_sources WHERE key IS NOT NULL')).map((r) => r.k)); return { unnamed: [...box.all.keys()].filter((k) => !named.has(k)), missing: [...named].filter((k) => !box.all.has(k)), rows: (await rows('SELECT key FROM fit_loose')).length }; } };
}
/** What a service's list says of a ride. */
export const says = (ref: string, start: number, o: { title?: string; secs?: number; updated?: string; data?: object; detail?: object; links?: string[] } = {}) => ({ type: 'activity', ref, title: o.title ?? 'Morning Ride', starts: iso(start), ends: iso(start + (o.secs ?? 1800) * 1000), updated: o.updated ?? 'a', readonly: true, links: o.links ?? [], data: { sport: 'ride', planned: false, done: true, minutes: Math.round((o.secs ?? 1800) / 60), distance: 14400, ...o.data }, ...(o.detail ? { detail: o.detail } : {}) });
export const rideId = (start: number, whose = 'acc_ada') => `itm_ride-${start}-${createHash('sha256').update(whose).digest('hex').slice(0, 12)}`;
export const byHand = (start: number, title = 'Out with Tom', data: object = {}): NewItem => ({ type: 'activity', title, starts: iso(start), ends: iso(start + HOUR), data: { sport: 'ride', planned: false, done: true, minutes: 60, ...data } }) as NewItem;
