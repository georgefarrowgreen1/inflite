import { Refused, allowed, routes, statusOf, type Actor, type AnswerOf, type BodyOf, type Call, type ErrorCode, type OutputOf, type ParamsOf, type QueryOf, type Reply, type RouteName, type Routes, type Service, type Touched } from '@inflite/contract';
import { claim, settle, release } from './once.ts';
import { newId } from './ids.ts';
import { faultOf } from './fault.ts';

export type NamesOf<S extends Service> = { [N in RouteName]: Routes[N]['service'] extends S ? S extends Routes[N]['service'] ? N : never : never }[RouteName];
type Who<N extends RouteName> = Routes[N]['access'] extends 'public' ? Actor | null : Actor;
export interface Context<N extends RouteName, Env> {
  env: Env; actor: Who<N>; params: ParamsOf<N>; query: QueryOf<N>; body: BodyOf<N>;
  /** the person's own private space, as it's stored */
  mine: string; request: string; origin: string; agent: string; place: string | null; headers: Record<string, string>; raw: ReadableStream<Uint8Array> | null;
  /** what whoever's asking calls this one asking: the same again is the same asked again. (`handle` sees to that for anyone who's signed in) */ key: string | null;
  now: Date;
  /** a space changed: the front door tells everyone in it. `soon`: nothing has, but someone's typing */
  touch(space: string, kind?: Touched['kind'], seq?: number, soon?: Touched['soon']): void;
  /** a notification for someone's devices */
  tell(n: NonNullable<Extract<Reply, { ok: true }>['tell']>[number]): void;
  cookie(line: string): void; status(n: number): void;
  /** finish this after answering */
  later(p: Promise<unknown>): void;
}
type Raw<N extends RouteName> = Routes[N] extends { raw: 'out' } ? Response : OutputOf<N>;
export type Handlers<S extends Service, Env> = { [N in NamesOf<S>]: (c: Context<N, Env>) => Promise<Raw<N>> };
/** For a route that's in the contract and has nothing behind it yet: it says so, and does nothing. */
export async function notYet(): Promise<never> { throw new Refused('cannot', 'InFlite can’t do that yet.'); }
type Loose = Record<string, (c: Context<RouteName, unknown>) => Promise<unknown>>;

/** 'me' is how a person says their private space; stored, it's their account's id. */
export const spaceOf = (a: Actor | null, s: string) => s === 'me' ? a?.account ?? '' : s;
export const spaceFor = (a: Actor | null, s: string) => a && s === a.account ? 'me' : s;

function allow(name: Service, c: Call): asserts c is Call {
  const r = routes[c.route] as unknown as { service: Service; access: string } & { guests?: false; scope?: Parameters<typeof allowed>[1] };
  if (!r || r.service !== name) throw new Refused('not_found');
  if (r.access === 'public') return;
  const a = c.actor; if (!a) throw new Refused('signed_out');
  if (r.access === 'internal') { if (a.via !== 'system' && a.via !== 'connector' && a.via !== 'rule') throw new Refused('not_found'); return; }
  if (r.access === 'owner' && a.role !== 'owner') throw new Refused('not_allowed');
  if (r.guests === false && a.role === 'guest') throw new Refused('not_allowed', 'Guests can’t do this.');
  if (r.access === 'fresh' && !a.fresh) throw new Refused('confirm');
  if ((a.via === 'token' || a.via === 'app') && (!r.scope || !allowed(a, r.scope))) throw new Refused('not_allowed', 'That key isn’t allowed to do this.');
}
function context(env: unknown, c: Call, wait: (p: Promise<unknown>) => void) {
  const out = { touched: [] as Touched[], cookie: [] as string[], tell: [] as NonNullable<Extract<Reply, { ok: true }>['tell']>, status: 200 };
  const x = { env, actor: c.actor, params: c.params, query: c.query, body: c.body, mine: c.actor?.account ?? '', request: c.request, origin: c.origin, agent: c.agent ?? '', place: c.place ?? null, headers: c.headers ?? {}, raw: c.raw ?? null, key: c.key ?? null, now: new Date(),
    // (a change to a thing is found by its number, and one without a number is something else that no sync would find: each is told, and neither is lost in the other)
    touch: (space: string, kind: Touched['kind'] = 'items', seq?: number, soon?: Touched['soon']) => { const had = out.touched.find((t) => t.space === space && t.kind === kind && (kind !== 'items' || (t.seq === undefined) === (seq === undefined)) && t.soon?.chat === soon?.chat && t.soon?.who === soon?.who && t.soon?.typing === soon?.typing); if (had) had.seq = Math.max(had.seq ?? 0, seq ?? 0) || undefined; else out.touched.push({ space, kind, seq, ...(soon ? { soon } : {}) }); },
    tell: (n: (typeof out.tell)[number]) => { out.tell.push(n); }, cookie: (l: string) => { out.cookie.push(l); }, status: (n: number) => { out.status = n; }, later: wait } as unknown as Context<RouteName, unknown>;
  return { x, out };
}
export function refusal(e: unknown, where: string, request: string): Extract<Reply, { ok: false }> {
  if (e instanceof Refused || (e as Error)?.name === 'Refused') { const r = e as Refused; return { ok: false, error: { code: r.code, message: r.message, ...r.extra } }; }
  // (what broke is for the log, never for the answer)
  console.error(JSON.stringify({ request, where, ...faultOf(e) }));
  return { ok: false, error: { code: 'broken', message: 'Something went wrong here.' } };
}
export async function handle<S extends Service, Env extends object>(name: S, handlers: Handlers<S, Env>, env: Env, c: Call, wait: (p: Promise<unknown>) => void = (p) => { p.catch(() => {}); }): Promise<Reply> {
  const db = (env as { DB?: D1Database }).DB, write = (routes[c.route] as { method?: string } | undefined)?.method !== 'GET';
  let held = false;
  try {
    allow(name, c);
    if (write && c.key && c.actor && db) { const before = await claim(db, c); if (before) return before; held = true; }
    const { x, out } = context(env, c, wait), body = await (handlers as unknown as Loose)[c.route]!(x);
    const reply: Reply = { ok: true, body, status: out.status, touched: out.touched, cookie: out.cookie, tell: out.tell };
    if (held) await settle(db!, c, reply);
    return reply;
  } catch (e) { if (held) await release(db!, c).catch(() => {}); return refusal(e, `${name}:${c.route}`, c.request); }
}
/** Routes whose body or answer is bytes come as a Request, with the checked call in a header only the front door can set. */
export async function handleRaw<S extends Service, Env extends object>(name: S, handlers: Handlers<S, Env>, env: Env, r: Request, wait: (p: Promise<unknown>) => void = (p) => { p.catch(() => {}); }): Promise<Response> {
  const h = r.headers.get('x-inflite-call'); let c: Call | null = null;
  try { c = h ? JSON.parse(decodeURIComponent(h)) as Call : null; } catch { c = null; }
  if (!c) return new Response('Not found', { status: 404 });
  try {
    allow(name, c); c.raw = r.body; c.headers = Object.fromEntries(['content-type', 'content-length', 'range', 'if-none-match', 'if-range', 'upgrade', 'sec-websocket-protocol', 'x-signature', 'authorization'].flatMap((k) => { const v = r.headers.get(k); return v === null ? [] : [[k, v]]; }));
    const { x, out } = context(env, c, wait), a = await (handlers as unknown as Loose)[c.route]!(x);
    const res = a instanceof Response ? a : Response.json(a, { status: out.status });
    if (!out.touched.length && !out.cookie.length && !out.tell.length) return res;
    const n = new Response(res.body, res); if (out.touched.length || out.tell.length) n.headers.set('x-inflite-after', encodeURIComponent(JSON.stringify({ touched: out.touched, tell: out.tell }))); for (const l of out.cookie) n.headers.append('set-cookie', l); return n;
  } catch (e) { const f = refusal(e, `${name}:${c.route}`, c.request); return Response.json({ error: { ...f.error, request: c.request } }, { status: statusOf(f.error.code) }); }
}
export const rawCall = (c: Call) => encodeURIComponent(JSON.stringify({ ...c, raw: undefined }));
/** One service asking another (live asking core, say). */
export async function ask<N extends RouteName>(to: { call(c: Call): Promise<Reply> }, actor: Actor | null, name: N, a: { params?: ParamsOf<N>; query?: QueryOf<N>; body?: BodyOf<N>; key?: string; request?: string; origin?: string } = {}): Promise<{ body: AnswerOf<N>; touched: Touched[] }> {
  const r = await to.call({ route: name, actor, params: a.params ?? {}, query: a.query ?? {}, body: a.body, request: a.request ?? newId('req'), key: a.key, origin: a.origin ?? '' } as unknown as Call);
  if (!r.ok) throw new Refused(r.error.code as ErrorCode, r.error.message, r.error);
  return { body: r.body as AnswerOf<N>, touched: r.touched ?? [] };
}
/** A service acting by itself for an account, in a job. */
export const background = (a: Actor, via: 'system' | 'connector' | 'rule'): Actor => ({ ...a, via, fresh: false, scopes: '*' });
