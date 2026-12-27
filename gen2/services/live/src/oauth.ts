// Signing in to someone else's service: OAuth 2 with PKCE. The state is 32 random bytes, kept only as a hash, good for
// ten minutes and one use, and belongs to the account and the connection that asked.
import { SignedOut, TryLater, type SignIn } from '@inflite/contract';
import { b64u, hashText, keep, reveal, secret } from '@inflite/server';
import { after, reach } from './safe.ts';
import { setting, type Deps, type Env } from './types.ts';

export type OAuth = Extract<SignIn, { how: 'oauth' }>;
export interface Tokens { access: string; refresh?: string; /** when it stops working, if the service said */ until?: number; /** what they agreed to, if it said: they may have left some of it unticked */ scope?: string }
const LIVES = 600e3;
export const challenge = async (verifier: string) => b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));

export async function goTo(env: Env, account: string, connection: string, s: OAuth, back: string, now: number, more: Record<string, string> = {}): Promise<string> {
  const state = secret(32), verifier = secret(48), hash = await hashText(state);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM oauth WHERE (account = ?1 AND connection = ?2) OR expires < ?3').bind(account, connection, now),
    env.DB.prepare('INSERT INTO oauth (hash, account, connection, verifier, back, expires) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(hash, account, connection, await keep(env.KEEP_KEY, 'oauth', `${account} ${connection}`, verifier), back, now + LIVES),
  ]);
  const u = new URL(s.authorize);
  for (const [k, v] of Object.entries({ response_type: 'code', client_id: setting(env, s.id)!, redirect_uri: back, scope: s.scopes.join(' '), state, ...(s.pkce === false ? {} : { code_challenge: await challenge(verifier), code_challenge_method: 'S256' }), ...s.extra, ...more })) u.searchParams.set(k, v);
  return u.href;
}
/** Uses up a state. Null unless it was this account's, for this connection, and in time; whoever brings it, it's gone. */
export async function comeBack(env: Env, account: string, connection: string, state: string, now: number): Promise<{ verifier: string; back: string } | null> {
  const r = await env.DB.prepare('DELETE FROM oauth WHERE hash = ?1 RETURNING account, connection, verifier, back, expires').bind(await hashText(state)).first<{ account: string; connection: string; verifier: string; back: string; expires: number }>();
  if (!r || r.account !== account || r.connection !== connection || r.expires < now) return null;
  return { verifier: await reveal(env.KEEP_KEY, 'oauth', `${account} ${connection}`, r.verifier), back: r.back };
}
async function post(d: Deps, url: string, body: Record<string, string | undefined>): Promise<Response> {
  const host = new URL(url).host, form = new URLSearchParams(); for (const [k, v] of Object.entries(body)) if (v !== undefined) form.set(k, v);
  // (never follows a redirect: it would carry the secret somewhere else)
  try { return await reach(d, url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body: form.toString(), redirect: 'manual' }, { check: (u) => { if (u.host !== host) throw new Error('elsewhere'); }, wait: 15000, most: 256 * 1024 }); }
  catch { throw new TryLater(120, 'its sign-in isn’t answering'); }
}
async function tokens(d: Deps, r: Response, old?: string): Promise<Tokens> {
  if (r.status === 429 || r.status >= 500) throw new TryLater(after(r, d.now()), 'its sign-in isn’t answering');
  const b = await r.json().catch(() => null) as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown; scope?: unknown; error?: unknown } | null;
  // (our own settings are wrong: nothing the person can do by signing in again)
  if (b?.error === 'invalid_client' || b?.error === 'unauthorized_client') throw new TryLater(3600, 'its sign-in won’t take InFlite');
  if (!r.ok || typeof b?.access_token !== 'string' || !b.access_token) throw new SignedOut();
  const lasts = Number(b.expires_in);
  return { access: b.access_token, refresh: typeof b.refresh_token === 'string' && b.refresh_token ? b.refresh_token : old, until: Number.isFinite(lasts) && lasts > 0 ? d.now() + lasts * 1000 : undefined, ...typeof b.scope === 'string' ? { scope: b.scope } : {} };
}
const client = (env: Env, s: OAuth) => ({ client_id: setting(env, s.id), client_secret: setting(env, s.secret) });
export const exchange = async (env: Env, d: Deps, s: OAuth, code: string, verifier: string, back: string) => tokens(d, await post(d, s.token, { grant_type: 'authorization_code', code, redirect_uri: back, ...client(env, s), code_verifier: s.pkce === false ? undefined : verifier }));
export const renew = async (env: Env, d: Deps, s: OAuth, refresh: string) => tokens(d, await post(d, s.token, { grant_type: 'refresh_token', refresh_token: refresh, ...client(env, s) }), refresh);
/** Tells the service to forget InFlite. It may not answer; the connection ends here all the same. */
export async function revoke(env: Env, d: Deps, s: OAuth, t: Tokens) {
  if (s.revoke && s.letsGo === 'delete') try {
    // (it goes by the sign-in itself, which may have run out since it was last used)
    const now = t.until && t.until - 60e3 < d.now() && t.refresh ? await renew(env, d, s, t.refresh) : t, host = new URL(s.revoke).host;
    await (await reach(d, s.revoke, { method: 'DELETE', headers: { authorization: `Bearer ${now.access}`, accept: 'application/json' }, redirect: 'manual' }, { check: (u) => { if (u.host !== host) throw new Error('elsewhere'); }, wait: 15000, most: 256 * 1024 })).body?.cancel(); return;
  } catch { return; }
  if (s.revoke) await post(d, s.revoke, { token: t.refresh ?? t.access, ...client(env, s) }).then((r) => r.body?.cancel()).catch(() => {});
}
