// The status page at an address of its own on this computer, for a test in a real browser: its own answer and files, with nothing of InFlite's running.
import { createServer } from 'node:http'; import { mkdtempSync, readFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { testDb } from '@inflite/server/testing.ts'; import { build } from '../../../tools/build-status.mjs'; import type { Env } from '../src/env.ts'; import { drawn } from './drawn.ts';

export interface Served { url: string; env: Env; /** what time it is there, when it isn't now */ at: { now: number | null; /** it doesn't answer at all */ gone: boolean }; /** its tables, empty again */ empty(): D1Database; stop(): void }
export async function serve(): Promise<Served> {
  const { answer } = await drawn(true), to = build(mkdtempSync(join(tmpdir(), 'status-'))), fresh = () => testDb(join(import.meta.dirname, '../migrations')), type: Record<string, string> = { js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/manifest+json', json: 'application/json' }, at: Served['at'] = { now: null, gone: false };
  const env = { DB: fresh(), KEEP_KEY: 'k'.repeat(40), RP_ID: 'localhost', WATCHES: 'https://two.example', ASSETS: { async fetch(r: Request) { const f = new URL(r.url).pathname; try { return new Response(readFileSync(join(to, f)), { headers: { 'content-type': type[f.split('.').pop()!] ?? 'text/plain' } }); } catch { return new Response(null, { status: 404 }); } } } } as unknown as Env;
  const s = createServer((q, w) => { if (at.gone) { q.socket.destroy(); return; } const all: Buffer[] = []; q.on('data', (d: Buffer) => all.push(d)); q.on('end', () => void (async () => {
    const r = await answer(new Request(env.OWN + q.url, { method: q.method, headers: q.headers as Record<string, string>, ...(all.length && { body: Buffer.concat(all) }) }), env, { waitUntil() {} }, at.now ?? Date.now()), body = Buffer.from(await r.arrayBuffer()); w.writeHead(r.status, Object.fromEntries(r.headers)); w.end(body);
  })()); });
  await new Promise<void>((ok) => { s.listen(0, '127.0.0.1', ok); }); env.OWN = env.ORIGINS = `http://localhost:${(s.address() as { port: number }).port}`;
  return { url: env.OWN, env, at, empty: () => env.DB = fresh(), stop: () => { s.closeAllConnections(); s.close(); rmSync(to, { recursive: true, force: true }); } };
}
