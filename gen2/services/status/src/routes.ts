// What's at the status page's address: its own table and its pages, and nothing that's for the services.
import type { StatusNow } from '@inflite/contract';
import type { Env } from './env.ts';
import { shown } from './list.ts';

const SAFE = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'strict-transport-security': 'max-age=31536000', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'" };
/** Before it's ever looked: it can't tell, and never says that all's well. */
export const nothingYet = (): StatusNow => ({ at: null, state: 'unknown', say: 'We can’t tell just now', parts: shown.map((p) => ({ id: p.id, name: p.name, state: 'unknown', group: p.group })) });
export async function answer(r: Request, _env: Env, _ctx: Pick<ExecutionContext, 'waitUntil'>): Promise<Response> {
  const at = new URL(r.url).pathname, read = r.method === 'GET' || r.method === 'HEAD', send = (body: string, type: string, status = 200, more: HeadersInit = {}) => new Response(r.method === 'HEAD' ? null : body, { status, headers: { ...SAFE, 'content-type': `${type}; charset=utf-8`, ...more } });
  if (read && at === '/now.json') return send(JSON.stringify(nothingYet()), 'application/json', 200, { 'access-control-allow-origin': '*' });
  if (read && at === '/') return send('InFlite: Status\n\nWe can’t tell just now. Nothing’s been looked at yet.\n', 'text/plain');
  return send('There’s nothing at that address.\n', 'text/plain', 404);
}
