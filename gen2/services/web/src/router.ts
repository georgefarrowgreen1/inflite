// The one way in. Every request is one of: a route in the contract, an outside app signing in, an assistant, one of the
// first generation's screens, or the app itself.
import { Refused, statusOf, type Actor, type RouteName } from '@inflite/contract';
import { newId, readJson } from '@inflite/server';
import { across, acrossBytes } from './across.ts';
import { allow, appActor, challenge, isOAuth, oauth, resourcesOf, used, type OAuth } from './apps.ts';
import { jobs } from './jobs.ts';
import { sees } from './sees.ts';
import { checkIn, checkOut, ours, perform, refusal, refused, say, send, sendRaw, takeAfter, within } from './calls.ts';
import { owner } from './checkup.ts';
import type { Env, Input, Special, World } from './env.ts';
import { gen1, isGen1, isGen1Data } from './gen1.ts';
import { SESSION, SOCKETS, addressOf, bearerOf, cookieOf, counted, fromOutside, gate, itsOwn, limitAll, limitRoute, limitTo, mostOf, ownPage, ownSocket, readUpTo, specOf, staying, streamUpTo } from './guard.ts';
import { did } from './did.ts';
import { finish } from './headers.ts';
import { health } from './health.ts';
import { about } from './lean.ts';
import { mcp } from './mcp.ts';
import { aloneAt, old, oursOf } from './old.ts';
import { openapi, served } from './openapi.ts';
import { run } from './owner.ts';
import { handing } from './owners.ts';
import { PASSKEY_HOST, page, passkeyHost } from './pages.ts';
/** What there is to call, by the address it's asked at: made once, as anyone may ask as often as they like. */
const described = new Map<string, string>();

/* ---- the table ---- */
interface Way { name: RouteName; method: string; parts: string[] }
const isBlank = (p: string) => p.startsWith('{');
/** Written-out parts are tried before blanks, so /access/not-me is never someone's id. */
const ways: Way[] = served.map(([name, r]) => ({ name, method: r.method as string, parts: r.path.split('/').slice(1) })).sort((a, b) => a.parts.filter(isBlank).length - b.parts.filter(isBlank).length);
export function find(method: string, path: string): { name: RouteName; params: Record<string, string> } | null {
  const parts = path.split('/').slice(1), m = method === 'HEAD' ? 'GET' : method;
  for (const x of ways) {
    if (x.method !== m || x.parts.length !== parts.length || !x.parts.every((p, i) => isBlank(p) ? parts[i] !== '' : p === parts[i])) continue;
    try { return { name: x.name, params: Object.fromEntries(x.parts.flatMap((p, i) => isBlank(p) ? [[p.slice(1, -1), decodeURIComponent(parts[i]!)]] : [])) }; } catch { throw new Refused('bad_request', 'That address isn’t right.'); }
  }
  return null;
}

/* ---- who ---- */
async function whoIs(w: World, r: Request, resources: string[]): Promise<Actor | null> {
  // (a key stands alone: a request that has one is never also someone's session)
  if (r.headers.has('authorization')) {
    const t = bearerOf(r); if (!t) throw new Refused('signed_out', 'That key isn’t right.');
    const a = t.split(':').length === 3 ? await appActor(w, t, resources) : t.startsWith('if2_') ? (await send(w, 'actor.resolve', null, { body: { token: t } })).actor : null;
    if (!a || a.via !== 'token' && a.via !== 'app') throw new Refused('signed_out', 'That key has ended, or was never right.'); return a;
  }
  return bySession(w, r);
}
async function bySession(w: World, r: Request): Promise<Actor | null> {
  const cookie = cookieOf(r, SESSION); if (!cookie || cookie.length > 400) return null;
  const got = await send(w, 'actor.resolve', null, { body: { cookie } }); w.cookies.push(...ours(got.cookie ?? [])); return got.actor;
}

/* ---- a route ---- */
function queryOf(u: URL): Record<string, string> {
  const q: Record<string, string> = {}; for (const [k, v] of u.searchParams) { if (Object.hasOwn(q, k)) throw new Refused('bad_request', undefined, { field: k }); q[k] = v; } return q;
}
async function bodyOf(r: Request, n: RouteName): Promise<unknown> {
  if (!specOf(n).body || r.method === 'GET' || r.method === 'HEAD') return undefined;
  const b = await readUpTo(r, mostOf(n)); if (!b.length) return undefined;
  if (!/^application\/json\s*(;|$)/i.test(r.headers.get('content-type') ?? '')) throw new Refused('bad_request', 'Send that as JSON.');
  try { return readJson(new TextDecoder('utf-8', { fatal: true }).decode(b)); } catch { throw new Refused('bad_request', 'That isn’t JSON.'); }
}
const PASS = ['content-type', 'content-length', 'range', 'if-none-match', 'if-range'], SHOW = ['content-type', 'content-length', 'content-disposition', 'content-range', 'accept-ranges', 'etag', 'last-modified', 'cache-control', 'content-security-policy', 'location', 'retry-after', 'content-language'];
async function bytes(w: World, r: Request, n: RouteName, a: Actor | null, given: Input): Promise<Response> {
  const spec = specOf(n), live = SOCKETS.has(n), h = new Headers(); for (const k of live ? ['upgrade', 'sec-websocket-protocol', 'sec-websocket-key', 'sec-websocket-version'] : fromOutside(n) ? [...PASS, 'authorization', 'x-signature'] : PASS) { const v = r.headers.get(k); if (v !== null) h.set(k, v); }
  const input = checkIn(n, given); await limitRoute(w, n, a, input.params);
  if (n === 'file.part' && r.headers.get('content-length') === null) throw new Refused('bad_request', 'Say how long that part is.');
  const go = (as: Actor | null) => sendRaw(w, n, as, input, { method: r.method === 'HEAD' ? 'GET' : r.method, headers: h, body: spec.raw === 'in' ? streamUpTo(r, mostOf(n)) : null });
  const own = acrossBytes[n] as ((w: World, a: Actor | null, i: Input, go: (as: Actor | null) => Promise<Response>) => Promise<Response>) | undefined, res = own ? await own(w, a, input, go) : await go(a);
  if (res.status === 101) return res;
  const cookies = ours(res.headers.getSetCookie()), out = new Headers(res.headers); takeAfter(w, out); w.cookies.push(...cookies);
  for (const k of [...out.keys()]) if (!SHOW.includes(k)) out.delete(k);
  // (one that's opened by itself, not by a page of ours, isn't kept by the browser: Back would show it with no connection, whoever's there by then and however long it's been)
  if (r.headers.get('sec-fetch-mode') === 'navigate') out.set('cache-control', 'private, no-store');
  const to = out.get('location'); if (to && !/^\/(?![/\\])/.test(to) && !to.startsWith(`${w.own}/`)) { say('sent somewhere else', { request: w.request, route: n }); throw new Refused('broken'); }
  if (spec.raw === 'in' && res.ok) return Response.json(checkOut(w, n, await res.json()), { status: res.status });
  return new Response(res.body, { status: res.status, headers: out });
}
async function route(w: World, r: Request, u: URL): Promise<Response> {
  const found = find(r.method, u.pathname); if (!found) throw new Refused('not_found', 'There’s nothing at that address.');
  const { name, params } = found, spec = specOf(name), out = fromOutside(name), key = r.headers.get('idempotency-key');
  if (SOCKETS.has(name)) ownSocket(r, w.own); else if (!out && !r.headers.has('authorization')) ownPage(r, w.own, name === 'connections.back');
  if (key !== null) { if (!/^[\w.:-]{8,100}$/.test(key)) throw new Refused('bad_request', 'That key isn’t right.', { field: 'Idempotency-Key' }); w.key = key; }
  const a = out ? null : await whoIs(w, r, [resourcesOf(w.own).api, resourcesOf(w.own).mcp]);
  // (refused before a body is read: nobody signed out gets to send megabytes)
  itsOwn(r, name, a); gate(name, a);
  const input: Input = { params, query: queryOf(u), body: undefined };
  if (spec.raw && !w.special[name]) { const x = await bytes(w, r, name, a, input); if (x.status < 400) try { await used(w, a, name); } catch (e) { x.body?.cancel().catch(() => {}); throw e; } return x; }
  input.body = await bodyOf(r, name);
  // (a Worker stops where it is once whoever asked has gone, so what changes something is waited for: a connection that drops never leaves it half done)
  const doing = name === 'signin.gen1' ? current(w, r, a, input) : name === 'signin.gen1.look' ? lookThere(w, r, a, input) : perform(w, name, a, input); if (spec.method !== 'GET') w.wait(doing.catch(() => {})); const b = await doing;
  await used(w, a, name, b instanceof Response ? {} : about(name, Object.assign({}, input.params, input.query), b));
  return b instanceof Response ? b : Response.json(b, { status: w.status });
}
/** Gen 1's own cookie, if this browser has one: read for these two alone, handed to identity once, and it goes nowhere else. */
function there(w: World, r: Request) { const cookie = !aloneAt(w.env, w.own) && cookieOf(r, w.own.startsWith('https:') ? '__Secure-account' : 'account'); return cookie && /^[\w-]{20,100}$/.test(cookie) ? { gen1: cookie } : undefined; }
/** Carrying on from Gen 1. */
async function current(w: World, r: Request, a: Actor | null, given: Input) {
  const n = 'signin.gen1', input = checkIn(n, given); await limitRoute(w, n, a, input.params);
  const headers = there(w, r); if (!headers) throw new Refused('signed_out', 'You’re not signed in to InFlite on this device.');
  return checkOut(w, n, await send(w, n, a, { body: input.body as { device: string; zone: string }, headers }));
}
/** Whose sign-in that is, before anyone carries on with it. It signs nobody in, and not knowing is an answer: nobody's stopped by it. */
async function lookThere(w: World, r: Request, a: Actor | null, given: Input) {
  const n = 'signin.gen1.look', none = { name: null, known: false, same: false, at: null }; await limitRoute(w, n, a, checkIn(n, given).params);
  // (at an app's own address everyone signs in to this InFlite, once: nothing's asked of the older one there)
  if (aloneAt(w.env, w.own)) return { ...none, shut: true }; const headers = there(w, r), had = w.cookies.length;
  // (asked with none as well: it may be that the older InFlite isn't used any more, and then nobody's offered it)
  try { return checkOut(w, n, await within(send(w, n, a, headers ? { headers } : {}), 10e3)); } catch { return none; } finally { w.cookies.length = had; }
}

/* ---- everything ---- */
const placeOf = (cf: { city?: string; country?: string } | undefined) => { if (!cf?.country) return undefined; let c = cf.country; try { c = new Intl.DisplayNames('en-GB', { type: 'region' }).of(c) ?? c; } catch { /* Tor and the like have codes that aren't countries */ } return (cf.city ? `${cf.city}, ${c}` : c).slice(0, 100); };
const special: Special = handing({ ...across, ...allow, ...jobs, ...sees, ...owner, ...run, ...health, ...did });
export function world(env: Env, ctx: Pick<ExecutionContext, 'waitUntil'>, own: string, o: OAuth | null, r?: Request): World {
  const cf = (r as { cf?: { city?: string; country?: string } } | undefined)?.cf;
  return { env, own, request: newId('req'), ip: r ? addressOf(r) : 'itself', agent: (r?.headers.get('user-agent') ?? '').slice(0, 300), place: placeOf(cf), oauth: o, special, cookies: [], status: 200, wait: (p) => ctx.waitUntil(p) };
}
const same = new Set(['same-origin', 'none']);
/** Which of our addresses it was asked for at: everything it says of itself is about that one. Anywhere else is answered as the first, and never as itself. */
const ownOf = (env: Env, at: URL) => !env.ORIGIN || oursOf(env).includes(at.origin) ? at.origin : env.ORIGIN;
// (what programs call, /mcp, /oauth, /v2 and what they look for first, is answered where it's asked, at every address of ours, and never
// sent on to another or to a tidier one: many of them drop the key, or what they were sending, on the way. Only pages move)
async function answer(w: World, r: Request, ctx: ExecutionContext): Promise<Response> {
  const u = new URL(r.url), p = u.pathname, read = r.method === 'GET' || r.method === 'HEAD';
  if (isOAuth(p)) { await limitAll(w.env, w.ip); if (r.method === 'POST') await limitTo(w.env, p, w.ip, 30); return oauth(w, r, ctx); }
  if (p.startsWith('/oauth/')) throw new Refused('not_found', 'There’s nothing at that address.');
  if (p === '/mcp' || p === '/mcp/') {
    // (no cookie works here. An Origin still has to be this site's: a page elsewhere has no business with it)
    await limitAll(w.env, w.ip); const from = r.headers.get('origin'), at = resourcesOf(w.own).mcp; if (from !== null && from !== w.own) throw new Refused('not_allowed', 'That request didn’t come from InFlite.');
    let a: Actor | null = null; try { if (r.headers.has('authorization')) a = await whoIs(w, r, [at]); } catch (e) { if (!(e instanceof Refused) || e.code !== 'signed_out') throw e; }
    if (!a) { const x = refusal(new Refused('signed_out'), w.request); x.headers.set('www-authenticate', challenge(w.own, at, r.headers.has('authorization'))); return x; }
    await limitTo(w.env, 'mcp', counted(a), 120); return mcp(w, r, a);
  }
  if (p === '/v2/openapi.json' && read) return new Response(described.get(w.own) ?? (() => { const all = JSON.stringify(openapi(w.own)); if (described.size < 8) described.set(w.own, all); return all; })(), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=3600', 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' } });
  if (p === '/v2' || p.startsWith('/v2/')) {
    await limitAll(w.env, w.ip);
    try { return await route(w, r, u); } catch (e) { const x = refusal(e, w); if (x.status === 401) x.headers.set('www-authenticate', challenge(w.own, resourcesOf(w.own).api, r.headers.has('authorization'))); return x; }
  }
  // (before the first generation's own API, which some of this InFlite's screens reach by the same names: at its old address nothing goes through to it)
  const was = old(w, r); if (was) return was;
  if (isGen1(p) && !aloneAt(w.env, w.own)) {
    await limitAll(w.env, w.ip); const data = isGen1Data(p);
    // (a sibling site mustn't read or change someone's data through here, nor load these as if they were its own)
    if (data) ownPage(r, w.own); else if (!same.has(r.headers.get('sec-fetch-site') ?? 'none')) throw new Refused('not_allowed', 'That request didn’t come from InFlite.');
    // (Gen 1's Chat puts a key of its own on each request: it isn't one of ours, and it goes no further)
    try { const a = data ? await bySession(w, r) : null; staying(a); return await gen1(w, r, a); } catch (e) { if (!data) throw e; const x = refused(e, w); return Response.json({ error: x.message, ...(x.extra.field ? { field: x.extra.field } : {}) }, { status: statusOf(x.code) }); }
  }
  return page(w, r);
}

export async function front(r: Request, env: Env, ctx: ExecutionContext, o: (own: string) => OAuth | null): Promise<Response> {
  const at = new URL(r.url), own = ownOf(env, at), locked = `https://${at.host}`;
  // (asked for without a lock: sent to the same place with one, and nothing's done until then)
  if (at.protocol === 'http:' && env.ORIGIN && oursOf(env).includes(locked)) { r.body?.cancel().catch(() => {}); return new Response(null, { status: 308, headers: { location: locked + at.pathname + at.search } }); }
  const w = world(env, ctx, own, o(own), r);
  // (until that address is one of ours, nothing's said there of how to treat the rest of that site, so it's finished as no address of ours)
  const theirs = at.hostname === PASSKEY_HOST && own !== at.origin;
  let res: Response; try { res = theirs ? passkeyHost(env, r) : await answer(w, r, ctx); } catch (e) { res = refusal(e, w); }
  if (r.method === 'HEAD' && res.body) { res.body.cancel().catch(() => {}); res = new Response(null, res); }
  return finish(res, theirs ? '' : own, w.request, w.cookies);
}
