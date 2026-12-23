// One call from the table: checked against the contract on the way in and out, sent to its service, and what it
// changed told to the live stream. The API, MCP and the front door's own work all go through here.
import { Refused, errors, statusOf, type Actor, type AnswerOf, type BodyOf, type Call, type ErrorCode, type ParamsOf, type QueryOf, type Reply, type RouteName, type RouteSpec, type Service, type ServiceBinding, type Touched } from '@inflite/contract';
import { background, faultOf, rawCall } from '@inflite/server';
import type { z } from 'zod';
import type { Env, Input, World } from './env.ts';
import { gate, limitRoute, specOf } from './guard.ts';

export const say = (what: string, more: Record<string, unknown>) => console.error(JSON.stringify({ what, ...more }));

/* ---- in and out ---- */
/** Which field, for the screen to point at. What was sent is never in the message. */
const wrong = (e: z.ZodError) => { const p = e.issues[0]?.path ?? []; return new Refused('bad_request', undefined, p.length ? { field: p.map(String).join('.').slice(0, 100) } : {}); };
const part = (s: z.ZodType | undefined, v: unknown, none: unknown) => { if (!s) return none; const r = s.safeParse(v); if (!r.success) throw wrong(r.error); return r.data; };
export const checkIn = (n: RouteName, i: Input): Input => { const r = specOf(n) as Partial<RouteSpec>; return { params: part(r.params, i.params, {}), query: part(r.query, i.query, {}), body: r.raw === 'in' ? undefined : part(r.body, i.body, undefined) }; };
/** What a service gives the front door alone, beside its answer: a letter to send, a space to let someone into, and whom to make them friends with (./across.ts). Never passed on, nor described (./openapi.ts). */
export const OURS = ['post', 'enter', 'pal'] as const;
/** Fills in what the contract says is there by default, and drops what it doesn't mention and what's the front door's own. */
export function checkOut(w: World, n: RouteName, body: unknown): unknown {
  if (body && typeof body === 'object' && !Array.isArray(body)) { body = { ...body }; for (const k of OURS) delete (body as Record<string, unknown>)[k]; }
  const r = specOf(n).output.safeParse(body); if (r.success) return r.data;
  say('answer not in the contract', { request: w.request, route: n, at: r.error.issues.slice(0, 5).map((i) => `${i.path.map(String).join('.')}: ${i.code}`) });
  if (w.env.STRICT === '1') throw new Refused('broken');
  return body;
}

/* ---- asking a service ---- */
const NAMES = { identity: 'IDENTITY', core: 'CORE', mail: 'MAIL', live: 'LIVE', routes: 'ROUTES', chat: 'CHAT', status: 'STATUS' } as const;
export function serviceOf(env: Env, s: Service): ServiceBinding { const b = s === 'web' ? undefined : env[NAMES[s]]; if (!b) throw new Refused('busy', 'This part of InFlite isn’t ready here yet.'); return b; }
const timeOf = (s: Service) => s === 'routes' ? 88e3 : 30e3;
export async function within<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Refused('busy', 'That’s taking too long. Try again in a moment.', { retry: 5 })), ms); })]); } finally { clearTimeout(t); }
}
export interface Sent<N extends RouteName> { params?: ParamsOf<N>; query?: QueryOf<N>; body?: BodyOf<N>; headers?: Record<string, string>; key?: string }
export const callOf = <N extends RouteName>(w: World, n: N, actor: Actor | null, a: Sent<N>): Call => ({ route: n, actor, params: a.params ?? {}, query: a.query ?? {}, body: a.body, request: w.request, key: a.key, origin: w.own, agent: w.agent, place: w.place, headers: a.headers }) as unknown as Call;
/** Asks a service, keeps its cookies for the answer, and passes on what changed. */
export async function send<N extends RouteName>(w: World, n: N, actor: Actor | null, a: Sent<N> = {}): Promise<AnswerOf<N>> {
  const s = specOf(n).service; let r: Reply;
  try { r = await within(serviceOf(w.env, s).call(callOf(w, n, actor, a)), timeOf(s)); }
  catch (e) { if (e instanceof Refused) throw e; say('service failed', { request: w.request, route: n, ...faultOf(e) }); throw new Refused('busy', undefined, { retry: 5 }); }
  w.cookies.push(...ours(r.cookie ?? []));
  if (!r.ok) throw new Refused(r.error.code, r.error.message, { current: r.error.current, field: r.error.field, retry: r.error.retry });
  if (r.status && r.status !== 200) w.status = r.status;
  after(w, r.touched, r.tell);
  return r.body as AnswerOf<N>;
}
/** The front door acting by itself for an account. */
export const itself = (account: string): Actor => ({ account, name: 'InFlite', role: 'member', via: 'system', access: '', scopes: '*', fresh: false, zone: 'UTC' });
export const asSystem = (a: Actor) => background(a, 'system');
/** Cookies are only ever this site's own, never one for every inflite.ai address. */
export const ours = (lines: string[]) => lines.filter((l) => /^__Host-[\w-]+=/.test(l) && !/;\s*domain=/i.test(l));

type Tell = NonNullable<Extract<Reply, { ok: true }>['tell']>;
/** The most of each that live takes at once. One change can be more people's than that: everyone who chats with somebody hears of their new name. */
const TOUCHED = 50, TELL = 200;
/** Tells the streams, webhooks and devices, after the answer has gone. */
export function after(w: World, touched: Touched[] = [], tell: Tell = []) {
  for (let i = 0; i * TOUCHED < touched.length || i * TELL < tell.length; i++) pass(w, { touched: touched.slice(i * TOUCHED, (i + 1) * TOUCHED), tell: tell.slice(i * TELL, (i + 1) * TELL).map((t) => ({ ...t, title: t.title.slice(0, 200), body: t.body?.slice(0, 500) })) });
}
function pass(w: World, body: { touched: Touched[]; tell: Tell }) {
  w.wait((async () => { for (let i = 0; ; i++) try { const r = await serviceOf(w.env, 'live').call(callOf(w, 'live.tell', itself('acc_inflite'), { body: body as BodyOf<'live.tell'> })); if (r.ok) return; throw new Refused(r.error.code); } catch (e) { if (i === 2) return say('live wasn’t told', { request: w.request, ...faultOf(e) }); await new Promise((r) => setTimeout(r, 200 * 4 ** i)); } })());
}
/** What a raw answer asks to be told, taken off it. */
export function takeAfter(w: World, h: Headers) {
  const v = h.get('x-inflite-after'); h.delete('x-inflite-after'); if (!v) return;
  try { const x = JSON.parse(decodeURIComponent(v)) as { touched?: Touched[]; tell?: Tell }; after(w, x.touched, x.tell); } catch (e) { say('after wasn’t read', { request: w.request, ...faultOf(e) }); }
}

/** Everything between a checked request and its answer's body, for routes that are JSON both ways. */
export async function perform(w: World, n: RouteName, actor: Actor | null, given: Input): Promise<unknown> {
  gate(n, actor);
  const input = checkIn(n, given); await limitRoute(w, n, actor, input.params);
  const own = w.special[n] as ((w: World, a: Actor | null, i: Input) => Promise<unknown>) | undefined;
  const body = own ? await own(w, actor, input) : await send(w, n, actor, { ...input, key: w.key } as Sent<RouteName>);
  return body instanceof Response ? body : checkOut(w, n, body);
}
/** Asks a service for bytes, or gives it some. */
export async function sendRaw(w: World, n: RouteName, actor: Actor | null, input: Input, o: { method?: string; headers?: Headers; body?: ReadableStream<Uint8Array> | null } = {}): Promise<Response> {
  const h = new Headers(o.headers); h.set('x-inflite-call', rawCall(callOf(w, n, actor, { ...input, key: w.key } as Sent<RouteName>)));
  try { return await serviceOf(w.env, specOf(n).service).fetch(new Request('https://service/', { method: o.method ?? 'GET', headers: h, body: o.body ?? null, redirect: 'manual', ...(o.body ? { duplex: 'half' } : {}) } as RequestInit)); }
  catch (e) { if (e instanceof Refused) throw e; say('service failed', { request: w.request, route: n, ...faultOf(e) }); throw new Refused('busy', undefined, { retry: 5 }); }
}

/* ---- refusals ---- */
export function refused(e: unknown, request: string): Refused {
  if (e instanceof Refused || (e as Error)?.name === 'Refused' && (e as Refused).code in errors) return e as Refused;
  say('front door', { request, ...faultOf(e) }); return new Refused('broken');
}
export function refusal(e: unknown, request: string): Response {
  const r = refused(e, request), { current, field, retry } = r.extra;
  return Response.json({ error: { code: r.code satisfies ErrorCode, message: r.message, ...(current === undefined ? {} : { current }), ...(field === undefined ? {} : { field }), ...(retry === undefined ? {} : { retry }), request } }, { status: statusOf(r.code), headers: retry === undefined ? {} : { 'retry-after': String(retry) } });
}
