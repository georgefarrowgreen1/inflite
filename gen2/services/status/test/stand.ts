// Pretend halves of what others make: the owner's side, signed in with any passkey, what takes a browser that asks, and what looks, which asks
// nobody and can't tell. They do the least that the page can be shown to work with, in the tables as they are.
import { Refused, StatusBrowser, statusRoutes } from '@inflite/contract';
import { hashText } from '@inflite/server';
import type { Env } from '../src/env.ts';
import { shown } from '../src/list.ts';
import type { Look } from '../src/save.ts';
export { inside } from '../src/owner.ts';

const run = (env: Env, sql: string, ...v: unknown[]) => env.DB.prepare(sql).bind(...v).run(), SEAT = '__Host-status=stand', json = (x: unknown, cookie?: string) => new Response(JSON.stringify(x), { headers: { 'content-type': 'application/json', ...(cookie && { 'set-cookie': cookie }) } });
export const signedIn = async (r: Request) => (r.headers.get('cookie') ?? '').includes(SEAT);
export async function owner(r: Request, env: Env): Promise<Response | null> {
  const at = new URL(r.url).pathname, is = `${r.method} ${at}`, body = r.body && r.method !== 'GET' ? await r.json() as never : null, id = decodeURIComponent(at.split('/')[3] ?? ''), now = Date.now();
  if (is === 'POST /owner/start') return json({ options: { challenge: 'AAAA', rpId: 'localhost', allowCredentials: [], userVerification: 'required' } }); if (is === 'POST /owner') return json({ ok: true }, `${SEAT}; Path=/; Secure; HttpOnly; SameSite=Strict`);
  if (!await signedIn(r)) return new Response(JSON.stringify({ error: { code: 'signed_out', message: 'Sign in again with your passkey.', request: 'req_1' } }), { status: 401, headers: { 'content-type': 'application/json' } });
  if (is === 'DELETE /owner') return json({ ok: true }, `${SEAT}; Path=/; Secure; Max-Age=0`); if (is === 'POST /owner/test') return json({ push: 2, email: true });
  if (at === '/owner/first') { const b = body as unknown as { endpoint: string }; await run(env, r.method === 'PUT' ? 'INSERT INTO subs (hash, sub, own, made) VALUES (?1, ?1, 1, ?2) ON CONFLICT DO UPDATE SET own = 1' : 'UPDATE subs SET own = 0 WHERE hash = ?1 AND ?2 > 0', await hashText(b.endpoint), now); return json({ ok: true }); }
  if (is === 'POST /owner/incidents') { const b = statusRoutes['owner.open'].body.parse(body), i = `i_${now}`; await run(env, "INSERT INTO incidents (id, kind, title, parts, started) VALUES (?1, 'hand', ?2, ?3, ?4)", i, b.title, JSON.stringify(b.parts), now); await run(env, "INSERT INTO updates (incident, at, kind, words, own) VALUES (?1, ?2, 'looking', ?3, 1)", i, now, b.words); return json({ id: i }); }
  if (is === 'POST /owner/works') { const b = statusRoutes['owner.plan'].body.parse(body); await run(env, 'INSERT INTO works (id, title, words, parts, starts, ends) VALUES (?1, ?2, ?3, ?4, ?5, ?6)', `w_${now}`, b.title, b.words ?? null, JSON.stringify(b.parts), Date.parse(b.from), Date.parse(b.to)); return json({ id: `w_${now}` }); }
  if (at.startsWith('/owner/works/')) { await run(env, 'UPDATE works SET cancelled = ?2 WHERE id = ?1', id, now); return json({ ok: true }); } if (at.endsWith('/real')) { await run(env, 'UPDATE incidents SET real = ?2 WHERE id = ?1', id, Number((body as unknown as { real: boolean }).real)); return json({ ok: true }); }
  if (/^\/owner\/incidents\/[^/]+$/.test(at)) { const b = statusRoutes['owner.say'].body.parse(body); await run(env, 'INSERT INTO updates (incident, at, kind, words, own) VALUES (?1, ?2, ?3, ?4, 1)', id, now, b.kind, b.words); if (b.kind === 'over') await run(env, 'UPDATE incidents SET ended = ?2 WHERE id = ?1', id, now); return json({ ok: true }); }
  return null;
}

export const keyOf = async (_env: Env) => 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM';
export async function take(env: Env, b: ReturnType<typeof StatusBrowser['parse']>, wants: { parts: string[]; works: boolean }, _from: string, now: number): Promise<void> {
  if (b.endpoint.includes('gone')) throw new Refused('cannot', 'This browser’s notification service wouldn’t take it. Try again, or use the feed.');
  await run(env, 'INSERT INTO subs (hash, sub, parts, works, made) VALUES (?1, ?1, ?2, ?3, ?4) ON CONFLICT DO UPDATE SET parts = ?2, works = ?3', await hashText(b.endpoint), JSON.stringify(wants.parts), Number(wants.works), now);
}
export const stop = async (env: Env, endpoint: string) => { await run(env, 'DELETE FROM subs WHERE hash = ?1', await hashText(endpoint)); };
export const look = async (): Promise<Look[]> => shown.map((p) => ({ part: p.id, state: 'unknown', ms: null, why: null }));
