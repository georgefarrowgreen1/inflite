// InFlite's real addresses, on this machine: a browser is taken to https://1.2-next.inflite.ai or https://weather.inflite.ai and one server here answers for
// them all, as Cloudflare would. What's laid (tools/doors.mjs) decides who's asked: InFlite 2's own Workers, or the first InFlite. It's changed as it's changed
// live, a route at a time, by tools/switch.mjs itself if a test wants, with pages open. So a page, its worker, its cookies and its passkeys meet what they will.
//
//   const g = older(areas, { key }), s = await stack({ as: 'next', gen1: { key, fetch: g.fetch } }), a = await addresses(s, 'next', g.fetch);
//   a.lay('home');  a.back('home');                               all of a step's routes, or none but those that stay
//   await give(siteOf('next'), 'home', { ...a.cloudflare, … })    or the command itself, one route after another
//   await device(a.browser, a.at(a.home))                         someone there, with a browser of their own
import assert from 'node:assert/strict'; import { execFileSync } from 'node:child_process'; import { mkdtempSync, readFileSync, rmSync } from 'node:fs'; import { request, type IncomingMessage, type OutgoingHttpHeaders } from 'node:http'; import { createServer, request as secure } from 'node:https'; import { connect, type AddressInfo, type Socket } from 'node:net'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import type { Run } from '../../tools/cloud.mjs'; import { HOMES, routesOf, THEIRS, whose, type Laid } from '../../tools/doors.mjs'; import type { Ask, Route } from '../../tools/zone.mjs';
import type { Gen1, ServiceName, Stack } from './stack.ts';

/** What each of the live site's Workers was told while 2.inflite.ai was an address of its own, until 3.0.3 took it away: for the tests of people going from there to inflite.ai. */
export const asItWas = (vars: { [S in ServiceName]?: Record<string, string> } = {}): typeof vars => {
  const ORIGIN = 'https://2.inflite.ai', both = `${ORIGIN},https://inflite.ai`, all = `${both},https://weather.inflite.ai`;
  return { ...vars, web: { ORIGIN, ALSO: 'https://inflite.ai,https://weather.inflite.ai', SEND_ON: '7', ...vars.web }, identity: { ORIGINS: all, ...vars.identity }, live: { ORIGIN, ORIGINS: all, ...vars.live }, mail: { ORIGIN, ORIGINS: both, ...vars.mail } };
};
/** `who` answered: a Worker of InFlite 2's, or the first InFlite. */
export interface Asked { who: 'web' | 'doors' | 'first'; status: number; method: string; host: string; path: string }
export interface Addresses {
  /** the address people have had, and InFlite 2's own first one */ home: string; own: string; browser: Browser; /** a stack, for device(), opened at this address */ at(url: string): Stack;
  /** what's laid now */ laid(): Laid[]; lay(step: string, most?: number): void; back(step: string): void;
  /** whether InFlite says that home is where people should be. (A release says so: web's SEND_ON. Here it's when the test does) */ sendsOn: boolean;
  /** everything that was asked, since it was last emptied */ asked: Asked[]; /** answers in place of whoever would, while it gives something */ odd: ((url: URL, who: Asked['who']) => Response | null) | null;
  /** what tools/switch.mjs needs, to do here what it does live */ cloudflare: { run: Run; fetch: typeof fetch; ask: Ask; env: Record<string, string>; pause: number };
  stop(): Promise<void>;
}
/** The first InFlite's page, as its stand-in has it. */
export const theirPage = (p: Page) => p.getByRole('heading', { name: 'The older InFlite, for practice' });
/** Something that may never answer, given up on by its name. */
export async function within<T>(what: string, f: Promise<T>, most = 45_000): Promise<T> { let t: ReturnType<typeof setTimeout>; try { return await Promise.race([f, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error(`no answer: ${what}`)), Math.max(most, 1)); })]); } finally { clearTimeout(t!); } }
export async function until(what: string, f: () => Promise<boolean>, most = 45_000): Promise<void> { let why: unknown; for (const end = Date.now() + most; Date.now() < end;) { if (await within(what, f(), end - Date.now()).catch((e: unknown) => { why = e; return false; })) return; await new Promise((ok) => setTimeout(ok, 150)); } assert.fail(`never: ${what}${why ? ` (${(why as Error).message.slice(0, 300)})` : ''}`); }
const whole = async (r: IncomingMessage) => { const all: Buffer[] = []; for await (const x of r) all.push(x as Buffer); return Buffer.concat(all); };

/** The real first InFlite (tools/gen1.mjs), at the addresses it has live and not at the plain ones it has here. Its sign-in is at inflite.ai as its own front door has it
 *  there, which won't do it anywhere else (today/src/identity.js): /auth and /account are the pages of auth. and account. */
export const firstAs = (g: Gen1) => async (r: Request): Promise<Response> => {
  const u = new URL(r.url), inside = /^inflite\.ai$/.test(u.hostname) ? /^\/(auth|account)(\/.*)$/.exec(u.pathname) : null; if (!/(^|\.)inflite\.ai$/.test(u.hostname)) return new Response(null, { status: 503 }); const there = new URL(g.hub).host, local = (t: string) => t.replace(/https:\/\/((?:\w+\.)?)inflite\.ai/g, `http://$1${there}`), live = (t: string) => t.replaceAll(/http(s?):\/\/((?:\w+\.)?)ifl\.test(:\d+)?/g, 'https://$2inflite.ai');
  const h: Record<string, string> = {}; for (const [k, v] of r.headers) h[k] = k === 'cookie' ? v.replaceAll('__Secure-account=', 'account=') : k === 'origin' || k === 'referer' ? local(v) : v; h.host = `${inside ? `${inside[1]}.` : u.hostname.slice(0, -'inflite.ai'.length)}${there}`; if (inside && h.origin) h.origin = `http://${h.host}`; h['accept-encoding'] = 'identity'; delete h['content-length'];
  const body = r.method === 'GET' || r.method === 'HEAD' ? undefined : Buffer.from(await r.arrayBuffer());
  return new Promise((ok, no) => { request({ host: '127.0.0.1', port: g.ports.front, path: (inside ? inside[2]! : u.pathname) + u.search, method: r.method, headers: { ...h, ...body ? { 'content-length': body.length } : {} } }, (x) => { void whole(x).then((b) => {
    const out = new Headers(); for (const [k, v] of Object.entries(x.headers)) if (!['connection', 'transfer-encoding', 'content-length', 'keep-alive', 'set-cookie'].includes(k)) out.set(k, live(String(v))); for (const c of x.headers['set-cookie'] ?? []) out.append('set-cookie', live(c.replace(/^account=/, '__Secure-account=').replace(/domain=\.?ifl\.test/i, 'Domain=inflite.ai')) + (/;\s*secure/i.test(c) ? '' : '; Secure'));
    ok(new Response([204, 304].includes(x.statusCode!) || r.method === 'HEAD' ? null : /^(text\/|application\/(json|javascript|manifest))/.test(String(x.headers['content-type'] ?? '')) ? live(b.toString('utf8')) : b, { status: x.statusCode, headers: out }));
  }, no); }).on('error', no).end(body); });
};

export async function addresses(s: Stack, site: 'live' | 'next', first: (r: Request) => Promise<Response>): Promise<Addresses> {
  const dir = mkdtempSync(join(tmpdir(), 'names-')), home = `https://${HOMES[site]}`, own = site === 'live' ? 'https://2.inflite.ai' : 'https://2-next.inflite.ai', port = Number(new URL(s.url).port); // (the first InFlite's own Worker has routes over some of its addresses already)
  const theirs = Object.entries(THEIRS[site]).map(([pattern, script], i): Route => ({ id: `t${i}`, pattern, script })); let laid = theirs, n = 0;
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', join(dir, 'k'), '-out', join(dir, 'c'), '-days', '2', '-subj', '/CN=practice.example'], { stdio: 'ignore' });
  const who = (url: string): Asked['who'] => { if (url.startsWith(`${own}/`)) return 'web'; const w = whose(site, url, laid)?.replace(/^inflite2-(next-)?/, ''); return w === 'web' || w === 'doors' ? w : 'first'; };
  // (Miniflare's own way of being told which address it was, and which Worker has it)
  const told = (url: string, to: string, q: IncomingMessage): OutgoingHttpHeaders => ({ ...q.headers, 'mf-original-url': url, 'mf-route-override': to }), urlOf = (q: IncomingMessage) => `https://${q.headers.host}${q.url}`;
  const server = createServer({ key: readFileSync(join(dir, 'k')), cert: readFileSync(join(dir, 'c')) }, (q, r) => {
    const url = urlOf(q), u = new URL(url), to = who(url), note = (status: number) => { a.asked.push({ who: to, status, method: q.method!, host: u.hostname, path: u.pathname + u.search }); };
    const give = async (x: Response) => { const { 'set-cookie': _, 'content-encoding': __, 'content-length': ___, ...h } = Object.fromEntries(x.headers), set = x.headers.getSetCookie(); note(x.status); r.writeHead(x.status, { ...h, ...set.length ? { 'set-cookie': set } : {} }); r.end(Buffer.from(await x.arrayBuffer())); }, broke = (e: Error) => { note(502); if (!r.headersSent) r.writeHead(502); r.end(e.message); };
    void (async () => {
      const odd = a.odd?.(u, to); if (odd) { q.resume(); return give(odd); }
      if (to === 'first') { const body = await whole(q); return give(await first(new Request(url, { method: q.method, headers: Object.entries(q.headers).filter(([k]) => !k.startsWith(':') && k !== 'connection').map(([k, v]) => [k, String(v)] as [string, string]), redirect: 'manual', ...body.length ? { body } : {} }))); }
      if (to === 'web' && u.pathname === '/v2/health' && a.sendsOn) { q.resume(); return give(Response.json({ ok: true, version: await version(), at: new Date().toISOString(), lives: home }, { headers: { 'cache-control': 'no-store' } })); }
      const out = request({ host: '127.0.0.1', port, path: q.url, method: q.method, headers: told(url, to, q) }, (x) => { note(x.statusCode!); r.writeHead(x.statusCode!, x.headers); x.pipe(r); }).on('error', broke); r.on('close', () => out.destroy()); q.pipe(out);
    })().catch(broke);
  }).on('upgrade', (q: IncomingMessage, sock: Socket, head: Buffer) => {
    const url = urlOf(q), to = who(url); if (to === 'first') { sock.destroy(); return; }
    const up = connect(port, '127.0.0.1', () => { up.write(`${q.method} ${q.url} HTTP/1.1\r\n${Object.entries(told(url, to, q)).map(([k, v]) => `${k}: ${String(v)}\r\n`).join('')}\r\n`); up.write(head); sock.pipe(up).pipe(sock); }); for (const [x, y] of [[up, sock], [sock, up]] as const) x.on('error', () => y.destroy()).on('close', () => y.destroy()); held.add(sock); sock.on('close', () => held.delete(sock));
  });
  const held = new Set<Socket>(), at = () => (server.address() as AddressInfo).port; await new Promise<void>((ok) => { server.listen(0, '127.0.0.1', ok); });
  // (from somewhere else each time: a test asks far more often than the command does live, which the limits on signing in would notice)
  const ask: Ask = (url, o = {}) => new Promise((ok, no) => { const u = new URL(url); secure({ host: '127.0.0.1', port: at(), servername: u.hostname, rejectUnauthorized: false, agent: false, path: u.pathname + u.search, method: o.method ?? 'GET', headers: { 'cf-connecting-ip': `198.51.100.${++n % 250}`, ...o.headers, host: u.host, ...o.body ? { 'content-length': Buffer.byteLength(o.body) } : {} } }, (x) => { void whole(x).then((b) => ok(new Response([204, 304].includes(x.statusCode!) ? null : b, { status: x.statusCode, headers: Object.entries(x.headers).flatMap(([k, v]) => [v].flat().map((y) => [k, String(y)] as [string, string])) })), no); }).on('error', no).end(o.body); });
  let is: Promise<string> | undefined; const version = () => is ??= ask(`${own}/v2/openapi.json`).then(async (r) => (await r.json() as { info: { version: string } }).info.version);

  const said = (result: unknown, status = 200) => Response.json({ success: status < 400, result, errors: [] }, { status });
  const zone = (async (to: string, init: RequestInit = {}) => {
    const u = new URL(to), id = u.pathname.split('/').at(-1), body = init.body ? JSON.parse(String(init.body)) as { pattern: string; script?: string } : null; if (u.pathname.endsWith('/zones')) return said([{ id: 'z' }]);
    if (init.method === 'POST') { if (laid.some((r) => r.pattern === body!.pattern)) return said(null, 409); laid = [...laid, { id: `r${++n}`, pattern: body!.pattern, script: body!.script ?? null }]; return said({ id: `r${n}` }); }
    if (init.method === 'PUT') { laid = laid.map((r) => r.id === id ? { id: r.id!, pattern: body!.pattern, script: body!.script ?? null } : r); return said({ id }); }
    if (init.method === 'DELETE') { laid = laid.filter((r) => r.id !== id); return said({ id }); } return said(laid);
  }) as typeof fetch;
  const run: Run = async (_, service, args) => { try { const db = await s.db(service as ServiceName), { results } = await db.prepare(args.at(-1)!).all(); return { ok: true, out: JSON.stringify([{ results }]), err: '' }; } catch (e) { return { ok: false, out: '', err: (e as Error).message }; } };

  // (a machine that has a way out of its own would be asked for the names by it)
  const browser = await launch({ proxy: undefined, args: ['--no-proxy-server', `--host-resolver-rules=MAP * 127.0.0.1:${at()}`, '--ignore-certificate-errors'] });
  const a: Addresses = {
    home, own, browser, sendsOn: false, asked: [], odd: null, at: (url) => ({ ...s, url }), laid: () => laid as Laid[],
    lay(step, most) { for (const r of routesOf(site, step).slice(0, most)) laid = [...laid.filter((x) => x.pattern !== r.pattern), { id: `r${++n}`, ...r }]; }, back(step) { const off = routesOf(site, step).filter((r) => r.part !== 'stay'); laid = [...laid.filter((x) => !off.some((r) => r.pattern === x.pattern)), ...theirs.filter((t) => off.some((r) => r.pattern === t.pattern))]; },
    cloudflare: { run, fetch: zone, ask, env: { CLOUDFLARE_API_TOKEN: 'nothing-opens-with-this' }, pause: 10 },
    async stop() { await browser.close(); for (const x of held) x.destroy(); server.closeAllConnections(); await new Promise((ok) => server.close(ok)); rmSync(dir, { recursive: true, force: true }); },
  };
  return a;
}
