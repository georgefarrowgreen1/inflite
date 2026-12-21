// Reaching out safely. A connector may reach only the hosts it lists. An address a person typed (a calendar link, a
// webhook, a CalDAV or IMAP server) must be a public one: no IP addresses, no names that mean somewhere inside, no
// odd ports, and nothing that resolves to a private address. Every redirect is checked again, as if it were the first.
// (A Worker can't pin the address it looked up, so a name could still change between the look and the fetch; the
// network it runs in has no way to anyone's private addresses, which is the second wall.)
import { Refused, TryLater } from '@inflite/contract';
import type { Deps } from './types.ts';

const INSIDE = /(^|\.)(localhost|localdomain|local|internal|intranet|private|corp|home|lan|arpa|onion|invalid|inflite\.ai)$/;
const cannot = (m: string) => new Refused('cannot', m);
/** The host of an address that could be public, or a refusal that says what's wrong with it. */
export function publicHost(name: string): string {
  const h = name.toLowerCase().replace(/\.$/, '');
  if (/^[\d.]+$/.test(h) || h.includes(':') || h.startsWith('[')) throw cannot('Use a name, not a number, for that address.');
  if (h.length > 253 || !/^([a-z0-9_]([a-z0-9_-]*[a-z0-9])?\.)+[a-z]([a-z0-9-]*[a-z0-9])?$/.test(h) || INSIDE.test(h)) throw cannot('InFlite can’t reach that address.');
  return h;
}
export function publicUrl(text: string): URL {
  let u: URL; try { u = new URL(text.trim().replace(/^webcals?:/i, 'https:')); } catch { throw cannot('That isn’t a web address.'); }
  if (u.protocol !== 'https:') throw cannot('That address needs to start with https.');
  if (u.username || u.password) throw cannot('Leave the name and password out of the address.');
  if (u.port) throw cannot('InFlite can’t reach that address: it has a port number in it.');
  publicHost(u.hostname); return u;
}
const V4: [number, number][] = ([['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]] as const).map(([a, bits]) => [v4(a)!, bits]);
function v4(a: string): number | null { const p = a.split('.').map(Number); return p.length === 4 && p.every((n) => Number.isInteger(n) && n >= 0 && n < 256) ? p.reduce((x, n) => x * 256 + n, 0) : null; }
/** Whether an address is one anyone on the internet could reach. What can't be read isn't. */
export function isPublic(address: string): boolean {
  const n = v4(address); if (n !== null) return !V4.some(([base, bits]) => Math.floor(n / 2 ** (32 - bits)) === Math.floor(base / 2 ** (32 - bits)));
  const m = /^([0-9a-f]{1,4}):([0-9a-f]{0,4})/i.exec(address); if (!m || !address.includes(':')) return false;
  const a = parseInt(m[1]!, 16), b = parseInt(m[2] || '0', 16);
  // (only global unicast, 2000::/3, without the ranges that carry a v4 address inside or are only for examples)
  return a >= 0x2000 && a <= 0x3fff && a !== 0x2002 && !(a === 0x2001 && (b < 0x200 || b === 0xdb8)) && !(a === 0x3fff && b < 0x1000);
}
/** Refuses a name with no address, or with any address that isn't public. */
export async function checkHost(d: Pick<Deps, 'lookup'>, name: string): Promise<void> {
  const h = publicHost(name); let all: string[];
  try { all = await d.lookup(h); } catch { throw new TryLater(300, 'names aren’t being looked up'); }
  if (!all.length) throw cannot('InFlite can’t find that address.');
  if (!all.every(isPublic)) throw cannot('InFlite can’t reach that address.');
}
/** Names looked up over HTTPS, as a Worker must. */
export const lookup = (get: Deps['fetch']): Deps['lookup'] => async (host) => {
  const one = async (type: string, n: number) => {
    const r = await get(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error('lookup'); const a = await r.json() as { Status: number; Answer?: { type: number; data: string }[] };
    if (a.Status !== 0 && a.Status !== 3) throw new Error('lookup');
    return (a.Answer ?? []).filter((x) => x.type === n).map((x) => x.data);
  };
  return (await Promise.all([one('A', 1), one('AAAA', 28)])).flat();
};
/** `*.example.com` is any address under it. (`*` is a connector for addresses people type: see `checkHost`.) */
export const listed = (host: string, hosts: string[]) => hosts.some((p) => p !== '*' && (p.startsWith('*.') ? host.endsWith(p.slice(1)) : host === p));

export class TooBig extends Error { constructor() { super('too big'); this.name = 'TooBig'; } }
/** The same answer, stopped if it goes on too long. */
function limited(r: Response, most: number, url: string): Response {
  if (Number(r.headers.get('content-length') ?? 0) > most) { r.body?.cancel().catch(() => {}); throw new TooBig(); }
  let n = 0;
  const body = r.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({ transform(chunk, c) { n += chunk.byteLength; if (n > most) c.error(new TooBig()); else c.enqueue(chunk); } }));
  const out = new Response(body ?? null, { status: r.status, statusText: r.statusText, headers: r.headers });
  Object.defineProperty(out, 'url', { value: url }); return out;
}
const MOVED = [301, 302, 303, 307, 308], PLAIN = ['accept', 'accept-language', 'content-type', 'depth', 'if-modified-since', 'if-none-match', 'prefer', 'range', 'user-agent'];
export interface Reach {
  /** throws if this address may not be reached; asked again for every redirect */
  check(u: URL): Promise<void> | void;
  /** adds a sign-in, for the hosts it's meant for */
  sign?(u: URL, h: Headers): void;
  /** whether a redirect between these two keeps what the first was sent; otherwise only plain headers go on */
  together?(from: URL, to: URL): boolean;
  signal?: AbortSignal; wait?: number; most?: number; hops?: number;
}
export async function reach(d: Pick<Deps, 'fetch'>, url: string, init: RequestInit, o: Reach): Promise<Response> {
  let u = new URL(url), method = (init.method ?? 'GET').toUpperCase(), body = init.body, headers = new Headers(init.headers);
  const signals = [AbortSignal.timeout(o.wait ?? 30000), o.signal, init.signal].filter((s): s is AbortSignal => !!s), signal = AbortSignal.any(signals);
  for (let hop = 0; ; hop++) {
    if (u.protocol !== 'https:' || u.username || u.password || u.port) throw cannot('InFlite can’t reach that address.');
    await o.check(u); signal.throwIfAborted();
    const h = new Headers(headers); o.sign?.(u, h);
    const r = await d.fetch(u.href, { method, headers: h, body, redirect: 'manual', signal }), to = MOVED.includes(r.status) && init.redirect !== 'manual' ? r.headers.get('location') : null;
    if (!to) return limited(r, o.most ?? 32 * 1024 * 1024, u.href);
    r.body?.cancel().catch(() => {});
    if (hop >= (o.hops ?? 5)) throw cannot('That address keeps sending InFlite somewhere else.');
    let next: URL; try { next = new URL(to, u); } catch { throw cannot('That address sends InFlite nowhere.'); }
    if ((r.status === 303 && method !== 'HEAD') || (r.status < 303 && method === 'POST')) { method = 'GET'; body = undefined; headers.delete('content-type'); headers.delete('content-length'); }
    else if (body instanceof ReadableStream) throw new TryLater(300, 'moved while sending');
    if (next.origin !== u.origin && !o.together?.(u, next)) { const some = new Headers(); for (const k of PLAIN) { const v = headers.get(k); if (v !== null) some.set(k, v); } headers = some; }
    u = next;
  }
}
/** Retry-After, in seconds or as a date. */
export function after(r: Response, now: number, otherwise = 300): number {
  const v = r.headers.get('retry-after'), s = v === null ? NaN : /^\d+$/.test(v.trim()) ? Number(v) : (Date.parse(v) - now) / 1000;
  return Number.isFinite(s) ? Math.min(86400, Math.max(10, Math.ceil(s))) : otherwise;
}
