// One call from the table: checked against the contract on the way in and out, sent to its service, and what it
// changed told to the live stream. The API, MCP and the front door's own work all go through here.
import { Refused, errors, statusOf, type Actor, type AnswerOf, type BodyOf, type Call, type ErrorCode, type ParamsOf, type QueryOf, type Reply, type RouteName, type RouteSpec, type Service, type ServiceBinding, type Touched } from '@inflite/contract';
import { background, faultOf, rawCall } from '@inflite/server';
import type { z } from 'zod';
import type { Env, Input, World } from './env.ts';
import { gate, limitRoute, specOf } from './guard.ts';
import { homeNow } from './old.ts';

export const say = (what: string, more: Record<string, unknown>) => console.error(JSON.stringify({ what, ...more }));

/* ---- in and out ---- */
/** Which field, for the screen to point at. What was sent is never in the message. */
const wrong = (e: z.ZodError) => { const p = e.issues[0]?.path ?? []; return new Refused('bad_request', undefined, p.length ? { field: p.map(String).join('.').slice(0, 100) } : {}); };
const part = (s: z.ZodType | undefined, v: unknown, none: unknown) => { if (!s) return none; const r = s.safeParse(v); if (!r.success) throw wrong(r.error); return r.data; };
export const checkIn = (n: RouteName, i: Input): Input => { const r = specOf(n) as Partial<RouteSpec>; return { params: part(r.params, i.params, {}), query: part(r.query, i.query, {}), body: r.raw === 'in' ? undefined : part(r.body, i.body, undefined) }; };
/** What a service gives the front door alone, beside its answer: a letter to send (`perform`), a space to let someone into, whom to make them friends with, and an account whose sign-ins have all ended (./across.ts). Never passed on, nor described (./openapi.ts). */
export const OURS = ['post', 'enter', 'pal', 'signedOut'] as const;
/** Fills in what the contract says is there by default, and drops what it doesn't mention and what's the front door's own. */
export function checkOut(w: World, n: RouteName, body: unknown): unknown {
  if (body && typeof body === 'object' && !Array.isArray(body)) { body = { ...body }; for (const k of OURS) delete (body as Record<string, unknown>)[k]; }
  const r = specOf(n).output.safeParse(body); if (r.success) return r.data;
  say('answer not in the contract', { request: w.request, route: n, at: r.error.issues.slice(0, 5).map((i) => `${i.path.map(String).join('.')}: ${i.code}`) }); const s = specOf(n).service; trouble(w, s, 'contract', `${WHO[s]} gave an answer that isn’t in the contract.`);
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
/** What makes a link that's given to somebody else, who opens it wherever InFlite is for people now, and not where whoever made it happened to be. */
const GIVEN: ReadonlySet<string> = new Set<RouteName>(['invite.make', 'identity.help', 'chat.link', 'mail.notice', 'likes.suggest']);
export const callOf = <N extends RouteName>(w: World, n: N, actor: Actor | null, a: Sent<N>): Call => ({ route: n, actor, params: a.params ?? {}, query: a.query ?? {}, body: a.body, request: w.request, key: a.key, origin: w.own, agent: w.agent, place: w.place, headers: a.headers }) as unknown as Call;
/** Asks a service, keeps its cookies for the answer, and passes on what changed. */
export async function send<N extends RouteName>(w: World, n: N, actor: Actor | null, a: Sent<N> = {}): Promise<AnswerOf<N>> {
  const s = specOf(n).service; let r: Reply; if (GIVEN.has(n)) w = { ...w, own: await homeNow(w.env) };
  try { r = await within(serviceOf(w.env, s).call(callOf(w, n, actor, a)), timeOf(s)); }
  catch (e) { silent(w, s); if (e instanceof Refused) throw e; say('service failed', { request: w.request, route: n, ...faultOf(e) }); throw new Refused('busy', undefined, { retry: 5 }); }
  w.cookies.push(...ours(r.cookie ?? []));
  if (!r.ok && r.error.code === 'broken') broken(w, s);
  if (!r.ok) throw new Refused(r.error.code, r.error.message, { current: r.error.current, field: r.error.field, retry: r.error.retry });
  if (r.status && r.status !== 200) w.status = r.status;
  after(w, r.touched, r.tell);
  return r.body as AnswerOf<N>;
}
/** The front door acting by itself for an account. */
export const itself = (account: string): Actor => ({ account, name: 'InFlite', role: 'member', via: 'system', access: '', scopes: '*', fresh: false, zone: 'UTC' });
export const asSystem = (a: Actor) => background(a, 'system');
/** The same, with only what the app itself may read, for a route that answers by that: `plans.keep` and `plans.week`. */
export const asItself = (a: Actor): Actor => ({ ...asSystem(a), scopes: a.scopes });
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
  w.wait((async () => { for (let i = 0; ; i++) try { const r = await serviceOf(w.env, 'live').call(callOf(w, 'live.tell', itself('acc_inflite'), { body: body as BodyOf<'live.tell'> })); if (r.ok) return; throw new Refused(r.error.code); } catch (e) { if (i === 2) { trouble(w, 'live', 'untold', 'Open screens, devices and webhooks weren’t told that something had changed.'); return say('live wasn’t told', { request: w.request, ...faultOf(e) }); } await new Promise((r) => setTimeout(r, 200 * 4 ** i)); } })());
}
/** What a raw answer asks to be told, taken off it. */
export function takeAfter(w: World, h: Headers) {
  const v = h.get('x-inflite-after'); h.delete('x-inflite-after'); if (!v) return;
  try { const x = JSON.parse(decodeURIComponent(v)) as { touched?: Touched[]; tell?: Tell }; after(w, x.touched, x.tell); } catch (e) { say('after wasn’t read', { request: w.request, ...faultOf(e) }); }
}

/* ---- what goes wrong with InFlite itself ---- */
/** What each part is for, to whoever runs InFlite. */
export const WHO: Record<Service, string> = { web: 'The front door', identity: 'The part that signs people in', core: 'The part that keeps people’s things', mail: 'Mail', live: 'The part that notifies people', routes: 'The route planner', chat: 'Chat', status: 'The status page' };
const noted = new Map<string, number>();
export const forgetTroubles = () => noted.clear();
/** For whoever runs InFlite, in a sentence, and never anything of anybody's. It's said once a minute for each kind, nothing waits for it, and
 *  live is asked directly: when it's live that isn't answering, that's no trouble of its own, and what looks from outside is what notices. */
export function trouble(w: World, service: Service, kind: string, what: string) {
  const code = `${service}.${kind}`, now = Date.now(); if (now - (noted.get(code) ?? -Infinity) < 60e3) return; noted.set(code, now);
  w.wait((async () => within(serviceOf(w.env, 'live').call(callOf(w, 'trouble.note', itself('acc_inflite'), { body: { what, service, code } })), 10e3))().catch(() => {}));
}
const silent = (w: World, s: Service) => trouble(w, s, 'failing', `${WHO[s]} isn’t answering.`), broken = (w: World, s: Service) => trouble(w, s, 'broken', `${WHO[s]} couldn’t do what it was asked, because of a fault in it.`);

/* ---- letters ---- */
export type Letter = BodyOf<'mail.notice'>;
/** Sends one, or refuses in mail's own words. */
export async function letter(w: World, l: Letter): Promise<void> {
  try { await send(w, 'mail.notice', itself('acc_inflite'), { body: l }); } catch (e) {
    const { code } = e as Refused; say('a letter wasn’t sent', { request: w.request, kind: l.kind, code });
    // (an address that can't be written to is no fault of InFlite's)
    if (code !== 'cannot') trouble(w, 'mail', 'letter', 'An email about someone’s account couldn’t be sent.'); throw e;
  }
}
/** Sends one beside the answer. Nothing anyone does waits for it or fails with it, so neither the answer nor how long it took says there was one. */
export const post = (w: World, l: Letter) => w.wait(letter(w, l).catch(() => {}));

/** Everything between a checked request and its answer's body, for routes that are JSON both ways. */
export async function perform(w: World, n: RouteName, actor: Actor | null, given: Input): Promise<unknown> {
  gate(n, actor);
  const input = checkIn(n, given); await limitRoute(w, n, actor, input.params);
  const own = w.special[n] as ((w: World, a: Actor | null, i: Input) => Promise<unknown>) | undefined;
  const body = own ? await own(w, actor, input) : await send(w, n, actor, { ...input, key: w.key } as Sent<RouteName>);
  if (body instanceof Response) return body;
  const l = (body as { post?: Letter } | null | undefined)?.post; if (l) post(w, l); return checkOut(w, n, body);
}
/** Asks a service for bytes, or gives it some. */
export async function sendRaw(w: World, n: RouteName, actor: Actor | null, input: Input, o: { method?: string; headers?: Headers; body?: ReadableStream<Uint8Array> | null } = {}): Promise<Response> {
  const h = new Headers(o.headers); h.set('x-inflite-call', rawCall(callOf(w, n, actor, { ...input, key: w.key } as Sent<RouteName>)));
  const s = specOf(n).service; try { const r = await serviceOf(w.env, s).fetch(new Request('https://service/', { method: o.method ?? 'GET', headers: h, body: o.body ?? null, redirect: 'manual', ...(o.body ? { duplex: 'half' } : {}) } as RequestInit)); if (r.status === 500) broken(w, s); return r; }
  // (while something's being sent up it's as likely to be whoever's sending it that stopped, or sent too much)
  catch (e) { if (!o.body) silent(w, s); if (e instanceof Refused) throw e; say('service failed', { request: w.request, route: n, ...faultOf(e) }); throw new Refused('busy', undefined, { retry: 5 }); }
}

/* ---- refusals ---- */
/** Given the request as it's carried, and not only its id, what broke here is also told to whoever runs InFlite. */
export function refused(e: unknown, of: World | string): Refused {
  if (e instanceof Refused || (e as Error)?.name === 'Refused' && (e as Refused).code in errors) return e as Refused;
  say('front door', { request: idOf(of), ...faultOf(e) }); if (typeof of !== 'string') broken(of, 'web'); return new Refused('broken');
}
const idOf = (of: World | string) => typeof of === 'string' ? of : of.request;
export function refusal(e: unknown, of: World | string): Response {
  const r = refused(e, of), request = idOf(of), { current, field, retry } = r.extra;
  return Response.json({ error: { code: r.code satisfies ErrorCode, message: r.message, ...(current === undefined ? {} : { current }), ...(field === undefined ? {} : { field }), ...(retry === undefined ? {} : { retry }), request } }, { status: statusOf(r.code), headers: retry === undefined ? {} : { 'retry-after': String(retry) } });
}
