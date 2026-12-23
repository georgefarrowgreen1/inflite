// The stand-in for the first generation (tools/older), running beside a whole InFlite 2 as the real one does: what staging has,
// on this machine, to practise moving with.
//
//   const g = await standIn({ diary });                        everything in it, filled; and a folder for the stack to find it by
//   s = await stack({ gen1: g.folder, vars: { live: { MOVES: 'diary:all' } } });
//   await join(d, await s.invite(), 'Maya');                   whoever joins as Maya, Tom or Ada has their things there
//   await g.order({ area: 'diary', do: 'late' });              as tools/practice.mjs says it;  g.state('diary')  one area's part
//   await g.stop();
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { createServer, type IncomingMessage, type Server } from 'node:http'; import type { AddressInfo } from 'node:net'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { older, type Area, type Older, type State } from '../../tools/older/index.mjs';
import type { Gen1 } from './stack.ts';

/** `asked`: every address it was asked for so far, as 'GET /api/…'. */
export interface StandIn { folder: string; order: Older['order']; as: Older['as']; state(area: string): State; noted: Older['noted']; asked: string[]; stop(): Promise<void> }
/** Its addresses there, each a port of its own here, so that an area can tell them apart. */
const AT = { ifl: 'inflite.ai', account: 'account.inflite.ai', chat: 'chat.inflite.ai', weather: 'weather.inflite.ai', fitness: 'fitness.inflite.ai', finance: 'finance.inflite.ai', email: 'email.inflite.ai' };
const whole = async (r: IncomingMessage) => { const all: Buffer[] = []; for await (const x of r) all.push(x as Buffer); return Buffer.concat(all); };
export async function standIn(areas: Record<string, Area>, o: { now?: () => number } = {}): Promise<StandIn> {
  const keys = { gen2: 'the-key-a-practice-has', hub: 'and-its-other-one' }, g = older(areas, { key: keys.gen2, ...o }), asked: string[] = [], servers: Server[] = [], ports: Record<string, number> = {}; for (const area of Object.keys(areas)) await g.order({ area, do: 'fill' });
  for (const [name, host] of Object.entries(AT)) {
    const server = createServer((q, a) => void (async () => {
      const body = await whole(q), h = new Headers(); for (const [k, v] of Object.entries(q.headers)) if (v !== undefined && !['host', 'connection', 'content-length', 'transfer-encoding'].includes(k)) h.set(k, String(v)); asked.push(`${q.method} ${q.url}`);
      const r = await g.fetch(`https://${host}${q.url}`, { method: q.method, headers: h, ...body.length && !['GET', 'HEAD'].includes(q.method!) ? { body } : {} }); a.writeHead(r.status, Object.fromEntries(r.headers)); a.end(Buffer.from(await r.arrayBuffer()));
    })().catch((e: Error) => { a.writeHead(500); a.end(e.message); })); servers.push(server);
    // (one that's shut while the stack is about to ask again is a connection reset, now and then)
    server.keepAliveTimeout = 60_000; await new Promise<void>((done) => server.listen(0, '127.0.0.1', done)); ports[name] = (server.address() as AddressInfo).port;
  }
  const folder = mkdtempSync(join(tmpdir(), 'inflite2-older-')), nobody = { id: '', name: '', handle: '', email: '', password: '', cookie: '', ip: '' }; writeFileSync(join(folder, 'accounts.json'), JSON.stringify({ at: Date.now(), hub: 'https://inflite.ai', src: { gf: '' }, admin: nobody, member: nobody, ports, keys } satisfies Gen1)); writeFileSync(join(folder, 'up'), '');
  return { folder, order: g.order, as: g.as, state: g.state, noted: g.noted, asked, async stop() { for (const x of servers) { x.closeAllConnections(); await new Promise((done) => x.close(done)); } rmSync(folder, { recursive: true, force: true }); } };
}
