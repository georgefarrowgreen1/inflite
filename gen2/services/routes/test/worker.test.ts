// The Worker itself, on real workerd with its own wrangler.jsonc's limits: one request taking over from another, which a test on Node can't show, and the thirty-first call.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { build } from 'esbuild'; import { Miniflare, Response as Said, convertV4MiniflareOptions } from 'miniflare'; import type { Actor, Reply, RouteName } from '@inflite/contract'; import { newId } from '@inflite/server';
import { jsonc } from '../../../tools/source.mjs'; import { testActor } from '@inflite/server/testing.ts'; import { measured } from '../src/lonlat.ts'; import { STREET, ada, bath, drawn, frome, sent, tom, wells, zigzag } from './stand.ts';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url)), config = jsonc(readFileSync(here('../wrangler.jsonc'), 'utf8')) as { compatibility_date: string; ratelimits: { name: string; namespace_id: string; simple: { limit: number; period: 60 } }[] };
let mf: Miniflare, url: URL, slow = 0, now = 0, most = 0, ended = 0;
before(async () => {
  const out = await build({ entryPoints: [here('../src/index.ts')], bundle: true, write: false, format: 'esm', target: 'es2024', conditions: ['workerd'], external: ['cloudflare:*'] });
  const router = async (r: Request) => { const s = await sent(new Request(r.url, { method: r.method, headers: [...r.headers].filter(([k]) => k === 'content-type'), body: await r.text() })); most = Math.max(most, ++now); await new Promise((ok) => setTimeout(ok, slow)); now--; ended++; const line = zigzag(s.points, 1.1); return Said.json({ type: 'FeatureCollection', features: [drawn(line, [[measured(line).metres, STREET]])] }); };
  mf = new Miniflare(convertV4MiniflareOptions({ port: 0, cf: false, workers: [
    { name: 'front', modules: true, script: 'export default { async fetch(r, env) { const { leaves, ...c } = await r.json(), all = env.ROUTES.call(c); return Response.json(await (leaves ? Promise.race([all, new Promise((ok) => setTimeout(ok, leaves, null))]) : all)); } }', compatibilityDate: config.compatibility_date, serviceBindings: { ROUTES: 'routes' } },
    { name: 'routes', modules: true, script: out.outputFiles[0]!.text, compatibilityDate: config.compatibility_date, ratelimits: Object.fromEntries(config.ratelimits.map((x) => [x.name, { namespace_id: x.namespace_id, simple: x.simple }])), serviceBindings: { ROUTER: router as never } },
  ] })); url = await mf.ready;
});
after(() => mf?.dispose());
const call = async (actor: Actor, body: object, route: RouteName = 'routes.find', o: { /** the front door stops waiting after so long, and all that was for it ends */ leaves?: number } = {}): Promise<Reply> => await (await fetch(url, { method: 'POST', body: JSON.stringify({ ...o, route, actor, params: {}, query: {}, request: newId('req'), origin: 'https://2.inflite.ai', agent: 'Test', body: { by: 'road', rough: false, again: 0, ...body } }) })).json() as Reply, said = (r: Reply) => r.ok ? 'done' : r.error.message;
const rest = (ms: number) => new Promise((ok) => setTimeout(ok, ms)), way = { points: [bath, frome] };

test('a newer request stops an older one within a second or so, and waits for the machine it had', { timeout: 30_000 }, async () => {
  slow = 2500; const from = Date.now(), old = call(ada, way).then((r) => ({ said: said(r), after: Date.now() - from })); await rest(300); const newer = call(ada, { points: [bath, wells] }), other = call(tom, way), was = await old; assert.equal(was.said, 'A newer search has taken over.'); assert.ok(was.after < 2000, `${was.after} ms`); assert.equal(ended, 0, 'it’s still being worked out');
  assert.deepEqual([said(await newer), said(await other)], ['done', 'done']); assert.equal(most, 2, 'one each'); assert.equal(ended, 3); slow = 0; assert.equal(said(await call(ada, way, 'routes.plan')), 'done', 'and nothing’s left in the way');
});
test('one whose page has gone, or that the front door gave up on, holds up the next only until its machine has ended', { timeout: 60_000 }, async () => {
  slow = 2500; const who = testActor({ account: 'acc_gone' }), before = ended; assert.equal(await call(who, way, 'routes.find', { leaves: 400 }), null); const from = Date.now(); assert.equal(ended, before); const next = said(await call(who, way)), after = Date.now() - from; slow = 0; assert.equal(next, 'done'); assert.ok(after < 9000, `${after} ms`); assert.equal(ended, before + 2);
});
test('loops, and three at the most', async () => { const r = await call(testActor({ account: 'acc_loops' }), { points: [bath], loop: 30000 }); assert.ok(r.ok); assert.ok((r.body as { ways: unknown[] }).ways.length <= 3); });
test('thirty calls a minute each, however they’re asked for', async () => {
  const maya = testActor({ account: 'acc_maya' }); let n = 0, r: Reply; do { r = await call(maya, way, n % 2 ? 'routes.find' : 'routes.plan'); n++; } while (r.ok && n < 62); assert.ok(!r.ok); assert.equal(r.error.code, 'slow_down'); assert.equal(r.error.retry, 60); assert.match(r.error.message, /^That’s a lot of searches/); assert.ok(n >= 31, `${n}`);
});
