// What's at the status page's address: its own table and its pages, and nothing that's for the services. A page is drawn and sent whole, and
// a change is checked here before anything else is: that it's from a page of this address's, how often, and that it's what the table says.
import { Refused, statusOf, statusRoutes, StatusPart } from '@inflite/contract';
import { newId } from '@inflite/server';
import { broke, type Env } from './env.ts';
import { lastDays, spanOf } from './days.ts';
import { feed, SINCE } from './feed.ts';
import { shown } from './list.ts';
import { nowOf, soon, story } from './now.ts';
import * as side from './owner.ts';
import type { Made, Owner, Seen } from './page.tsx';
import { incidentOf, incidentsSince, looksAt, partsIn, versionsIn, works } from './save.ts';
import { keyOf, stop, take } from './subs.ts';

/** What ./owner.ts gives: an answer to anything under /owner, or null when there's no such thing, and whether whoever's asking is signed in as the owner. */
export interface OwnerSide { owner(r: Request, env: Env, ctx: Pick<ExecutionContext, 'waitUntil'>): Promise<Response | null>; signedIn(r: Request, env: Env): Promise<boolean> }
const theirs: Partial<OwnerSide> & { inside: unknown } = side;

/* ---- what's sent ---- */
const TIGHT = "default-src 'none'; frame-ancestors 'none'", SAFE = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'strict-transport-security': 'max-age=31536000', 'x-frame-options': 'DENY', 'cross-origin-opener-policy': 'same-origin', 'cache-control': 'no-store', 'content-security-policy': TIGHT };
/** (the parts say how large something's drawn on the thing itself, so that much of a style may be there; a stylesheet or a script only from here) */
const PAGE = { 'content-type': 'text/html; charset=utf-8', 'permissions-policy': 'publickey-credentials-get=(self), camera=(), microphone=(), geolocation=()', 'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" };
const json = (x: unknown, status = 200, more: HeadersInit = {}) => new Response(JSON.stringify(x), { status, headers: { ...SAFE, 'content-type': 'application/json; charset=utf-8', ...more } });
const ANYONE = { 'access-control-allow-origin': '*' };

/* ---- its files ---- */
/** Those tools/build-status.mjs made. (One that's named by what's in it never changes; the worker always has to be asked for again) */
const FILE = /^\/[\w-]+\.(js|css|png|svg|webmanifest|txt)$/;
async function file(r: Request, env: Env, at: string): Promise<Response> {
  const got = await env.ASSETS.fetch(new Request(new URL(at, r.url), { method: r.method, headers: r.headers })); if (got.status !== 200 && got.status !== 304) return none();
  const out = new Response(got.body, got); for (const [k, v] of Object.entries(SAFE)) out.headers.set(k, v);
  out.headers.set('cache-control', /-[A-Z2-7]{8}\.\w+$/.test(at) ? 'public, max-age=31536000, immutable' : at === '/sw.js' ? 'no-cache' : 'public, max-age=3600');
  // (the worker is under its own: it asks for pages, and for the picture beside a notification)
  if (at.endsWith('.js')) out.headers.set('content-security-policy', "default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self'; frame-ancestors 'none'"); return out;
}
const names = new WeakMap<object, Made>();
/** What they're called. A page without them can still be read, so not finding out is no reason not to send one. */
async function made(env: Env): Promise<Made> {
  if (!env.ASSETS) return {}; let is = names.get(env.ASSETS); if (is) return is;
  try { const r = await env.ASSETS.fetch(new Request('https://assets/made.json')); if (!r.ok) throw new Error(`made.json: ${r.status}`); is = await r.json() as Made; names.set(env.ASSETS, is); return is; } catch (e) { broke('files', e); return {}; }
}

/* ---- how often, and from where ---- */
/** Where a request is from, for limits. One IPv6 home is a /64. (As the front door has it: services/web/src/guard.ts) */
export function addressOf(r: Request): string {
  const ip = r.headers.get('cf-connecting-ip') ?? 'local'; if (!ip.includes(':')) return ip;
  const [a = '', b] = ip.split('::'), head = a.split(':').filter(Boolean), tail = b?.split(':').filter(Boolean) ?? []; return [...head, ...Array<string>(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail].slice(0, 4).join(':');
}
/** RATE counts to 60 a minute, so what may be asked `most` times counts for that many of them each time. It isn't there to be relied on: when it can't count, everyone may. */
async function under(env: Env, key: string, most: number): Promise<void> {
  const each = Math.ceil(60 / most), all = env.RATE ? await Promise.all(Array.from({ length: each }, () => env.RATE!.limit({ key }))).catch(() => []) : []; if (all.some((x) => !x.success)) throw new Refused('slow_down', undefined, { retry: 60 });
}
const LONGEST = 20_000;
async function bodyOf(r: Request): Promise<unknown> {
  if (!/^application\/json\b/i.test(r.headers.get('content-type') ?? '')) throw new Refused('bad_request'); if (Number(r.headers.get('content-length') ?? 0) > LONGEST) throw new Refused('too_big');
  const all: Uint8Array[] = []; let n = 0; if (r.body) for await (const x of r.body as unknown as AsyncIterable<Uint8Array>) { n += x.length; if (n > LONGEST) throw new Refused('too_big'); all.push(x); }
  const whole = new Uint8Array(n); let at = 0; for (const x of all) { whole.set(x, at); at += x.length; } try { return JSON.parse(new TextDecoder().decode(whole)); } catch { throw new Refused('bad_request'); }
}
/** (a page that can't tell whether it's the owner's is anyone's) */
const seated = async (r: Request, env: Env) => !!r.headers.get('cookie')?.includes('__Host-status=') && !!theirs.signedIn && await soon(theirs.signedIn(r, env)).catch((e: unknown) => { broke('seat', e); return false; });
const none = () => new Response('There’s nothing at that address.\n', { status: 404, headers: { ...SAFE, 'content-type': 'text/plain; charset=utf-8' } });

/* ---- being told, and stopping ---- */
const refused = (where: string, e: unknown) => { const f = e instanceof Refused ? e : (broke(where, e), new Refused('broken')); return json({ error: { code: f.code, message: f.message, ...f.extra, request: newId('req') } }, statusOf(f.code)); };
type Shape<T> = { safeParse(x: unknown): { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[] }[] } } };
async function given<T>(r: Request, s: Shape<T>): Promise<T> { const got = s.safeParse(await bodyOf(r)); if (!got.success) throw new Refused('bad_request', undefined, { field: got.error.issues[0]?.path.join('.') }); return got.data; }
async function sub(r: Request, env: Env, now: number): Promise<Response> {
  const name = r.method === 'PUT' ? 'sub' : 'unsub';
  try {
    if (!env.ORIGINS.split(',').some((o) => o.trim() === r.headers.get('origin'))) throw new Refused('not_allowed'); await under(env, `${name}:${addressOf(r)}`, statusRoutes[name].limit);
    if (name === 'unsub') await stop(env, (await given(r, statusRoutes.unsub.body)).endpoint); else { const { parts, works, ...browser } = await given(r, statusRoutes.sub.body); await take(env, browser, { parts, works }, r.headers.get('cf-connecting-ip') ?? 'local', now); }
    return json({ ok: true });
  } catch (e) { return refused(name, e); }
}
/** Theirs, with what every answer from here has. */
async function owners(r: Request, env: Env, ctx: Pick<ExecutionContext, 'waitUntil'>): Promise<Response> {
  try { const got = await theirs.owner?.(r, env, ctx); if (!got) return none(); const out = new Response(got.body, got); for (const [k, v] of Object.entries(SAFE)) out.headers.set(k, v); return out; } catch (e) { return refused('owner', e); }
}

/* ---- the pages ---- */
/** What only the owner's page has: who'd be told, and what their email hasn't been. */
async function ownerOf(db: D1Database): Promise<Owner> {
  const [subs, own, late] = await db.batch([db.prepare('SELECT parts, works, count(*) AS n FROM subs WHERE own = 0 GROUP BY parts, works'), db.prepare('SELECT count(*) AS n FROM subs WHERE own = 1'), db.prepare("SELECT note, tries FROM tell WHERE way = 'email' AND tries > 0 ORDER BY next LIMIT 3")]) as [D1Result<{ parts: string; works: number; n: number }>, D1Result<{ n: number }>, D1Result<{ note: string; tries: number }>];
  return { subs: subs.results.map((x) => ({ parts: partsIn(x.parts), works: !!x.works, n: x.n })), own: own.results[0]?.n ?? 0, late: late.results.map((x) => ({ title: (JSON.parse(x.note) as { title: string }).title, tries: x.tries })) };
}
/** (what draws them is only taken in here, so that the rest of this runs where there's nothing that reads a .tsx) */
async function page(r: Request, env: Env, at: string, now: number, hold: (p: Promise<unknown>) => void): Promise<{ status: number; body: string }> {
  const draw = await import('./page.tsx'), [files, sat] = await Promise.all([made(env), seated(r, env)]), owner = sat ? await ownerOf(env.DB).catch((e: unknown) => { broke('owner', e); return { subs: [], own: 0, late: [] }; }) : null, seen: Seen = { env, made: files, owner };
  const lost = (status: number, title: string, detail: string) => ({ status, body: draw.nothing(seen, now, title, detail) }), gone = () => lost(404, 'There’s nothing here', 'The address may be wrong, or what was here is no longer kept.'), unread = () => lost(503, 'This can’t be shown just now', 'What’s kept can’t be read. How InFlite is now can still be looked at.');
  if (at === '/') return { status: 200, body: draw.front(await story(env, now, hold), seen) };
  // (kept on the device for an address that hasn't been opened there: client/sw.ts)
  if (at === '/offline') return lost(200, 'Nothing’s kept of this page', 'It hasn’t been opened on this device before.');
  let steps: string[]; try { steps = at.split('/').map(decodeURIComponent); } catch { return gone(); } const [, first = '', second, ...more] = steps; if (more.length) return gone();
  if (first === 'i' && second) { let x; try { x = await incidentOf(env.DB, second); } catch (e) { broke('incident', e); return unread(); } if (!x) return gone(); const { incident } = await import('./incident.tsx'); return { status: 200, body: incident(x, now, seen, { parts: shown.map(({ id, name }) => ({ id, name })), on: [draw.brief(x)], works: [], ...(owner && { owner: { subs: owner.subs, own: owner.own } }) }) }; }
  const p = shown.find((x) => x.id === StatusPart.safeParse(first).data); if (!p) return gone(); const s = await story(env, now, hold), looks = (from: number, to: number) => looksAt(env.DB, p.id, from, to).catch((e: unknown) => { broke('looks', e); return []; });
  if (second === undefined) { const { part } = await import('./part.tsx'); return { status: 200, body: part(s, p, s.days ? await looks(now - 25 * 36e5, now + 1) : [], seen) }; }
  if (!/^\d{4}-\d\d-\d\d$/.test(second) || !lastDays(now).includes(second)) return gone(); if (!s.days) return unread();
  const { day } = await import('./day.tsx'), { from, to } = spanOf(second), old = second < lastDays(now, 3)[0]!, [some, versions] = await Promise.all([old ? [] : looks(from, to), versionsIn(env.DB, from, to)]); return { status: 200, body: day(s, p, second, some, versions, seen) };
}

export async function answer(r: Request, env: Env, ctx: Pick<ExecutionContext, 'waitUntil'>, now = Date.now()): Promise<Response> {
  const u = new URL(r.url), at = u.pathname.length > 1 ? u.pathname.replace(/\/$/, '') : '/', read = r.method === 'GET' || r.method === 'HEAD', hold = (p: Promise<unknown>) => ctx.waitUntil(p), bare = (x: Response) => r.method === 'HEAD' ? new Response(null, x) : x;
  if (read && FILE.test(at)) return env.ASSETS ? bare(await file(r, env, at)) : none();
  if (!read) return at === '/sub' && (r.method === 'PUT' || r.method === 'DELETE') ? sub(r, env, now) : at === '/owner' || at.startsWith('/owner/') ? owners(r, env, ctx) : none();
  const is = (['now', 'feed', 'key'] as const).find((n) => statusRoutes[n].path === at);
  try { await under(env, `all:${addressOf(r)}`, 60); } catch { return new Response('That’s a lot of looks from here. Wait a minute, then try again.\n', { status: 429, headers: { ...SAFE, 'content-type': 'text/plain; charset=utf-8', 'retry-after': '60' } }); }
  try {
    if (is === 'now') return bare(json(nowOf(env, await story(env, now, hold)), 200, ANYONE)); if (is === 'key') return bare(json({ key: await keyOf(env) }));
    if (is === 'feed') { const [all, planned] = await Promise.all([incidentsSince(env.DB, now - SINCE), works(env.DB, now)]); return bare(new Response(feed(env, all, planned, now), { headers: { ...SAFE, 'content-type': 'application/atom+xml; charset=utf-8', 'cache-control': 'public, max-age=60' } })); }
    // (once it has two addresses, a page is only ever read at the one that's its own. What a program asks for is answered at either)
    if (u.origin !== env.OWN && env.ORIGINS.split(',').some((o) => o.trim() === u.origin)) return new Response(null, { status: 302, headers: { ...SAFE, location: env.OWN + u.pathname } });
    const { status, body } = await page(r, env, at, now, hold); return bare(new Response(body, { status, headers: { ...SAFE, ...PAGE } }));
  } catch (e) { broke(is ?? 'page', e); return bare(is ? refused(is, new Refused('broken')) : new Response('This page can’t be shown just now. Try again in a minute.\n', { status: 500, headers: { ...SAFE, 'content-type': 'text/plain; charset=utf-8' } })); }
}
