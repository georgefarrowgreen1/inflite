// Asking a service that speaks JSON, and telling its ways of saying no apart: wait, sign in again, or this can't be done.
import { Refused, SignedOut, TryLater, type Api } from '@inflite/contract';
export interface Said<T> { status: number; body: T }
/** A service's own words for "not so fast", which some say with a 403. */
export const slow = /rate.?limit|quota|too.?many|throttl/i;
// (leave for one file isn't leave for the service: Google says insufficientFilePermissions of a file that's somebody else's now)
const unsigned = /insufficient(?!FilePermissions)|scope|invalid_grant|authError/i;
/** `take`: statuses the caller knows what to do about. `no`: what to tell a person when it won't take a change; without it, an answer that isn't one is a fault. */
export async function json<T>(api: Api, url: string, o: { method?: string; body?: unknown; headers?: Record<string, string>; take?: number[]; no?: string } = {}): Promise<Said<T>> {
  const r = await api.fetch(url, { method: o.method ?? 'GET', headers: { accept: 'application/json', ...(o.body === undefined ? {} : { 'content-type': 'application/json' }), ...o.headers }, ...(o.body === undefined ? {} : { body: JSON.stringify(o.body) }) });
  const text = r.status === 204 ? '' : await r.text(); let body: unknown; try { body = text ? JSON.parse(text) : {}; } catch { body = undefined; }
  if (r.ok) { if (!body || typeof body !== 'object') throw new TryLater(300, 'an answer that wasn’t one'); return { status: r.status, body: body as T }; }
  if (r.status === 401) throw new SignedOut();
  if (r.status >= 500 || r.status === 408 || r.status === 429 || (r.status === 403 && slow.test(text))) throw new TryLater(r.status === 403 ? 120 : 300, `it answered ${r.status}`);
  if (o.take?.includes(r.status)) return { status: r.status, body: (body ?? {}) as T };
  if (r.status === 403 && unsigned.test(text)) throw new SignedOut('it wasn’t given leave for that');
  if (o.no) throw new Refused('cannot', o.no);
  throw Object.assign(new Error(`answered ${r.status}`), { status: r.status });
}
