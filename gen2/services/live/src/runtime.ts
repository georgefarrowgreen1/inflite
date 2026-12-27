// What a connector is given: its own hosts, its own sign-in, one first-generation door and the way to the mail
// service. It never sees a token, a database or anyone else's data, and everything stops the moment it's paused.
import { Refused, SignedOut, TryLater, callIt, type Actor, type Api, type Call, type Connector, type Mark, type ServiceBinding } from '@inflite/contract';
import { gen1Fetch, newId, rawCall, type Gen1Host } from '@inflite/server';
import { TooBig, after, checkHost, listed, publicHost, reach } from './safe.ts';
import type { Deps, Env, Tell } from './types.ts';
import type { Touched } from '@inflite/contract';

export interface Door {
  env: Env; deps: Deps; connector: Connector; actor: Actor; fields: Record<string, string>; signal: AbortSignal;
  /** an access token that works; given one that didn't, a newer one */
  token?(bad?: string): Promise<string>;
  /** how long one answer may take, all of it, and how much it may be: files are larger than most things (./safe.ts) */
  wait?: number; most?: number;
  say(line: string): void;
  /** a message this mailbox gave, handed to mail */
  mail(raw: Uint8Array, at: { uid: string; seen: boolean; sent?: boolean }): Promise<void>;
  /** what's read and put away here is to be so there, and the other way about. Without it, `seen` is told of nothing */
  mirror?: boolean; fitness?: boolean; seen?(changes: Mark[]): Promise<void>;
  /** the mailbox server it has just opened, whose word on who sent a message mail believes */
  reads(host: string): void;
}
/** Told by the person, or by the clock, to stop. Never a failure. */
export class Stopped extends Error { constructor() { super('stopped'); this.name = 'Stopped'; } }
const PORTS = [993, 465, 587], GEN1 = /^(?:(account|chat|weather|fitness|markets):)?(\/(?!\/).*)$/;

export function apiFor(o: Door): Api {
  const { env, deps, connector: c, signal } = o, any = c.hosts.includes('*'), alive = () => { if (signal.aborted) throw new Stopped(); };
  const check = async (host: string) => { if (listed(host, c.hosts)) return; if (!any) throw new Refused('cannot', `${callIt(c.name, true)} tried to reach somewhere it isn’t allowed to.`); await checkHost(deps, host); };
  const go = async (url: string, init: RequestInit, token?: string): Promise<Response> => {
    try {
      return await reach(deps, url, init, { check: (u) => check(u.hostname), together: (a, b) => listed(a.hostname, c.hosts) && listed(b.hostname, c.hosts), signal, wait: o.wait, most: o.most, sign: token ? (u, h) => { if (listed(u.hostname, c.hosts) && !listed(u.hostname, c.unsigned ?? [])) h.set('authorization', `Bearer ${token}`); } : undefined });
    } catch (e) { alive(); if (e instanceof Refused || e instanceof TryLater || e instanceof TooBig) throw e; throw new TryLater(300, `${callIt(c.name, true)} isn’t answering`); }
  };
  const api: Api = {
    fields: o.fields, zone: o.actor.zone, now: new Date(deps.now()), mirror: !!o.mirror, fitness: !!o.fitness,
    async fetch(url, init = {}) {
      alive(); let token = await o.token?.(), r = await go(url, init, token); alive();
      if (r.status === 401 && o.token) {
        r.body?.cancel().catch(() => {}); if (init.body instanceof ReadableStream) throw new TryLater(10, 'signed in again while sending');
        token = await o.token(token); r = await go(url, init, token); alive(); if (r.status === 401) throw new SignedOut();
      }
      if (r.status === 429 || r.status === 503) { r.body?.cancel().catch(() => {}); throw new TryLater(after(r, deps.now()), `${callIt(c.name, true)} asked InFlite to wait`); }
      return r;
    },
    async get<T>(url: string, init: RequestInit = {}) {
      const headers = new Headers(init.headers); if (!headers.has('accept')) headers.set('accept', 'application/json');
      const r = await api.fetch(url, { ...init, headers });
      if (!r.ok) { r.body?.cancel().catch(() => {}); if (r.status >= 500) throw new TryLater(300, `${callIt(c.name, true)} isn’t answering`); throw Object.assign(new Error(`answered ${r.status}`), { status: r.status }); }
      return await r.json() as T;
    },
    async gen1(path, init) {
      alive(); const m = GEN1.exec(path); if (c.kind !== 'inflite' || !m) throw new Refused('cannot', `${callIt(c.name, true)} tried to reach somewhere it isn’t allowed to.`);
      if (!o.actor.gen1) throw new SignedOut();
      const r = await gen1Fetch(env, o.actor, (m[1] ?? 'account') as Gen1Host, m[2]!, init); alive(); return r;
    },
    async connect(host, port) {
      alive(); let h: string; try { h = new URL(`https://${host}`).hostname; } catch { throw new Refused('cannot', 'That isn’t a server’s name.'); }
      if (!PORTS.includes(port)) throw new Refused('cannot', 'InFlite only reaches mail servers on ports 993, 465 and 587.');
      await check(publicHost(h)); alive();
      let s: Awaited<ReturnType<Deps['connect']>>; try { s = await deps.connect(h, port); } catch { throw new TryLater(300, `${callIt(c.name, true)} isn’t answering`); }
      if (port === 993) o.reads(h);
      const close = () => { s.close().catch(() => {}); }; if (signal.aborted) { close(); throw new Stopped(); }
      signal.addEventListener('abort', close, { once: true });
      const over = async () => { signal.removeEventListener('abort', close); await s.close(); }, { secure } = s;
      return { readable: s.readable, writable: s.writable, close: over, ...secure && { secure: async () => { alive(); s = await secure(); return { readable: s.readable, writable: s.writable, close: over }; } } };
    },
    async mail(raw, at) { alive(); await o.mail(raw, at); alive(); },
    async seen(changes) { alive(); if (o.mirror && changes.length) await o.seen?.(changes); alive(); },
    log: (line) => o.say(String(line).slice(0, 200)),
  };
  return api;
}

/** A call whose body or answer is bytes, to another service. */
export async function bytes(to: ServiceBinding, actor: Actor, route: 'mail.ingest' | 'mail.out' | 'fitness.ingest' | 'fitness.out', a: { params?: Record<string, string>; query?: Record<string, unknown> }, raw?: Uint8Array): Promise<{ r: Response; touched: Touched[]; tell: Tell[] }> {
  const call = rawCall({ route, actor, params: a.params ?? {}, query: a.query ?? {}, body: undefined, request: newId('req'), origin: '' } as unknown as Call);
  const r = await to.fetch(new Request('https://service/', { method: raw ? 'POST' : 'GET', headers: { 'x-inflite-call': call, ...raw && { 'content-type': route === 'mail.ingest' ? 'message/rfc822' : 'application/octet-stream', 'content-length': String(raw.byteLength) } }, body: raw as BodyInit | undefined }));
  if (!r.ok) { const e = (await r.json().catch(() => null) as { error?: { code?: Refused['code']; message?: string; retry?: number } } | null)?.error; throw new Refused(e?.code ?? 'broken', e?.message, { retry: e?.retry }); }
  let after: { touched?: Touched[]; tell?: Tell[] } = {}; try { after = JSON.parse(decodeURIComponent(r.headers.get('x-inflite-after') ?? '{}')); } catch { /* nothing to pass on */ }
  return { r, touched: after.touched ?? [], tell: after.tell ?? [] };
}
