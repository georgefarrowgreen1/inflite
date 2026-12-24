// The way to the first generation while both run: its own routes, asked as this person, through a service binding.
// Gen 2 never opens Gen 1's databases. What Gen 1 has no route for is in its functions/_gen2.js, behind GEN2_KEY.
import { Refused, type Actor } from '@inflite/contract';
export interface Gen1Env { GEN1?: { fetch(r: Request | string, init?: RequestInit): Promise<Response> }; GEN2_KEY?: string }
const HOSTS = { account: 'https://account.inflite.ai', chat: 'https://chat.inflite.ai', weather: 'https://weather.inflite.ai', fitness: 'https://fitness.inflite.ai', markets: 'https://finance.inflite.ai' } as const;
export type Gen1Host = keyof typeof HOSTS;
/** `path` starts at the site's root: '/api/account/today/boot'. */
export async function gen1Fetch(env: Gen1Env, actor: Actor | null, host: Gen1Host, path: string, init: RequestInit = {}, wait = 12000): Promise<Response> {
  if (!env.GEN1) throw new Refused('source_down', 'The first generation isn’t connected here.');
  const h = new Headers(init.headers); const base = HOSTS[host];
  if (!h.has('origin')) h.set('origin', host === 'account' ? 'https://inflite.ai' : base);
  if (!h.has('accept')) h.set('accept', 'application/json');
  if (actor?.gen1) { h.set('cookie', `__Secure-account=${actor.gen1.cookie}`); if (host === 'account' && !h.has('x-inflite-owner')) h.set('x-inflite-owner', actor.gen1.id); if (host === 'chat' && actor.gen1.bearer) h.set('authorization', `Bearer ${actor.gen1.bearer}`); }
  if (typeof init.body === 'string' && !h.has('content-type')) h.set('content-type', 'application/json');
  try { return await env.GEN1.fetch(base + path, { ...init, headers: h, redirect: 'manual', signal: AbortSignal.timeout(wait) }); }
  catch { throw new Refused('source_down'); }
}
export async function gen1Json<T>(env: Gen1Env, actor: Actor | null, host: Gen1Host, path: string, init?: RequestInit): Promise<T> {
  const r = await gen1Fetch(env, actor, host, path, init), text = await r.text().catch((): never => { throw new Refused('source_down'); }); let b: { error?: string; field?: string } | null = null; try { b = JSON.parse(text); } catch { /* not JSON: an outage page */ }
  if (r.ok && b !== null) return b as T;
  if (r.status === 401) throw new Refused('source_signed_out'); if (r.status === 404) throw new Refused('not_found'); if (r.status === 409) throw new Refused('changed_elsewhere', b?.error); if (r.status === 429) throw new Refused('slow_down', b?.error, { retry: 60 });
  if (r.status >= 400 && r.status < 500 && b?.error) throw new Refused('cannot', b.error, { field: b.field });
  throw new Refused('source_down');
}
/** What only InFlite may ask there, with its key: `what` is a name under /api/account/gen2/. Null when that generation hasn't been taught it. What it answers may be a key to someone's things: it's never logged. */
export async function gen1Keyed<T>(env: Gen1Env, what: string, body: Record<string, unknown>): Promise<T | null> {
  if (!env.GEN2_KEY) return null;
  const r = await gen1Fetch(env, null, 'account', `/api/account/gen2/${what}`, { method: 'POST', body: JSON.stringify(body), headers: { 'x-gen2-key': env.GEN2_KEY } });
  if (r.status === 404 || r.status === 405) return null; if (r.status === 429) throw new Refused('slow_down', undefined, { retry: 60 });
  const b = r.ok ? await r.json().catch(() => null) as T | null : null; if (b === null || typeof b !== 'object') throw new Refused('source_down'); return b;
}
