// A world for the status page to look at and write to: InFlite, what it relies on, the browsers' notification services and the post, each
// of which can be broken; and a clock that goes a minute at a time, as the crontab does.
import { join } from 'node:path';
import type { StatusPart } from '@inflite/contract'; import { testDb } from '@inflite/server/testing.ts'; import { browser } from '../../live/test/stand.ts';
import { MIN, type Env } from '../src/env.ts'; import { partOf } from '../src/list.ts'; import { tick } from '../src/look.ts'; import type { World } from '../src/out.ts'; import { incidentsSince, type Incident } from '../src/save.ts'; import { lockSub, type Browser } from '../src/subs.ts'; import type { Told } from '../src/tell.ts';

export const NOW = Date.parse('2027-03-14T14:00:00Z'), PUSH = 'https://fcm.googleapis.com/fcm/send/';
const pair = await browser(), html = { 'content-type': 'text/html; charset=utf-8' };
/** A browser of that name. They all have the same keys, so that a test can read what any of them was sent. */
export const named = (name: string): Browser => ({ endpoint: PUSH + name, keys: pair.sub.keys });
export type Answer = Response | 'silent' | number;
export interface Mail { to: string; subject: string; text: string; html: string }
export function world(at = NOW) {
  let now = at; const down = new Set<StatusPart>(), slow = new Set<StatusPart>(), asked: { url: string; init: RequestInit }[] = [], pushed: { to: string; note: Told }[] = [], mails: Mail[] = [];
  const env = { DB: testDb(join(import.meta.dirname, '../migrations')), KEEP_KEY: 'k'.repeat(40), WATCHES: 'https://2.inflite.ai', OWN: 'https://status2.inflite.ai', FROM: 'status@me.example', OWNER_EMAIL: 'ada@home.example', EMAIL: { async send(m: Mail) { if (h.post) throw Object.assign(new Error('no'), { code: h.post }); mails.push(m); } } } as unknown as Env, db = env.DB;
  const hosts = new Map((['x-weather', 'x-prices', 'x-google', 'x-microsoft', 'x-icloud', 'x-strava', 'x-garmin', 'x-wahoo', 'x-push'] as const).flatMap((p) => { const { how } = partOf(p); return how.by === 'asking' ? how.all.map((a) => [new URL(a.url).hostname, p] as const) : []; }));
  const state = (p: StatusPart) => down.has(p) ? 'down' : slow.has(p) ? 'slow' : 'ok', took = (ms: number) => { now += ms; };
  /** what's at an address when nothing's broken but what's in `down` and `slow` */
  const usual = (url: string): Response => {
    const u = new URL(url), out = hosts.get(u.hostname); if (out) { if (down.has(out)) return new Response('', { status: 503 }); return out === 'x-weather' || out === 'x-prices' ? Response.json({ hourly: {}, chart: {} }) : Response.json({ message: 'Sign in' }, { status: 401 }); }
    if (u.pathname === '/') return down.has('open') ? new Response('', { status: 500 }) : new Response('<!doctype html><script type="module" src="/a/app.js"></script>', { headers: html }); if (u.pathname === '/sw.js') return new Response('const VERSION = "0a1b2c";');
    if (u.pathname === '/v2/signin/start') return down.has('signin') ? new Response('', { status: 500 }) : Response.json({ id: 'x', options: {} }); if (u.pathname === '/v2/health') return Response.json({ at: '2027-03-14T14:00:00Z', version: h.version, parts: (['signin', 'day', 'mail', 'chat', 'live', 'routes', 'jobs'] as const).map((id) => ({ id, state: state(id) })) }); throw new Error(`nobody’s at ${url}`);
  };
  const h = {
    env, db, down, slow, asked, pushed, mails, version: '2.2.1',
    /** what Cloudflare says of an email it won't send */ post: null as string | null,
    /** an answer of its own for an address, or undefined for the usual one */ answer: (_url: string): Answer | undefined => undefined,
    /** what a browser's notification service answers, by the browser's name. 'silent' takes its three seconds, a sixth of them each, as six wait at once */ push: (_name: string): Answer => 201,
    now: () => now, set(t: number) { now = t; }, took,
    async tick() { await tick(env, now, w); },
    /** Lets so many minutes go by, looking at the start of each. */
    async pass(minutes: number) { for (let i = 0; i < minutes; i++) { now = (Math.floor(now / MIN) + 1) * MIN; const began = now; await h.tick(); now = Math.max(began, Math.min(now, began + MIN - 1)); } },
    incidents: (): Promise<Incident[]> => incidentsSince(db, 0), count: async (table: string) => (await db.prepare(`SELECT count(*) AS n FROM ${table}`).first<number>('n'))!,
    /** A browser that's already signed up. worked: when it last took one, or null for never */
    async sub(name: string, o: { parts?: StatusPart[]; own?: boolean; worked?: number | null; made?: number; works?: boolean } = {}) { const r = await lockSub(env, named(name)); await db.prepare('INSERT INTO subs (hash, sub, parts, works, own, made, worked) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(r.hash, r.sub, JSON.stringify(o.parts ?? []), Number(o.works ?? true), Number(!!o.own), o.made ?? NOW - MIN, o.worked === undefined ? NOW - MIN : o.worked).run(); return r.hash; },
    /** What this browser's been sent, oldest first. */
    told: (name: string) => pushed.filter((p) => p.to === name).map((p) => p.note),
  };
  const w: World = { now: () => now, async get(url, init) {
    if (url.startsWith(PUSH)) { const name = url.slice(PUSH.length), a = h.push(name); if (a === 'silent') { now += 500; throw new Error('gave up'); } const r = typeof a === 'number' ? new Response(null, { status: a }) : a; now += 5; if (r.ok) pushed.push({ to: name, note: await pair.read(init.body as Uint8Array<ArrayBuffer>) as Told }); return r; }
    asked.push({ url, init }); const a = h.answer(url); if (a === 'silent') return new Promise(() => {}); return typeof a === 'number' ? new Response('', { status: a }) : a ?? usual(url);
  } };
  return { ...h, h, w };
}
