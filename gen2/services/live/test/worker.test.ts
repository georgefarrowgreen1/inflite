// The Worker itself, on real workerd: real sockets, a real alarm and queue, and an object that has been put away.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild'; import { Miniflare, convertV4MiniflareOptions } from 'miniflare'; import type { Actor, Call, LiveNote, Reply, RouteName } from '@inflite/contract'; import { newId, rawCall } from '@inflite/server'; import { testActor } from '@inflite/server/testing.ts';
const at = (p: string) => fileURLToPath(new URL(p, import.meta.url)), date = '2026-10-01', ada = testActor({ account: 'acc_ada' }), tom = testActor({ account: 'acc_tom', access: 'ses_tom' });
const CONNECTORS = `export const older = undefined, readFile = undefined; export const connectors = [{ id: 'link', name: 'Link', kind: 'calendar', gives: 'Events', hosts: ['*'], reads: ['event'], signIn: { how: 'fields', fields: [{ id: 'url', label: 'Link', type: 'url' }] }, every: 30,
  who: async ({ api }) => (await api.fetch(api.fields.url)).text(), pull: async ({ api }) => ({ items: [{ type: 'event', ref: 'a', title: await (await api.fetch(api.fields.url)).text(), data: {} }], cursor: null }) }];`;
// (core, identity and mail in one: who's in a space, who someone is, and "kept" for anything given)
const AROUND = `import { WorkerEntrypoint } from 'cloudflare:workers'; let applied = [], loud = { spc_home: ['acc_ada', 'acc_tom'] };
export default class extends WorkerEntrypoint { async call(c) { const ok = (body, more) => ({ ok: true, body, ...more }); switch (c.route) {
  case 'actor.of': return ok({ actor: { account: c.params.account, name: 'x', role: 'member', via: 'session', access: 's', scopes: '*', fresh: true, zone: 'UTC' } });
  case 'spaces.accounts': return ok({ accounts: loud[c.params.id] ?? [] }); case 'item.apply': applied.push(...c.body.items.map((i) => i.title)); return ok({ added: c.body.items.length, changed: 0, removed: 0 }, { touched: [{ space: c.actor.account, kind: 'items', seq: 9 }] });
  case 'rules.run': return ok({ did: 0, suggested: 0 }); case 'source.end': return ok({ removed: 0 }); case 'day.alerts': return ok({ alerts: [], next: null }); case 'me.get': return ok({ morning: null, zone: 'UTC' }); case 'test.applied': return ok(applied); } return { ok: false, error: { code: 'not_found', message: c.route } }; } }`;
const FRONT = `export default { async fetch(r, env) { const h = r.headers.get('x-inflite-call') ?? new URL(r.url).searchParams.get('call'); if (h) return env.LIVE.fetch(new Request('https://live/', { headers: { upgrade: r.headers.get('upgrade') ?? '', 'x-inflite-call': h } })); const c = await r.json(); return Response.json(await (c.route === 'test.applied' ? env.AROUND : env.LIVE).call(c)); } }`;
let mf: Miniflare, url: URL; const pushed: string[] = [];
before(async () => {
  const out = await build({ entryPoints: [at('../src/index.ts')], bundle: true, write: false, format: 'esm', target: 'es2024', conditions: ['workerd'], external: ['cloudflare:*'], plugins: [{ name: 'connectors', setup(b) { b.onResolve({ filter: /^@inflite\/connectors$/ }, () => ({ path: 'c', namespace: 'c' })); b.onLoad({ filter: /.*/, namespace: 'c' }, () => ({ contents: CONNECTORS })); } }] });
  const web = async (r: Request) => { const u = new URL(r.url); if (u.hostname === 'cloudflare-dns.com') return Response.json({ Status: 0, Answer: u.searchParams.get('type') === 'A' ? [{ type: 1, data: u.searchParams.get('name') === 'inside.example' ? '10.0.0.1' : '93.184.216.34' }] : [] }); if (u.hostname === 'fcm.googleapis.com') { pushed.push(r.headers.get('authorization') ?? ''); return new Response('', { status: 201 }); } return new Response(`from ${u.hostname}`); };
  mf = new Miniflare(convertV4MiniflareOptions({ port: 0, cf: false, workers: [
    { name: 'front', modules: true, script: FRONT, compatibilityDate: date, serviceBindings: { LIVE: 'live', AROUND: 'around' } },
    { name: 'around', modules: true, script: AROUND, compatibilityDate: date },
    { name: 'live', modules: true, script: out.outputFiles[0]!.text, compatibilityDate: date, bindings: { KEEP_KEY: 'k'.repeat(40), ORIGIN: 'https://2.inflite.ai' }, d1Databases: { DB: 'live' }, serviceBindings: { CORE: 'around', IDENTITY: 'around', MAIL: 'around' }, durableObjects: { ACCOUNT: { className: 'Account', useSQLite: true } }, queueProducers: { JOBS: 'jobs', DEAD: 'jobs-dead' }, queueConsumers: { jobs: { maxBatchTimeout: 0 }, 'jobs-dead': { maxBatchTimeout: 0 } }, outboundService: web as never },
  ] }));
  url = await mf.ready; const db = await mf.getD1Database('DB', 'live'); for (const f of readdirSync(at('../migrations')).sort()) for (const s of readFileSync(at(`../migrations/${f}`), 'utf8').replace(/--.*$/gm, '').split(';')) if (s.trim()) await db.prepare(s).run();
});
after(() => mf?.dispose());
const callOf = (actor: Actor | null, route: string, o: object = {}) => ({ route, actor, params: {}, query: {}, request: newId('req'), origin: 'https://2.inflite.ai', ...o }) as unknown as Call;
async function call(actor: Actor | null, route: RouteName | 'test.applied', o: object = {}) { const r = await (await fetch(url, { method: 'POST', body: JSON.stringify(callOf(actor, route, o)) })).json() as Reply; if (!r.ok) throw new Error(`${route}: ${r.error.code}: ${r.error.message}`); return r.body; }
const sys = (a: Actor): Actor => ({ ...a, via: 'system' });
async function stream(a: Actor) {
  const said: (LiveNote & { heard: number })[] = [], waiting: (() => void)[] = [], ws = new WebSocket(`${url.href.replace('http', 'ws')}?call=${encodeURIComponent(rawCall(callOf(a, 'live')))}`); let closed: number | null = null, pong = 0;
  ws.onmessage = (m) => { if (m.data === 'pong') pong++; else said.push({ ...JSON.parse(m.data as string) as LiveNote, heard: performance.now() }); for (const f of waiting.splice(0)) f(); }; ws.onclose = (e) => { closed = e.code; for (const f of waiting.splice(0)) f(); }; ws.onerror = () => { closed ??= 0; };
  const until = async (ok: () => boolean) => { const end = Date.now() + 5000; while (!ok()) { if (Date.now() > end) throw new Error(`never came: ${JSON.stringify(said)}`); await Promise.race([new Promise<void>((f) => waiting.push(f)), new Promise((f) => setTimeout(f, 50))]); } };
  return { ws, said, until, closed: () => closed, pong: () => pong };
}
test('a change reaches every device in the space well within a second, also after the object has been put away', async () => {
  const one = await stream(ada), two = await stream(tom); await one.until(() => one.said[0]?.t === 'hello'); await two.until(() => two.said[0]?.t === 'hello');
  const time = async (seq: number) => { const t = performance.now(); await call(sys(ada), 'live.tell', { body: { touched: [{ space: 'spc_home', seq, kind: 'items' }], tell: [] } }); for (const s of [one, two]) await s.until(() => s.said.some((n) => n.t === 'changed' && n.seq === seq)); return Math.max(...[one, two].map((s) => s.said.find((n) => n.t === 'changed' && n.seq === seq)!.heard)) - t; };
  const took = await time(1); assert.ok(took < 500, `${took} ms`); one.ws.send('ping'); await one.until(() => one.pong() === 1); one.ws.send('nonsense');
  for (const name of ['acc_ada', 'acc_tom']) await mf.unsafeEvictDurableObject('live', 'Account', { name, webSockets: 'hibernate' } as never); assert.equal(one.closed(), null); const cold = await time(2); assert.ok(cold < 900, `${cold} ms`); console.log(`# heard in ${Math.round(took)} ms, ${Math.round(cold)} ms after sleeping`);
  await call(sys(ada), 'live.end', { body: { access: [ada.access] } }); await one.until(() => one.closed() !== null); assert.equal(one.closed(), 4001); assert.equal(one.said.at(-1)!.t, 'signed-out'); assert.equal(two.closed(), null);
  const again = await stream(ada); await again.until(() => again.closed() !== null); assert.equal(again.said.length, 0, 'an ended sign-in is refused'); assert.equal((await fetch(url, { headers: { 'x-inflite-call': rawCall(callOf(ada, 'live')) } })).status, 400); two.ws.close(); await two.until(() => two.closed() !== null);
});
test('a connection signs in, syncs by its own alarm, tells the stream, and ends', async () => {
  const s = await stream(tom); await s.until(() => s.said.length > 0); assert.deepEqual(await call(tom, 'connections.start', { params: { id: 'link' }, body: { fields: { url: 'https://cal.example/a.ics' } } }), { state: 'on' });
  await s.until(() => s.said.some((n) => n.t === 'changed' && n.kind === 'items' && n.seq === 9)); assert.deepEqual(await call(tom, 'test.applied'), ['from cal.example']); const { connections } = await call(tom, 'connections.list') as { connections: { state: string; account: string; read: number }[] }; assert.equal(connections[0]!.account, 'from cal.example');
  await assert.rejects(call(tom, 'connections.start', { params: { id: 'link' }, body: { fields: { url: 'https://inside.example/' } } }), /cannot/, 'a refusal keeps its code all the way across'); await call(tom, 'connections.end', { params: { id: 'link' } }); assert.equal(((await call(tom, 'connections.list')) as { connections: { state: string }[] }).connections[0]!.state, 'off'); s.ws.close();
});
test('a notification goes by the queue to the push service, signed', async () => {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair, b = (x: ArrayBuffer) => Buffer.from(x).toString('base64url'); await call(tom, 'push.on', { body: { endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: b(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer), auth: b(crypto.getRandomValues(new Uint8Array(16)).buffer) }, device: 'Phone' } });
  await call(sys(tom), 'live.tell', { body: { touched: [], tell: [{ account: 'acc_tom', title: 'Hi', url: '/' }] } }); for (let i = 0; i < 60 && !pushed.length; i++) await new Promise((f) => setTimeout(f, 50)); assert.match(pushed[0]!, /^vapid t=/); await call(sys(tom), 'live.remove'); assert.deepEqual(await call(tom, 'connections.list').then((x) => (x as { connections: { state: string }[] }).connections.map((c) => c.state)), ['off']);
});
test('what the queue gave up on is written down, and not tried again by itself', async () => {
  const q = await mf.getQueueProducer<unknown>('DEAD', 'live'), db = await mf.getD1Database('DB', 'live'), before = pushed.length; await q.send({ do: 'push', account: 'acc_ada', note: { title: 'Hi', url: '/', kind: 'mail' }, at: Date.now() }); await q.send({ do: 'hooks', account: 'acc_ada' });
  let rows: unknown[] = []; for (let i = 0; i < 60 && !rows.length; i++) { await new Promise((f) => setTimeout(f, 50)); rows = (await db.prepare('SELECT what FROM given_up').all()).results; } assert.deepEqual(rows, [{ what: 'Telling someone’s webhooks what changed' }]); assert.equal(pushed.length, before);
});
