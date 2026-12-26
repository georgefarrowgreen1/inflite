// Calling the API: a route's name and its parts, typed from the contract. Nothing here knows about screens or storage.
import type { AnswerOf, ErrorCode, ItemType, RouteName, Routes, SendBody, SendParams, SendQuery } from '@inflite/contract';
import { lines, messages, prefixes, type Fact } from './facts.ts';

/** `offline`: it couldn't be reached, so it may or may not have been done. */
export type FailCode = ErrorCode | 'offline';
export class CallFailed extends Error {
  code: FailCode; current?: number; field?: string; retry?: number; request?: string;
  constructor(code: FailCode, message?: string, more: { current?: number; field?: string; retry?: number; request?: string } = {}) { super(message || (code === 'offline' ? 'InFlite can’t be reached. Check your connection.' : messages[code])); this.name = 'CallFailed'; this.code = code; Object.assign(this, more); }
}
export const failed = (e: unknown): CallFailed => e instanceof CallFailed ? e : new CallFailed('broken');

type Part<K extends string, T> = [T] extends [undefined] ? { [P in K]?: undefined } : object extends T ? { [P in K]?: T } : undefined extends T ? { [P in K]?: T } : { [P in K]: T };
type Bytes = Blob | ArrayBuffer | Uint8Array<ArrayBuffer>;
/** What a route is asked with: `params`, `query` and `body`, each only if the route has it. */
export type Ask<N extends RouteName> = Part<'params', SendParams<N>> & Part<'query', SendQuery<N>> & (Routes[N] extends { raw: 'in' } ? { body: Bytes } : Part<'body', SendBody<N>>);
export interface Extra { signal?: AbortSignal; /** the same key makes the same request once, however often it's sent */ key?: string }
export type Args<N extends RouteName> = object extends Ask<N> ? [ask?: Ask<N> & Extra] : [ask: Ask<N> & Extra];
/** Routes that answer with bytes give the Response itself. */
export type Answer<N extends RouteName> = Routes[N] extends { raw: 'out' } ? Response : AnswerOf<N>;
export type Call = <N extends RouteName>(name: N, ...args: Args<N>) => Promise<Answer<N>>;

const known = new Map<string, Fact>();
export function factOf(name: RouteName): Fact {
  let f = known.get(name); if (f) return f;
  const line = lines[name]; if (!line) throw new Error(`No route ${name}`);
  const [method, path, ...more] = line.split(' ') as [string, ...string[]];
  known.set(name, f = { method, path: `/v2/${path}`, service: more.find((x) => !/^(open|in|out)$/.test(x)) as Fact['service'] ?? 'core', open: more.includes('open'), raw: more.includes('in') ? 'in' : more.includes('out') ? 'out' : undefined }); return f;
}
/** A route's address: for a link to a file, or a stream. */
export function addressOf<N extends RouteName>(name: N, ...[ask]: Args<N>): string {
  const a = (ask ?? {}) as { params?: Record<string, unknown>; query?: Record<string, unknown> }, q = new URLSearchParams();
  const path = factOf(name).path.replace(/\{(\w+)\}/g, (_, k: string) => encodeURIComponent(String(a.params?.[k])));
  for (const [k, v] of Object.entries(a.query ?? {})) if (v !== undefined && v !== null) q.set(k, String(v));
  return q.size ? `${path}?${q}` : path;
}

const A = '0123456789abcdefghjkmnpqrstvwxyz';
/** A new item's id, made here so that it has one before there's a connection. */
export function newId(type: ItemType | 'key') { let s = ''; for (const b of crypto.getRandomValues(new Uint8Array(20))) s += A[b & 31]; return type === 'key' ? s : `${prefixes[type]}_${s}`; }

export interface CallDeps { fetch(url: string, init: RequestInit): Promise<Response>; /** whose page is asking. It's by the browser's cookie that InFlite knows who somebody is, and that may be somebody else's by now: told this too, it does nothing for them (the front door's `itsOwn`) */ who?(): string | undefined; /** whether InFlite answered, whatever it said */ reached?(yes: boolean): void }
const slow: Partial<Record<RouteName, number>> = { 'routes.plan': 90e3, 'file.part': 600e3, 'file.get': 600e3, 'mail.attach': 600e3, 'me.export': 120e3, 'money.import': 60e3, 'chat.file.put': 600e3, 'chat.file.get': 600e3, 'chat.file.once': 600e3, 'fitness.add': 600e3, 'routes.find': 90e3, 'import.file': 120e3, 'first.look': 60e3, 'first.bring': 60e3, 'first.join': 120e3, 'people.move': 60e3 };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
export function caller(d: CallDeps): Call {
  return async function call<N extends RouteName>(name: N, ...[ask]: Args<N>): Promise<Answer<N>> {
    const f = factOf(name), a = (ask ?? {}) as Extra & { body?: unknown }, write = f.method !== 'GET', headers: Record<string, string> = { accept: f.raw === 'out' ? '*/*' : 'application/json' };
    if (write) headers['idempotency-key'] = a.key ?? newId('key');
    const who = d.who?.(); if (who) headers['x-account'] = who;
    const bytes = f.raw === 'in', type = bytes ? a.body instanceof Blob && a.body.type || 'application/octet-stream' : a.body !== undefined && 'application/json'; if (type) headers['content-type'] = type;
    const init = { method: f.method, headers, credentials: 'same-origin' as const, body: a.body === undefined ? undefined : bytes ? a.body as Blob : JSON.stringify(a.body) }, url = addressOf(name, ...([ask] as Args<N>));
    let r: Response; const from = Date.now();
    // (a dropped connection is tried once more: the key makes sure a write is done once. So is a read that went wrong there, as one does while a new version's arriving, after a second or two so that not everybody asks at once; but not one whose answer is settled, or took long to come, or says to wait longer than a moment)
    for (let i = 0; ; i++) try {
      const late = AbortSignal.timeout(slow[name] ?? 30e3); r = await d.fetch(url, { ...init, signal: a.signal ? AbortSignal.any([a.signal, late]) : late }); if (i || write || ![500, 502, 503].includes(r.status)) break;
      const no = ((await r.clone().json().catch(() => null)) as { error?: { code?: string; retry?: number } } | null)?.error; if ((no?.retry ?? 0) > 5 || no?.code?.startsWith('source_') || Date.now() - from > 5e3) break; await pause(1e3 + Math.random() * 1e3);
    } catch (e) {
      if (a.signal?.aborted) throw e;
      if (i || (write && f.open) || bytes || (e as Error).name === 'TimeoutError') { d.reached?.(false); throw new CallFailed('offline'); }
      await pause(300);
    }
    d.reached?.(true);
    if (r.ok && f.raw === 'out') return r as Answer<N>;
    let body: unknown; try { body = r.status === 204 ? null : await r.json(); } catch { if (r.ok) throw new CallFailed('offline'); }
    if (r.ok) return body as Answer<N>;
    const e = (body as { error?: { code?: ErrorCode; message?: string; current?: number; field?: string; retry?: number; request?: string } } | undefined)?.error;
    // (an answer that isn't ours: a gateway's own page, or a network that wants signing in to)
    if (!e?.code || !(e.code in messages)) throw new CallFailed(r.status === 429 ? 'slow_down' : r.status >= 500 ? 'busy' : 'broken');
    // (an address with a part that can't be one, as when a link's been cut short, is of something that isn't here: trying again wouldn't help)
    if (!write && e.code === 'bad_request' && e.field && e.field in ((ask as { params?: object })?.params ?? {})) throw new CallFailed('not_found');
    const { message, ...more } = e; throw new CallFailed(e.code, message, more);
  };
}
