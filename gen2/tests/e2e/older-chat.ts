// The stand-in for InFlite 1.0 (tools/older) at a port of its own, for the whole stack to go by as if a real one ran beside it: no
// GEN1_STATE, and its clock, its faults and what it tells people of are in the test's hands.
//
//   const old = await olderBeside({ chat });  await stack({ gen1: old.folder, vars: { live: { MOVES: 'chat:all' } } })
//   await old.g.order({ area: 'chat', do: 'fill' })     as tools/older/index.mjs has it, with state() and noted() too
//   old.ahead(2 * DAY)                                  its clock goes on, and nobody else's
//   old.told('maya')                                    what it would tell her of, as its own settings have it
//   old.shut.add('ada')                               InFlite can't have her chats from it just now, though her own browser can
//   await old.stop()
import { createServer } from 'node:http'; import type { AddressInfo } from 'node:net'; import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import * as chat from '../../tools/older/chat.mjs'; import { older } from '../../tools/older/index.mjs';

/** Chat's part of `today/notify`. */
export interface Tells { kinds: Record<string, boolean>; emails: Record<string, boolean>; names: boolean }
export interface Told { did: string; holds: Record<string, number>; first: Record<string, number>; people: Record<string, boolean>; noted: Record<string, number> }
/** An area's own store there. */
export interface Held { get<T = unknown>(k: string): T | undefined; put(k: string, v: unknown): void; delete(k: string): void; list<T = unknown>(from?: string): [string, T][]; who(r: Request): { who: string; id: string } | null }
export interface OlderBeside { folder: string; g: { order(o: { area: string; do: 'fill' | 'late' | 'stop' | 'back'; as?: string; after?: number; times?: number | null }): Promise<Told>; noted(): Record<string, number>; state(area: string): Held }; ahead(ms: number): void; now(): number; told(who: string): Tells; shut: Set<string>; asked: string[]; stop(): Promise<void> }

const KEY = 'a-key-that-opens-only-the-stand-in-1234', NOTIFY = '/api/account/today/notify';
/** `areas`: which of tools/older's it has. */
export async function olderBeside(areas: Record<string, unknown> = { chat }): Promise<OlderBeside> {
  let on = 0; const now = () => Date.now() + on, g = older(areas as Parameters<typeof older>[0], { key: KEY, now }) as unknown as OlderBeside['g'] & { fetch(at: string, i?: RequestInit): Promise<Response> }, tells = new Map<string, Tells>(), asked: string[] = [], shut = new Set<string>();
  const told = (who: string) => { let t = tells.get(who); if (!t) tells.set(who, t = { kinds: { messages: true, landed: true, asks: true }, emails: { messages: true }, names: true }); return t; };
  /** As functions/api/account/today/notify.js has it: `email` is all of them at once. */
  const notify = async (r: Request): Promise<Response> => {
    const p = g.state(Object.keys(areas)[0]!).who(r); if (!p) return Response.json({ error: 'Not signed in.' }, { status: 401 }); const t = told(p.who);
    if (r.method === 'PATCH') { const b = ((await r.json()) as { chat?: Record<string, unknown> & { emails?: Record<string, boolean> } }).chat ?? {}; for (const k in t.kinds) if (typeof b[k] === 'boolean') t.kinds[k] = b[k]; if (typeof b.email === 'boolean') for (const k in t.emails) t.emails[k] = b.email; Object.assign(t.emails, b.emails); }
    return Response.json({ chat: { on: 1, ...t } });
  };
  const answer = async (at: string, init: RequestInit): Promise<Response> => {
    const { pathname } = new URL(at); if (pathname === NOTIFY) return notify(new Request(at, init));
    if (shut.size && pathname.startsWith('/api/pigeon/') && !new Headers(init.headers).get('user-agent')?.startsWith('Mozilla')) { const p = g.state('chat').who(new Request(at, init)); if (p && shut.has(p.who)) return new Response('<h1>Back soon</h1>', { status: 503, headers: { 'content-type': 'text/html' } }); } return g.fetch(at, init);
  };
  const server = createServer((q, a) => {
    const parts: Buffer[] = []; q.on('data', (x: Buffer) => parts.push(x)).on('end', () => void (async () => {
      const at = `http://${q.headers.host}${q.url}`, init: RequestInit = { method: q.method!, headers: Object.entries(q.headers).flatMap(([k, v]) => v === undefined ? [] : [[k, String(v)] as [string, string]]), ...(q.method === 'GET' || q.method === 'HEAD' ? {} : { body: Buffer.concat(parts) }) };
      asked.push(`${q.method} ${new URL(at).pathname}`); const r = await answer(at, init); a.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()));
    })().catch((e: unknown) => { a.writeHead(500).end(String(e)); }));
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok)); const { port } = server.address() as AddressInfo, folder = mkdtempSync(join(tmpdir(), 'older-')), nobody = { id: '', name: '', handle: '', email: '', password: '', cookie: '', ip: '' };
  writeFileSync(join(folder, 'accounts.json'), JSON.stringify({ at: Date.now(), hub: `http://ifl.test:${port}`, src: { gf: '' }, admin: nobody, member: nobody, ports: Object.fromEntries(['account', 'chat', 'weather', 'fitness', 'finance', 'email', 'auth', 'ifl', 'front'].map((x) => [x, port])), keys: { hub: 'nobody-asks-with-this', gen2: KEY } })); writeFileSync(join(folder, 'up'), '');
  return { folder, g, now, told, shut, asked, ahead: (ms) => { on += ms; }, async stop() { server.closeAllConnections(); await new Promise<void>((ok) => { server.close(() => ok()); }); rmSync(folder, { recursive: true, force: true }); } };
}
