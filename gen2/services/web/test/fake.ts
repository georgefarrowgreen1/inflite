// For tests: the services, the built app, the first generation and a key-value store, all pretend and all remembering
// what they were asked. Input and answers for any route are made from the contract itself.
import { registerHooks } from 'node:module';
import { routes, type Actor, type Call, type Reply, type RouteName, type RouteSpec, type ServiceBinding } from '@inflite/contract';
import { testActor } from '@inflite/server/testing.ts';
import { z } from 'zod';
import { provider, standsBy, type OAuth } from '../src/apps.ts'; import { forgetLooked } from '../src/across.ts'; import { forgetTroubles } from '../src/calls.ts'; import type { Env } from '../src/env.ts'; import { forgetLimits } from '../src/guard.ts'; import { front } from '../src/router.ts';

// (the OAuth library only needs this name from the Workers runtime)
registerHooks({ resolve: (s, c, next) => s === 'cloudflare:workers' ? { url: 'data:text/javascript,export class WorkerEntrypoint{constructor(c,e){this.ctx=c;this.env=e}};export const env={}', shortCircuit: true } : next(s, c) });
const library = await import('@cloudflare/workers-oauth-provider');

export const OWN = 'https://2.inflite.ai';
export const specOf = (n: RouteName) => routes[n] as unknown as RouteSpec;
export const names = Object.keys(routes) as RouteName[];

type Js = { type?: string; enum?: unknown[]; const?: unknown; anyOf?: Js[]; oneOf?: Js[]; allOf?: Js[]; properties?: Record<string, Js>; propertyNames?: Js; additionalProperties?: Js | boolean; required?: string[]; items?: Js; prefixItems?: Js[]; minItems?: number; pattern?: string; format?: string; minLength?: number; maxLength?: number; minimum?: number; exclusiveMinimum?: number; default?: unknown };
const WORDS = ['me', 'itm_abc1', '2026-12-21', '2026-12-21T10:00:00Z', 'ada@me.example', 'https://hooks.example/x', 'ada', '12', '123456', 'GBP', 'abcdefghij', 'AAAA', 'A'.repeat(43), '0'.repeat(32), 'a'.repeat(26), '08:30', '2026-12', ''];
WORDS.push('cht_abc1', 'msg_abc1', 'mrk_abc1', 'cfl_abc1', 'ask_abc1', 'rpt_abc1', 'keys', 'A'.repeat(87)); // Chat's
WORDS.push(`gst_abcdefghij.${'A'.repeat(22)}`); // what's after the # in a link somebody was asked with
WORDS.push('0a'.repeat(32)); // where Apple takes word for an iPhone's widgets
function sampleOf(s: Js): unknown {
  if (s.default !== undefined) return s.default; if (s.const !== undefined) return s.const; if (s.enum) return s.enum[0];
  const any = s.anyOf ?? s.oneOf; if (any) return sampleOf(any[0]!); if (s.allOf) return sampleOf(s.allOf[0]!);
  // (something kept by whose it is, Chat's wraps: one of them)
  if (s.type === 'object' && s.propertyNames && !s.properties && typeof s.additionalProperties === 'object' && s.additionalProperties.type === 'string') return { [String(sampleOf(s.propertyNames))]: sampleOf(s.additionalProperties) };
  if (s.type === 'object') return Object.fromEntries((s.required ?? []).map((k) => [k, sampleOf(s.properties![k]!)]));
  if (s.type === 'array') return s.prefixItems ? s.prefixItems.map(sampleOf) : Array.from({ length: s.minItems ?? 0 }, () => sampleOf(s.items!));
  if (s.type === 'integer' || s.type === 'number') return Math.max(s.minimum ?? 1, 1); if (s.type === 'boolean') return true; if (s.type === 'null') return null;
  if (s.type === 'string') { const w = WORDS.find((x) => x.length >= (s.minLength ?? 0) && x.length <= (s.maxLength ?? 1e9) && (!s.pattern || new RegExp(s.pattern).test(x)) && (s.format !== 'uri' || x.startsWith('https'))); if (w === undefined) throw new Error(`no sample for ${JSON.stringify(s)}`); return w; }
  return null;
}
export const sample = (s: z.ZodType | undefined, io: 'input' | 'output') => s && sampleOf(z.toJSONSchema(s, { io, unrepresentable: 'any' }) as Js);
export const answerOf = (n: RouteName) => sample(specOf(n).output, 'output');
/** A request this route would take. */
export function requestFor(n: RouteName, o: { headers?: Record<string, string>; origin?: string | null; body?: unknown } = {}): Request {
  const r = specOf(n), params = (sample(r.params, 'input') ?? {}) as Record<string, unknown>, query = (sample(r.query, 'input') ?? {}) as Record<string, unknown>;
  const u = new URL(OWN + r.path.replace(/\{(\w+)\}/g, (_, k: string) => encodeURIComponent(String(params[k])))); for (const [k, v] of Object.entries(query)) u.searchParams.set(k, String(v));
  const h = new Headers(o.headers), write = r.method !== 'GET', origin = o.origin === undefined ? (write ? OWN : null) : o.origin; if (origin) h.set('origin', origin);
  let body: BodyInit | undefined; if (write && r.raw === 'in') { body = 'bytes'; h.set('content-length', '5'); } else if (write && r.body) { body = JSON.stringify(o.body ?? sample(r.body, 'input') ?? {}); if (!h.has('content-type')) h.set('content-type', 'application/json'); }
  return new Request(u, { method: r.method, headers: h, body });
}

export function kv(): KVNamespace {
  const m = new Map<string, { v: string; meta: unknown }>();
  return {
    async get(k: string, o?: { type?: string } | string) { const v = m.get(k)?.v; return v === undefined ? null : (typeof o === 'string' ? o : o?.type) === 'json' ? JSON.parse(v) as unknown : v; },
    async getWithMetadata(k: string, o?: { type?: string }) { const x = m.get(k); return { value: x ? o?.type === 'json' ? JSON.parse(x.v) as unknown : x.v : null, metadata: x?.meta ?? null }; },
    async put(k: string, v: string, o?: { metadata?: unknown }) { m.set(k, { v, meta: o?.metadata }); }, async delete(k: string) { m.delete(k); },
    async list(o?: { prefix?: string }) { return { keys: [...m].filter(([k]) => k.startsWith(o?.prefix ?? '')).map(([name, x]) => ({ name, metadata: x.meta })), list_complete: true, cacheStatus: null }; },
  } as unknown as KVNamespace;
}
export type Answer = (c: Call) => unknown;
export interface Asked { service: string; name: RouteName; call: Call; request?: Request }
export const INDEX = '<!DOCTYPE html><html><head><title>InFlite</title><style>a{}</style><script type="module" src="/app-ABCDEFGH.js"></script><script>document.documentElement.dataset.on=1</script></head><body></body></html>';
export interface Stage { env: Env; asked: Asked[]; gen1: Request[]; answers: Partial<Record<RouteName, Answer>>; people: Record<string, Actor | null>; oauth: OAuth; settle(): Promise<void>; go(r: Request | string, init?: RequestInit): Promise<Response>; as(cookie: string): Record<string, string>; names(): RouteName[] }
export function stage(o: { actor?: Partial<Actor>; env?: Partial<Env>; own?: string } = {}): Stage {
  forgetLimits(); forgetLooked(); forgetTroubles();
  const asked: Asked[] = [], gen1: Request[] = [], answers: Stage['answers'] = {}, waits: Promise<unknown>[] = [], own = o.own ?? OWN;
  const people: Stage['people'] = { good: testActor(o.actor) };
  const replyTo = async (service: string, c: Call, request?: Request): Promise<Reply> => {
    const n = c.route; if (n !== 'actor.resolve') asked.push({ service, name: n, call: structuredClone({ ...c, raw: undefined }), request });
    const mine = answers[n]; if (mine) { const x = await mine(c); return x && typeof x === 'object' && !(x instanceof Response) && 'ok' in x && ('body' in x || 'error' in x) ? x as Reply : { ok: true, body: x }; }
    if (n === 'actor.resolve') { const b = c.body as unknown as { cookie?: string; token?: string }; return { ok: true, body: { actor: people[(b.cookie ?? b.token)!] ?? null } }; }
    // (nobody's blocked anybody, and no app has read too much, unless a test says so)
    return { ok: true, body: n === 'people.apart' ? { apart: false } : n === 'access.used' ? { held: false } : answerOf(n) };
  };
  const bind = (service: string): ServiceBinding => ({
    call: (c) => replyTo(service, c),
    async fetch(r) { const c = JSON.parse(decodeURIComponent(r.headers.get('x-inflite-call')!)) as Call, a = await replyTo(service, c, r); if (!a.ok) return Response.json({ error: { ...a.error, request: c.request } }, { status: 500 }); return a.body instanceof Response ? a.body : Response.json(a.body); },
  });
  const files: Record<string, [string, string]> = { '/index.html': [INDEX, 'text/html; charset=utf-8'], '/app-ABCDEFGH.js': ['1', 'text/javascript'], '/sw.js': ['2', 'text/javascript'], '/hive/local/engine.js': ['3', 'text/javascript'], '/chats/roof/core.js': ['5', 'text/javascript'], '/hive/local/download.js': ['4', 'text/javascript'] };
  const env = { IDENTITY: bind('identity'), CORE: bind('core'), MAIL: bind('mail'), LIVE: bind('live'), ROUTES: bind('routes'), CHAT: bind('chat'), OAUTH_KV: kv(), ORIGIN: own, STRICT: '1', HUB_KEY: 'hub-key',
    ASSETS: { async fetch(r: Request) { const f = files[new URL(r.url).pathname]; return f ? new Response(f[0], { headers: { 'content-type': f[1] } }) : new Response('no', { status: 404 }); } },
    GEN1: { async fetch(r: Request | string, init?: RequestInit) { const q = new Request(r, init); gen1.push(q); const p = new URL(q.url).pathname; return /\.\w+$/.test(p) ? new Response('export {}', { headers: { 'content-type': 'text/javascript; charset=utf-8', 'set-cookie': 'x=1', etag: '"e"' } }) : Response.json({ from: 'gen1' }, { headers: { 'set-cookie': '__Secure-account=renewed; Domain=inflite.ai', 'access-control-allow-origin': '*', 'clear-site-data': '"storage"', 'content-security-policy': 'default-src *' } }); } },
    ...o.env } as Env;
  const ctx = { waitUntil(p: Promise<unknown>) { waits.push(p); }, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
  // (one for each address it answers at, all with the one store, as ./index.ts makes them)
  const oauthAt = new Map<string, OAuth>(), oauthFor = (at: string) => { let o = oauthAt.get(at); if (!o) oauthAt.set(at, o = provider(library, at, async (_e, token) => standsBy(((await replyTo('identity', { route: 'actor.resolve', body: { token } } as unknown as Call)) as { body: { actor: Actor | null } }).body.actor))); return o; }, oauth = oauthFor(own);
  return { env, asked, gen1, answers, people, oauth, as: (cookie) => ({ cookie: `__Host-inflite=${cookie}` }), names: () => asked.map((a) => a.name),
    async settle() { while (waits.length) await Promise.allSettled(waits.splice(0)); },
    go: (r, init) => front(typeof r === 'string' ? new Request(own + r, init) : r, env, ctx, oauthFor) };
}
export const codeOf = async (r: Response) => { const b = await r.clone().json().catch(() => null) as { error?: { code?: string } } | null; return b?.error?.code ?? r.status; };
