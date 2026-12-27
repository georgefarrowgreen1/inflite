// The first generation's own screens inside this one: Fitness's training, Money's holdings, the Weather radar and
// Chat, whose files and data have to be on this origin. Only what's listed here goes through. Gen 1 is asked as the person by
// the session identity keeps for them: neither its cookie nor this site's ever crosses, in either direction.
import { Refused, type Actor } from '@inflite/contract';
import { b64u, gen1Fetch, type Gen1Host } from '@inflite/server';
import { itself, send, within } from './calls.ts';
import type { World } from './env.ts';
import { limitTo, readUpTo } from './guard.ts';
import { policyOf } from './headers.ts';
import { file as ours } from './pages.ts';

/* ---- files ---- */
const APPS: Record<string, { host: Gen1Host; under: string }> = { fitness: { host: 'fitness', under: '/' }, markets: { host: 'markets', under: '/' }, weather: { host: 'weather', under: '/' }, chats: { host: 'chat', under: '/_hub/' } };
const FILE = /^\/(fitness|markets|weather|chats)\/((?:roof|vendor|routes|workspace)\/)?([\w-][\w.-]{0,79}\.(js|mjs|css|json|svg|png|jpg|webp|woff2))$/;
/** Its own offline worker would take over this site; its pages are not this site's pages. */
const NEVER = /(^|\/)(sw|service-worker|handover)\.js$/;
const TYPES: Record<string, RegExp> = { js: /^(text|application)\/javascript\b/i, mjs: /^(text|application)\/javascript\b/i, css: /^text\/css\b/i, json: /^application\/json\b/i, svg: /^image\/svg\+xml\b/i, png: /^image\/png\b/i, jpg: /^image\/jpeg\b/i, webp: /^image\/webp\b/i, woff2: /^font\/woff2\b/i };
const VERSION = /^\/(fitness|markets|weather|chats)\/version$/;

/* ---- data ---- */
const list = (s: string) => new Set(s.trim().split(/\s*\n\s*/).flatMap((l) => { const [m, ...p] = l.split(/\s+/); return p.map((x) => `${m} ${x}`); }));
/** Not here on purpose: signing in and out, keys and passkeys (identity's), push (one subscription a device, Gen 2's), and what Gen 1's own machines call. */
const DATA: Record<string, { host: Gen1Host; most: number; open?: boolean; routes: Set<string> }> = {
  pigeon: { host: 'chat', most: 9 << 20, routes: list(`
    GET sync me pins friend-status messages mutuals wx-plan route-plan photo/:id avatar/:id group-messages group-photo/:id gif-search gif/:id birds feathers flight-log loft news passport skies tracker wind-grid together my-card
    POST resume pins friends friends-respond block messages read way recall stopover-note groups group-add group-leave group-mute group-name group-vanish group-messages group-read group-recall react pulse vanish wave cheer group-cheer birds bird-name bird-retire bird-wear feathers-buy card-now fit-offer fit-share share-rank time-offer
    PATCH me
    DELETE friends block react`) },
  fitness: { host: 'fitness', most: (25 << 20) + (128 << 10), routes: list(`
    GET me me/older me/photo weather social/photo rhythm2 routes/plan routes/departures astra-road astra-setup acts/:id acts/:id/review garmin garmin/new/:id strava strava/new/:id strava/up/:id health time-trial/model time-trial/simulation.js time-trial/comparison.js
    POST acts today offers/:id social rhythm2/prescriptions rhythm2/feedback routes/places routes/generate astra astra-road astra-setup ride-weather ride-world garmin garmin/fetch garmin/all strava/connect strava/fetch strava/all strava/up/:id health/key time-trial/library time-trial/wind
    PUT me acts/:id acts/:id/review routes/plan time reviewed-time
    PATCH acts/:id
    DELETE acts/:id routes/plan time garmin garmin/new/:id strava strava/new/:id health`) },
  markets: { host: 'markets', most: 64 << 10, routes: list(`
    GET me quotes chart years news search story pic cash buys divs paid income alerts
    PUT cash holding order wrap isa alert
    POST buy
    DELETE cash holding buy`) },
  weather: { host: 'weather', most: 64 << 10, open: true, routes: list(`
    GET me where obs warnings
    PUT me`) },
};
const STATUS = new Set(['/api/status', '/api/status/day', '/api/status-banner']);
const ID = /^[\w.-]{1,120}$/;
const allowed = (routes: Set<string>, method: string, parts: string[]) => {
  if (routes.has(`${method} ${parts.join('/')}`)) return true;
  return parts.some((p, i) => i > 0 && ID.test(p) && !/^\.+$/.test(p) && routes.has(`${method} ${parts.map((x, j) => j === i ? ':id' : x).join('/')}`));
};

/** The same place whether it's asked for as Gen 1's modules write it or under /gen1. */
const plain = (path: string) => path.startsWith('/gen1/') ? path.slice(5) : path;
export const isGen1 = (path: string) => { const p = plain(path); return path.startsWith('/gen1/') || p.startsWith('/api/') || FILE.test(p) || VERSION.test(p); };
export const isGen1Data = (path: string) => plain(path).startsWith('/api/');

/** Where the person is, for Gen 1's limits and its weather: believed only with the key. */
function hub(w: World, cf: Record<string, unknown> | undefined): Record<string, string> {
  if (!w.env.HUB_KEY) return {};
  const geo = Object.fromEntries(['country', 'region', 'city', 'latitude', 'longitude', 'timezone'].flatMap((k) => { const v = cf?.[k]; return typeof v === 'string' || typeof v === 'number' ? [[k, v]] : []; }));
  return { 'x-hub-key': w.env.HUB_KEY, 'x-hub-ip': w.ip, 'x-hub-geo': b64u(new TextEncoder().encode(JSON.stringify(geo))) };
}
const drop = (r: Response) => { r.body?.cancel().catch(() => {}); };
/** Gen 1's screens read Gen 1's shape of error. */
const said = (status: number, error: string, field?: string) => Response.json({ error, ...(field ? { field } : {}) }, { status });

/** Whether whoever runs InFlite has stopped using the older one, and until when that's believed. A page asks for many files at once, so it's asked for once a minute. */
const KEPT = 60e3, stopped = new WeakMap<World['env'], { till: number; is: boolean }>();
async function shut(w: World): Promise<boolean> {
  const had = stopped.get(w.env); if (had && Date.now() < had.till) return had.is;
  // (while identity can't say, it's as it last was, or in use, as it is until somebody says otherwise)
  const is = await within(send(w, 'identity.older', itself('acc_inflite')), 3000).then((r) => r.first?.join === 'shut', () => had?.is ?? false); stopped.set(w.env, { till: Date.now() + KEPT, is }); return is;
}

async function file(w: World, r: Request, path: string, search: string): Promise<Response> {
  if (await shut(w)) return said(404, 'Not found.');
  const v = VERSION.exec(path), m = v ?? FILE.exec(path)!, app = APPS[m[1]!]!, name = v ? 'version' : `${m[2] ?? ''}${m[3]}`, type = v ? TYPES.json! : TYPES[m[4]!]!;
  const headers: Record<string, string> = { accept: '*/*', 'sec-fetch-site': 'same-origin', ...hub(w, undefined) }; const had = r.headers.get('if-none-match'); if (had && had.length < 300) headers['if-none-match'] = had;
  const a = await gen1Fetch(w.env, null, app.host, `${app.under}${name}${/^\?[\w.=&-]{1,100}$/.test(search) ? search : ''}`, { headers }, 20000);
  const out = new Headers(); for (const k of ['etag', 'last-modified']) { const x = a.headers.get(k); if (x) out.set(k, x); }
  const keep = a.headers.get('cache-control') ?? ''; out.set('cache-control', !v && /\bimmutable\b/.test(keep) && search ? keep : 'no-cache');
  if (a.status === 304) { drop(a); return new Response(null, { status: 304, headers: out }); }
  if (a.status !== 200 || !type.test(a.headers.get('content-type') ?? '')) { drop(a); if (a.status >= 500) throw new Refused('source_down'); return said(404, 'Not found.'); }
  out.set('content-type', a.headers.get('content-type')!);
  const p = policyOf(path); if (p) out.set('content-security-policy', p); if (name.endsWith('.svg')) out.set('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox; frame-ancestors 'none'");
  return new Response(a.body, { headers: out });
}

async function data(w: World, r: Request, path: string, search: string, a: Actor | null): Promise<Response> {
  const method = r.method === 'HEAD' ? 'GET' : r.method;
  if (STATUS.has(path)) { if (method !== 'GET') return said(404, 'Not found.'); return clean(await gen1Fetch(w.env, null, 'weather', path + search, { headers: hub(w, undefined) }), false); }
  let parts: string[]; try { parts = path.slice(5).split('/').map(decodeURIComponent); } catch { return said(404, 'Not found.'); }
  const app = DATA[parts.shift()!]; if (!app || !allowed(app.routes, method, parts)) return said(404, 'Not found.');
  // (a token or an outside app has the contract; this is only for someone at the app)
  const who = a?.via === 'session' ? a : null, asks = who?.gen1 ? who : null;
  if (!asks && !(app.open && method === 'GET') || app.host === 'chat' && !asks?.gen1?.bearer) return said(401, 'Not signed in.', 'session');
  await limitTo(w.env, 'gen1', who?.account ?? w.ip, 600);
  const headers: Record<string, string> = { 'sec-fetch-site': 'same-origin', ...hub(w, (r as { cf?: Record<string, unknown> }).cf) };
  for (const k of ['content-type', 'accept', 'if-none-match', 'range', 'user-agent', 'x-inflite-route-owner']) { const v = r.headers.get(k); if (v && v.length < 500) headers[k] = v; }
  const body = method === 'GET' ? undefined : await readUpTo(r, app.most);
  // (finding a loop takes up to 75 seconds)
  const res = await gen1Fetch(w.env, asks, app.host, `/api/${path.split('/')[2]}/${parts.map(encodeURIComponent).join('/')}${search}`, { method, headers, body: body?.length ? body : undefined }, path === '/api/fitness/routes/generate' ? 85000 : 30000);
  return clean(res, true);
}
/** Only what a page needs of Gen 1's answer. Its cookies, its CORS and its word on this site's storage stay there. */
function clean(a: Response, own: boolean): Response {
  if (a.status >= 300 && a.status < 400 && a.status !== 304) { drop(a); return said(502, 'That app isn’t answering properly. Try again in a moment.'); }
  const out = new Headers(); for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'content-disposition', 'etag', 'last-modified', 'retry-after']) { const v = a.headers.get(k); if (v) out.set(k, v); }
  if (/^text\/html\b/i.test(out.get('content-type') ?? '')) { drop(a); return said(502, 'That app isn’t answering properly. Try again in a moment.'); }
  out.set('cache-control', own ? 'private, no-store' : 'public, max-age=30');
  return new Response(a.status === 304 ? null : a.body, { status: a.status, headers: out });
}

export async function gen1(w: World, r: Request, a: Actor | null): Promise<Response> {
  const u = new URL(r.url), path = plain(u.pathname);
  if (path.startsWith('/api/')) return data(w, r, path, u.search, a);
  if (r.method !== 'GET' && r.method !== 'HEAD' || !(FILE.test(path) || VERSION.test(path)) || NEVER.test(path)) return said(404, 'Not found.');
  // (Chat's client was put beside the app when it was built, so it's the one the app was tried with)
  return path.startsWith('/chats/') && FILE.test(path) && await ours(w, r, path) || file(w, r, path, u.search);
}
