// The whole of InFlite 2 on this machine: its Workers as they're deployed (the status page, which stands by itself, only if it's asked for),
// read from their own wrangler.jsonc, each with its own local database, and nothing outside unless it's asked for.
//
//   const s = await stack();                       a new, empty one on a free port, with no way out to the internet
//   await stack({ state: '.state/dev' })           kept between runs
//   await stack({ gen1: '.state/gen1' })           with the first generation beside it: a running tools/gen1.mjs's folder
//   await stack({ gen1: { key, fetch } })          or what plays it: tools/older's stand-in, given that key
//   await stack({ as: 'next' })                    with the addresses it's deployed at, for a browser that's taken there (tests/e2e/addresses.ts)
//   await stack({ status: true })                  with the status page at s.status, a port of its own
//   s.away(true)                                   the status page finds InFlite not answering, until it's false
//   s.url                                          http://localhost:4321, where a browser allows passkeys
//   await s.invite({ role: 'member' })             a link to join with: the only way into an empty InFlite
//   await s.deliver('ada@…', 'tom@…', message)     a message arrives, as Email Routing would bring it;  await s.sent()  what's been sent
//   await s.tick('mail')                           what the clock would start;  s.db('core')  a service's database
//   await s.stop()
import { build } from 'esbuild'; import { convertV4MiniflareOptions, Log, LogLevel, Miniflare, Response as Said, fetch as ask, type Request as Asked, type V4ServiceDesignator } from 'miniflare';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'; import { request } from 'node:http'; import { createServer, type AddressInfo } from 'node:net'; import { tmpdir } from 'node:os'; import { basename, join, resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
import { build as buildStatus } from '../../tools/build-status.mjs'; import { run } from '../../tools/build.mjs'; import { invitation } from '../../tools/invite.mjs'; import { jsonc } from '../../tools/source.mjs';

const root = resolve(import.meta.dirname, '../..');
export const services = ['web', 'identity', 'core', 'mail', 'chat', 'live', 'routes', 'doors'] as const;
/** The status page is one of them only when it's asked for: none of the rest needs it, nor it them. */
export type ServiceName = typeof services[number] | 'status';
/** What's wanted of a wrangler.jsonc. */
interface Config {
  name: string; compatibility_date: string; compatibility_flags?: string[]; vars?: Record<string, string>; env?: { next?: { vars?: Record<string, string> } }; d1_databases?: { binding: string; database_name: string }[]; r2_buckets?: { binding: string; bucket_name: string }[]; kv_namespaces?: { binding: string }[];
  services?: { binding: string; service: string; entrypoint?: string }[]; ratelimits?: { name: string; namespace_id: string; simple: { limit: number; period: 10 | 60 } }[]; send_email?: { name: string }[]; durable_objects?: { bindings: { name: string; class_name: string }[] };
  queues?: { producers?: { binding: string; queue: string }[]; consumers?: { queue: string; max_batch_size?: number; max_batch_timeout?: number; max_retries?: number; dead_letter_queue?: string }[] }; assets?: { binding: string };
}
export interface Options {
  port?: number; /** a folder to keep everything in; without it, it all goes when it's stopped */ state?: string;
  /** a running first generation's folder (GEN1_STATE), or what answers for it */ gen1?: string | { key: string; fetch(r: Request): Promise<Response> };
  /** its addresses, as that site's wrangler.jsonc has them, in place of this machine's */ as?: 'live' | 'next';
  /** the internet: true for the real one, or what answers for it. Without either, nothing outside answers. */ outside?: true | ((url: URL, r: Asked) => Said | Promise<Said>);
  /** a stand-in for the route planner's router, which draws straight lines. Without it, planning a route says it can't. 'practice' is staging's own, with roads (tools/older/router.mjs). */ router?: boolean | 'practice';
  /** the status page too, at a port of its own (this one, if it's a number) */ status?: boolean | number;
  /** more variables, for one service */ vars?: Partial<Record<ServiceName, Record<string, string>>>;
  /** a built app to serve; it's built, quickly, when there's none */ app?: string; /** another way into it: see tests/e2e/hands.ts */ entry?: string;
  /** say what the Workers say */ log?: boolean;
}
export interface Sent { from: string; to: string[]; subject: string; text?: string; html?: string; headers?: Record<string, string> }
export interface Stack {
  url: string; mf: Miniflare; db(s: ServiceName): Promise<D1Database>; invite(o?: { role?: 'member' | 'guest'; email?: string }): Promise<string>;
  deliver(from: string, to: string, message: string): Promise<{ refused?: string }>; sent(): Promise<Sent[]>; tick(s: ServiceName, cron?: string): Promise<void>; /** the status page's address, or '' without it */ status: string; away(on: boolean): void; stop(): Promise<void>;
}

/** Sending mail, receiving it, and the router: what Cloudflare or another Worker does for the live site. */
const OUTSIDE = `import { WorkerEntrypoint } from 'cloudflare:workers'; const sent = [];
export default class extends WorkerEntrypoint { sent() { return sent; }
  async fetch(r) { const u = new URL(r.url), raw = new Uint8Array(await r.arrayBuffer()), text = new TextDecoder().decode(raw), headers = new Headers(); let refused;
    for (const l of text.slice(0, text.search(/\\r?\\n\\r?\\n/)).replace(/\\r?\\n[ \\t]+/g, ' ').split(/\\r?\\n/)) { const i = l.indexOf(':'); if (i > 0) try { headers.append(l.slice(0, i), l.slice(i + 1).trim()); } catch {} }
    await this.env.MAIL.email({ from: u.searchParams.get('from'), to: u.searchParams.get('to'), raw: new Response(raw).body, rawSize: raw.length, headers, canBeForwarded: true, setReject(why) { refused = why; }, async forward() {}, async reply() {} }); await scheduler.wait(20); return Response.json({ refused }); } }
export class Email extends WorkerEntrypoint { async send(m) { sent.push(JSON.parse(JSON.stringify(m, (k, v) => k === 'content' || k === 'raw' ? undefined : v))); return { messageId: '<' + crypto.randomUUID() + '@sent.example>' }; } }
export class Router extends WorkerEntrypoint { async fetch(r) { const p = new URLSearchParams(await r.text()).get('lonlats').split('|').map((x) => x.split(',').map(Number)), coordinates = [[...p[0], 20]];
  for (let i = 1; i < p.length; i++) for (let k = 1; k <= 20; k++) coordinates.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k / 20, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k / 20, 20]);
  return Response.json({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } }] }); } }`;

const freePort = () => new Promise<number>((done, fail) => { const s = createServer(); s.once('error', fail); s.listen(0, '127.0.0.1', () => { const { port } = s.address() as AddressInfo; s.close(() => done(port)); }); });
/** A Worker's modules, as wrangler would make them: its script first, then any WebAssembly by itself, since a Worker may not compile that from bytes. */
export async function bundle(entry: string): Promise<{ type: 'ESModule' | 'CompiledWasm'; path: string; contents: Uint8Array }[]> {
  const out = await build({ entryPoints: [entry], bundle: true, write: false, outdir: '/', entryNames: 'index', assetNames: '[name]', format: 'esm', target: 'es2024', conditions: ['workerd', 'worker', 'browser'], mainFields: ['browser', 'module', 'main'], external: ['cloudflare:*', 'node:*'], logLevel: 'error', loader: { '.wasm': 'copy' } });
  return out.outputFiles.map((f) => ({ type: f.path.endsWith('.wasm') ? 'CompiledWasm' as const : 'ESModule' as const, path: basename(f.path), contents: f.contents })).sort((a, b) => Number(a.type === 'CompiledWasm') - Number(b.type === 'CompiledWasm'));
}

/** The first generation, asked as the live site asks it: its addresses are ports here, and its cookie has a plainer name. */
export interface Gen1Person { id: string; name: string; handle: string; email: string; password: string; cookie: string; ip: string }
export interface Gen1 { /** when it was started and filled */ at: number; hub: string; src: { gf: string }; admin: Gen1Person; member: Gen1Person; ports: Record<string, number>; keys: { hub: string; gen2: string } }
const HOSTS: Record<string, string> = { account: 'account', chat: 'chat', weather: 'weather', fitness: 'fitness', finance: 'finance', email: 'email', auth: 'auth' };
export function gen1Of(folder: string): Gen1 { const f = join(folder, 'accounts.json'); if (!existsSync(f) || !existsSync(join(folder, 'up'))) throw new Error(`The first generation isn’t running from ${folder}. Start it with: GEN1_STATE=${folder} node tools/gen1.mjs`); return JSON.parse(readFileSync(f, 'utf8')) as Gen1; }
/** Someone signing in there now, with their password, as its own page does it: the cookie. Coming across asks for nothing more in
 *  the ten minutes after that; the sign-in in accounts.json is as old as that first generation has been running. */
export async function signInThere(g: Gen1, who = g.admin): Promise<string> {
  const { E2E } = await import(pathToFileURL(join(g.src.gf, 'pigeon/crypto.js')).href) as { E2E: { fromPassword(password: string, salt: string): Promise<{ proof: string }> } }, host = `auth.${new URL(g.hub).host}`;
  const say = (path: string, body: object) => new Promise<{ body: { salt?: string }; cookie?: string }>((done, fail) => {
    const q = request({ host: '127.0.0.1', port: g.ports.front, path: `/api/account/signin/${path}`, method: 'POST', headers: { host, origin: `http://${host}`, 'content-type': 'application/json', 'cf-connecting-ip': who.ip } }, (r) => { let t = ''; r.setEncoding('utf8').on('data', (x: string) => { t += x; }).on('end', () => { if (r.statusCode !== 200) fail(new Error(`${path}: ${r.statusCode}`)); else done({ body: JSON.parse(t) as { salt?: string }, cookie: r.headers['set-cookie']?.map((x) => /^(?:__Secure-)?account=([^;]+)/.exec(x)?.[1]).find(Boolean) }); }); });
    q.on('error', fail).end(JSON.stringify(body)); });
  const { salt } = (await say('salt', { email: who.email })).body, { cookie } = await say('password', { email: who.email, proof: (await E2E.fromPassword(who.password, salt!)).proof }); if (!cookie) throw new Error('It gave no cookie.'); return cookie;
}
const played = (g: { fetch(r: Request): Promise<Response> }) => async (r: Asked): Promise<Said> => { const a = await g.fetch(new Request(r.url, { method: r.method, headers: [...r.headers], redirect: 'manual', ...r.method === 'GET' || r.method === 'HEAD' ? {} : { body: await r.arrayBuffer() } })); return new Said([204, 304].includes(a.status) ? null : await a.arrayBuffer(), { status: a.status, headers: [...a.headers] }); };
const throughTo = (g: Gen1) => async (r: Asked): Promise<Said> => {
  const u = new URL(r.url), name = u.hostname === 'inflite.ai' ? 'ifl' : HOSTS[u.hostname.split('.')[0]!], port = name && g.ports[name]; if (!port) return new Said('No such address.', { status: 404 });
  const local = (v: string) => v.replace(/https:\/\/(?:(\w+)\.)?inflite\.ai/g, (_, h?: string) => h ? g.hub.replace('://', `://${h}.`) : g.hub), h = new Headers(r.headers as unknown as Headers); for (const k of ['origin', 'referer']) { const v = h.get(k); if (v) h.set(k, local(v)); }
  const c = h.get('cookie'); if (c) h.set('cookie', c.replaceAll('__Secure-account=', 'account=')); h.delete('host');
  // (undici would undo the compression and still say it's there)
  h.set('accept-encoding', 'identity');
  return ask(`http://127.0.0.1:${port}${u.pathname}${u.search}`, { method: r.method, headers: Object.fromEntries(h), body: r.method === 'GET' || r.method === 'HEAD' ? undefined : await r.arrayBuffer(), redirect: 'manual' });
};

const held = new Set<unknown>(), real = new WeakMap<object, D1PreparedStatement>();
/** A database reached from here, with each statement kept until its answer's come. Miniflare lets go of one there as soon as nothing here holds it,
 *  and it's only held while it's being sent: on a busy computer it could be gone before it was read ("false == true", in `hydrate`). */
export function holding(db: D1Database): D1Database {
  const until = async <T>(what: unknown, go: () => Promise<T>): Promise<T> => { const mine = [what]; held.add(mine); try { return await go(); } finally { held.delete(mine); } };
  const each = (x: D1PreparedStatement): D1PreparedStatement => { const it = { bind: (...v: unknown[]) => each(x.bind(...v)), run: () => until(x, () => x.run()), all: () => until(x, () => x.all()), first: (c?: string) => until(x, () => c === undefined ? x.first() : x.first(c)), raw: (o?: never) => until(x, () => x.raw(o)) } as unknown as D1PreparedStatement; real.set(it, x); return it; };
  return { prepare: (q: string) => each(db.prepare(q)), batch: (all: D1PreparedStatement[]) => { const xs = all.map((x) => real.get(x)!); return until(xs, () => db.batch(xs)); } } as unknown as D1Database;
}

/** The migrations a database hasn't had, in order, each once: as `wrangler d1 migrations apply` does it. */
export async function migrate(db: D1Database, folder: string): Promise<void> {
  await db.prepare('CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)').run(); const had = new Set((await db.prepare('SELECT name FROM d1_migrations').all<{ name: string }>()).results.map((x) => x.name));
  for (const name of readdirSync(folder).filter((f) => f.endsWith('.sql')).sort()) if (!had.has(name)) await db.batch([...statements(readFileSync(join(folder, name), 'utf8')).map((s) => db.prepare(s)), db.prepare('INSERT INTO d1_migrations (name) VALUES (?)').bind(name)]);
}
/** One file's statements: a `;` in quotes or in a trigger's own body doesn't end one. */
export function statements(sql: string): string[] {
  const out: string[] = []; let now = '', deep = false;
  for (const [t] of sql.matchAll(/--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'|"(?:[^"]|"")*"|\w+|[\s\S]/g)) {
    if (t.startsWith('--') || t.startsWith('/*')) continue; if (/^begin$/i.test(t) && /\btrigger\b/i.test(now)) deep = true; else if (/^end$/i.test(t) && deep && /;\s*$/.test(now)) deep = false;
    if (t === ';' && !deep) { if (now.trim()) out.push(now.trim()); now = ''; } else now += t;
  }
  if (now.trim()) out.push(now.trim()); return out;
}

/** (a free port may have been taken by the time everything's built, by another test's or by the machine itself: then it's another) */
export async function stack(o: Options = {}): Promise<Stack> {
  for (let left = 4; ; left--) try { return await started(o); } catch (e) { if (o.port || !left || (e as { code?: string }).code !== 'ERR_ADDRESS_IN_USE') throw e; }
}
async function started(o: Options): Promise<Stack> {
  const which: ServiceName[] = o.status ? [...services, 'status'] : [...services], port = o.port ?? await freePort(), url = `http://localhost:${port}`, own = !o.status ? 0 : typeof o.status === 'number' ? o.status : await freePort(), status = own ? `http://localhost:${own}` : '', player = typeof o.gen1 === 'object' ? o.gen1 : null, gen1 = typeof o.gen1 === 'string' ? gen1Of(resolve(o.gen1)) : null;
  const config = Object.fromEntries(which.map((s) => [s, jsonc(readFileSync(join(root, 'services', s, 'wrangler.jsonc'), 'utf8')) as Config])) as Record<ServiceName, Config>, scripts = await Promise.all(which.map((s) => bundle(join(root, 'services', s, 'src/index.ts'))));
  // (the live site is joined to the first generation's own mail by names there's nothing behind here: so it's to that of the first generation running beside it, and to none where none is)
  const box = { d1_databases: config.mail.d1_databases?.filter((d) => d.binding !== 'OLD_DB') ?? [], r2_buckets: config.mail.r2_buckets?.filter((b) => b.binding !== 'OLD_MAIL') ?? [] };
  Object.assign(config.mail, gen1 ? { d1_databases: [...box.d1_databases, { binding: 'OLD_DB', database_name: 'older-mail' }], r2_buckets: [...box.r2_buckets, { binding: 'OLD_MAIL', bucket_name: 'older-mail' }] } : box);
  const kept = o.state ? resolve(o.state) : mkdtempSync(join(tmpdir(), 'inflite2-')), tidy = () => { if (!o.state) rmSync(kept, { recursive: true, force: true }); }; mkdirSync(kept, { recursive: true });
  const app = o.app ? resolve(o.app) : join(kept, 'app'); if (!o.app || own) try { if (!o.app) await run({ out: app, quick: true, entry: o.entry, say: () => {} }); if (own) await buildStatus(join(kept, 'status')); } catch (e) { tidy(); throw e; }
  // (made up here and never anywhere else; the same each time, so that what's kept can still be opened)
  const secrets = { KEEP_KEY: 'a-local-key-that-locks-nothing-but-local-things', GEN2_KEY: gen1?.keys.gen2 ?? 'nothing-is-asked-with-this-one-here', HUB_KEY: gen1?.keys.hub ?? 'nor-with-this-one' };
  if (player) secrets.GEN2_KEY = player.key; const here = (v: Record<string, string>) => o.as ? {} : v, deployed = (c: Config) => o.as === 'next' ? c.env?.next?.vars : c.vars;
  const vars: Record<ServiceName, Record<string, string>> = { web: { ...here({ ORIGIN: url }), STRICT: '1', ...(own && { STATUS_ORIGIN: status }) }, identity: here({ RP_ID: 'localhost', ORIGINS: url }), core: {}, mail: { HOLD: '1' }, chat: {}, live: here({ ORIGIN: url }), routes: {}, doors: {}, status: { WATCHES: url, OWN: status, ORIGINS: status, RP_ID: 'localhost', OWNER_EMAIL: 'maya@okafor.example' } };
  const nowhere = (r: Asked) => typeof o.outside === 'function' ? o.outside(new URL(r.url), r) : new Said('There’s no internet here.', { status: 503 });
  // (the status page asks InFlite as anyone would, at its address. While that's away, it's Cloudflare that answers)
  let away = false; const asAnyone = async (r: Asked): Promise<Said> => {
    const u = new URL(r.url); if (u.origin === url && away) return new Said('error code: 1101', { status: 500 }); if (u.origin !== url && o.outside !== true) return nowhere(r);
    const headers = Object.fromEntries(r.headers as unknown as Iterable<[string, string]>); delete headers.host; headers['accept-encoding'] = 'identity'; return ask(r.url, { method: r.method, headers, body: r.method === 'GET' || r.method === 'HEAD' ? undefined : await r.arrayBuffer(), redirect: 'manual' });
  };
  const ours = new Map(which.map((s) => [config[s].name, s as string])), first: V4ServiceDesignator | null = player ? played(player) : gen1 && (gen1.ports.wire ? { external: { address: `127.0.0.1:${gen1.ports.wire}`, http: {} } } : throughTo(gen1));
  // (`wire`: one port for all its addresses, asked by the Workers themselves. An answer that breaks off half way is only seen to so: passed on from here, it's never heard of again)
  const bound = (s: ServiceName): Record<string, V4ServiceDesignator> => Object.fromEntries((config[s].services ?? []).flatMap((b): [string, V4ServiceDesignator][] => { const to = ours.get(b.service); return to ? [[b.binding, b.entrypoint ? { name: to, entrypoint: b.entrypoint } : to]] : b.binding === 'ROUTER' ? o.router === 'practice' ? [[b.binding, 'practice-router']] : o.router ? [[b.binding, { name: 'outside', entrypoint: 'Router' }]] : [] : first && b.binding !== 'STATUS' ? [[b.binding, first]] : []; }));
  const mf = new Miniflare(convertV4MiniflareOptions({
    host: '127.0.0.1', port, cf: false, telemetry: { enabled: false }, log: new Log(o.log ? LogLevel.WARN : LogLevel.ERROR), handleStructuredLogs: ({ level, message }) => { if (o.log || process.env.STACK_LOG) console.log(`[${level}] ${message}`); }, resourcePersistencePath: join(kept, 'data'),
    workers: [...which.map((s, i) => { const c = config[s]; return {
      name: s, modules: scripts[i]!, compatibilityDate: c.compatibility_date, compatibilityFlags: c.compatibility_flags,
      bindings: { ...deployed(c), ...secrets, ...vars[s], ...o.vars?.[s] }, serviceBindings: { ...bound(s), ...Object.fromEntries((c.send_email ?? []).map((e) => [e.name, { name: 'outside', entrypoint: 'Email' }])) },
      d1Databases: Object.fromEntries((c.d1_databases ?? []).map((d) => [d.binding, d.database_name])), r2Buckets: Object.fromEntries((c.r2_buckets ?? []).map((b) => [b.binding, b.bucket_name])), kvNamespaces: Object.fromEntries((c.kv_namespaces ?? []).map((k) => [k.binding, `${s}-${k.binding}`])),
      ratelimits: Object.fromEntries((c.ratelimits ?? []).map((x) => [x.name, { namespace_id: x.namespace_id, simple: x.simple }])), durableObjects: Object.fromEntries((c.durable_objects?.bindings ?? []).map((d) => [d.name, { className: d.class_name, useSQLite: true }])),
      queueProducers: Object.fromEntries((c.queues?.producers ?? []).map((q) => [q.binding, q.queue])), queueConsumers: Object.fromEntries((c.queues?.consumers ?? []).map((q) => [q.queue, { maxBatchSize: q.max_batch_size, maxBatchTimeout: q.max_batch_timeout, maxRetries: q.max_retries, deadLetterQueue: q.dead_letter_queue }])),
      ...(c.assets ? { assets: { directory: s === 'status' ? join(kept, 'status') : app, binding: c.assets.binding, routerConfig: { invoke_user_worker_ahead_of_assets: true, has_user_worker: true }, assetConfig: { html_handling: 'none' as const, not_found_handling: 'none' as const } } } : {}),
      ...(o.outside === true && s !== 'status' ? {} : { outboundService: s === 'status' ? asAnyone : nowhere }), ...(s === 'status' ? { unsafeDirectSockets: [{ host: '127.0.0.1', port: own }] } : {}),
    }; }), { name: 'outside', modules: true, script: OUTSIDE, compatibilityDate: config.web.compatibility_date, serviceBindings: { MAIL: 'mail' } },
    ...(o.router === 'practice' ? [{ name: 'practice-router', modules: await bundle(join(root, 'tools/older/router.mjs')), compatibilityDate: config.web.compatibility_date, durableObjects: { MACHINES: { className: 'Machine', useSQLite: true } }, outboundService: nowhere }] : [])],
  }));
  const stop = async () => { await mf.dispose(); tidy(); };
  const db = async (s: ServiceName) => holding(await mf.getD1Database('DB', s) as unknown as D1Database), around = async () => await mf.getWorker('outside') as unknown as { fetch(u: string, i: { method: string; body: string }): Promise<Response>; sent(): Promise<Sent[]> };
  try { await mf.ready; for (const s of which) if (config[s].d1_databases?.length) await migrate(await db(s), join(root, 'services', s, 'migrations')); } catch (e) { await stop(); throw e; }
  return {
    url, mf, db, stop, status, away: (on) => { away = on; }, sent: async () => (await around()).sent(),
    async invite({ role = 'member', email } = {}) {
      const { code, row: r } = await invitation(role, email ?? null); await (await db('identity')).prepare('INSERT INTO invites (id, hash, role, email, created, expires) VALUES (?, ?, ?, ?, ?, ?)').bind(r.id, r.hash, r.role, r.email, r.created, r.expires).run(); return `${url}/join#${code}`;
    },
    async deliver(from, to, message) { const r = await (await around()).fetch(`https://mail.example/?${new URLSearchParams({ from, to })}`, { method: 'POST', body: message.replace(/\r?\n/g, '\r\n') }); if (!r.ok) throw new Error(`It couldn’t be delivered: ${r.status}`); return await r.json() as { refused?: string }; },
    async tick(s, cron = '* * * * *') { await ((await mf.getWorker(s)) as unknown as { scheduled(o: { scheduledTime: Date; cron: string }): Promise<unknown> }).scheduled({ scheduledTime: new Date(), cron }); },
  };
}
