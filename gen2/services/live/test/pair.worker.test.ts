// The pair on real workerd: real sockets through the handlers, an object that has been put away, and a real alarm. (What it does is pair.test.ts's)
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild'; import { Miniflare, convertV4MiniflareOptions } from 'miniflare'; import type { Actor, Call, Reply } from '@inflite/contract'; import { newId, rawCall } from '@inflite/server'; import { testActor } from '@inflite/server/testing.ts'; import type { FromPhone, FromRide, ToPhone, ToRide } from '@inflite/astra/rules/pair.js';
const at = (p: string) => fileURLToPath(new URL(p, import.meta.url)), date = '2026-10-01', ada = testActor({ account: 'acc_ada', access: 'ses_ride' }), phone = { ...ada, access: 'ses_phone' };
// (the class as src/index.ts is to have it. Its clock can be put forward, so that nobody waits ten minutes)
const ENTRY = `import { DurableObject } from 'cloudflare:workers'; import { service } from '@inflite/server/service.ts'; import { Pair as Inside, endPair, pairHandlers } from './pair.ts';
let ahead = 0; const deps = { now: () => Date.now() + ahead };
export class Pair extends DurableObject { constructor(ctx, env) { super(ctx, env); this.me = new Inside(ctx, env, deps); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  fetch(r) { return this.me.fetch(r); } alarm() { return this.me.alarm(); } webSocketMessage(ws, m) { return this.me.hear(ws, m); } async webSocketClose(ws, code) { try { ws.close(); } catch {} await this.me.left(ws, code); } webSocketError(ws) { return this.me.left(ws, 1006); }
  async test(q) { if (q === 'later') { ahead += 11 * 60e3; await this.me.alarm(); } return [...this.ctx.storage.kv.list()].map(([k]) => k); } }
export default class extends service('live', { ...pairHandlers(deps), 'live.end': async (c) => { await endPair(c.env, c.actor.account, c.body.access, c.body.keep); return { ok: true }; } }) {}`;
const FRONT = `export default { async fetch(r, env) { const h = new URL(r.url).searchParams.get('call'); if (h) return env.LIVE.fetch(new Request('https://live/', { headers: { upgrade: r.headers.get('upgrade') ?? '', 'x-inflite-call': h } })); const c = await r.json(); return Response.json(await env.LIVE.call(c)); } }`;
const CORE = `import { WorkerEntrypoint } from 'cloudflare:workers'; export default class extends WorkerEntrypoint { async call(c) { return c.route === 'astra.company' && c.actor.via === 'system' ? { ok: true, body: { name: 'Ada', with: [] } } : { ok: false, error: { code: 'not_found', message: c.route } }; } }`;
let mf: Miniflare, url: URL;
before(async () => {
  const out = await build({ stdin: { contents: ENTRY, resolveDir: at('../src'), loader: 'js' }, bundle: true, write: false, format: 'esm', target: 'es2024', conditions: ['workerd'], external: ['cloudflare:*'] });
  mf = new Miniflare(convertV4MiniflareOptions({ port: 0, cf: false, workers: [{ name: 'front', modules: true, script: FRONT, compatibilityDate: date, serviceBindings: { LIVE: 'live' } }, { name: 'core', modules: true, script: CORE, compatibilityDate: date }, { name: 'live', modules: true, script: out.outputFiles[0]!.text, compatibilityDate: date, serviceBindings: { CORE: 'core' }, durableObjects: { PAIR: { className: 'Pair', useSQLite: true } } }] }));
  url = await mf.ready;
}, { timeout: 60_000 });
after(() => mf?.dispose());
const callOf = (actor: Actor, route: string, o: object = {}) => ({ route, actor, params: {}, query: {}, request: newId('req'), origin: 'https://2.inflite.ai', ...o }) as unknown as Call;
const call = async (actor: Actor, route: string, o: object = {}) => await (await fetch(url, { method: 'POST', body: JSON.stringify(callOf(actor, route, o)) })).json() as Reply;
async function open<In extends { t: string }, Out>(a: Actor, as: 'ride' | 'phone') {
  const said: In[] = [], ws = new WebSocket(`${url.href.replace('http', 'ws')}?call=${encodeURIComponent(rawCall(callOf(a, 'astra.pair', { query: { as } })))}`); let closed: number | null = null, pong = 0; ws.onmessage = (m) => { if (m.data === 'pong') pong++; else said.push(JSON.parse(m.data as string) as In); }; ws.onclose = (e) => { closed = e.code; }; ws.onerror = () => { closed ??= 0; };
  const until = async (ok: () => boolean, what = '') => { const end = Date.now() + 8000; while (!ok()) { if (Date.now() > end) throw new Error(`never came: ${what} ${JSON.stringify(said).slice(0, 400)}`); await new Promise((f) => setTimeout(f, 10)); } }; await until(() => said.length > 0 || closed !== null, 'the first word');
  return { ws, said, until, closed: () => closed, pong: () => pong, say: (x: Out) => ws.send(JSON.stringify(x)) };
}
const data = { paths: 4, volcano: true, edge: 3, s: 100, dir: 1, pick: 0, turns: true, seconds: 60, metres: 500, speed: 8, climb: 4, remaining: 200, grade: 2, ahead: Array.from({ length: 41 }, (_, i) => [0, i * 25, i]) };
const put = () => mf.unsafeEvictDurableObject('live', 'Pair', { name: 'acc_ada', webSockets: 'hibernate' } as never);
const kept = async (q = '') => { const ns = await mf.getDurableObjectNamespace('PAIR', 'live') as unknown as { idFromName(n: string): unknown; get(id: unknown): { test(q: string): Promise<string[]> } }; return ns.get(ns.idFromName('acc_ada')).test(q); };

test('a phone turns the ride left, also after both have slept; and it ends when either does', async () => {
  const p = await open<ToPhone, FromPhone>(phone, 'phone'); assert.deepEqual(p.said, [{ t: 'ride', on: false }]); const r = await open<ToRide, FromRide>(ada, 'ride'); await r.until(() => r.said.at(-1)?.t === 'phones'); assert.deepEqual(r.said.at(-1), { t: 'phones', n: 1 });
  const turn = async (n: number) => { r.say({ t: 'f', data }); const had = p.said.length; await p.until(() => p.said.slice(had).some((x) => x.t === 'f'), 'a frame'); const t = performance.now(), asks = r.said.length; p.say({ t: 'do', n, kind: 'turn', edge: 3, dir: 1, pick: 1 }); await r.until(() => r.said.slice(asks).some((x) => x.t === 'do'), 'the turn'); const d = r.said.at(-1) as Extract<ToRide, { t: 'do' }>; assert.equal(d.kind, 'turn'); r.say({ t: 'did', n: d.n }); await p.until(() => p.said.some((x) => x.t === 'did' && x.n === n), 'that it’s done'); return performance.now() - t; };
  const took = await turn(1); assert.ok(took < 500, `${took} ms`); p.ws.send('ping'); await p.until(() => p.pong() === 1); await put(); assert.deepEqual([r.closed(), p.closed()], [null, null]); await turn(2);
  const two = await open<ToRide, FromRide>({ ...ada, access: 'ses_other' }, 'ride'); await r.until(() => r.closed() !== null); assert.deepEqual(r.said.at(-1), { t: 'bye', why: 'taken' }); assert.equal(r.closed(), 4000);
  // (nothing of it's kept but what a locked phone needs, and that goes)
  p.say({ t: 'away', on: true }); await two.until(() => two.said.some((x) => x.t === 'phones' && x.n === 0)); assert.deepEqual(await kept(), ['away:ses_phone']); two.ws.close(1000); await p.until(() => p.said.at(-1)?.t === 'ride' && !(p.said.at(-1) as { on: boolean }).on); assert.deepEqual(await kept('later'), []);
  assert.deepEqual((await call({ ...ada, via: 'system' }, 'live.end', { body: { access: ['ses_phone'] } })).ok, true); await p.until(() => p.closed() !== null); assert.equal(p.closed(), 4001); const again = await open(phone, 'phone'); assert.equal(again.said.length, 0, 'an ended sign-in is refused');
});
test('two screens take one route: one gets it, however close they are', async () => {
  const sent = await call(phone, 'astra.next.send', { body: { route: 'lake', dir: 1 } }); assert.ok(sent.ok); const { id } = (sent.body as { next: { id: string } }).next, all = await Promise.all(Array.from({ length: 6 }, () => call(ada, 'astra.next.take', { params: { id } }))); assert.equal(all.filter((r) => r.ok).length, 1); assert.ok(all.every((r) => r.ok || r.error.code === 'not_found')); assert.deepEqual((await call(ada, 'astra.next') as { body: unknown }).body, { next: null });
});
