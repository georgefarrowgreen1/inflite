// What Ask runs on, in a real browser, as the front door serves it: its workers under their own policies, fetching what's asked for,
// keeping it, and opening what a device kept before these files were ours. No model is fetched: the spelling and tone packs go
// the same way, are on our own address, and are small. (What Ask does with a model is in ask.test.ts, with a pretend one.)
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'; import { createServer, type Server } from 'node:http'; import type { AddressInfo } from 'node:net'; import { tmpdir } from 'node:os'; import { extname, join, resolve } from 'node:path';
import type { Browser, BrowserContext, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { pagePolicy, policyOf } from '../../services/web/src/headers.ts';

const root = resolve(import.meta.dirname, '../..'), out = mkdtempSync(join(tmpdir(), 'hive-')), KIND: Record<string, string> = { '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.txt': 'text/plain' }; let s: Server, b: Browser, url = ''; const asked: string[] = [];
/** In the engine's place, at its address and so under its policy: hands the library something that isn't a model, and says what it said. */
const TRY = `import { runtime } from '/hive/roof/local-model.js'; const at = location.origin + runtime, quiet = () => {}, { Wllama } = await import(runtime + 'wllama.js'), w = new Wllama({ default: at + 'wllama.wasm' }, { logger: { debug: quiet, info: quiet, log: quiet, warn: quiet, error: quiet } });
  w.setCompat({ wasm: at + 'compat.wasm' }); postMessage(await w.loadModel([new Blob(['no model'])], { n_ctx: 512, n_threads: 1 }).then(() => 'opened', (e) => e.message));`;
before(async () => {
  const { hiveFiles, hiveEngine } = await import(join(root, 'tools/build.mjs')) as { hiveFiles(out: string): void; hiveEngine(out: string): Promise<void> }; hiveFiles(out); await hiveEngine(out);
  s = createServer((r, a) => { const { pathname, search } = new URL(r.url!, 'http://localhost'), file = join(out, pathname); asked.push(pathname); if (pathname === '/') return void a.writeHead(200, { 'content-type': 'text/html', 'content-security-policy': pagePolicy(url.slice(0, -1), { scripts: [], styles: [] }) }).end('<!DOCTYPE html><title>InFlite</title>'); if (!existsSync(file)) return void a.writeHead(404).end(); const p = policyOf(pathname); a.writeHead(200, { 'content-type': KIND[extname(file)]!, ...(p ? { 'content-security-policy': p } : {}) }).end(search === '?try' ? TRY : readFileSync(file)); });
  await new Promise<void>((done) => { s.listen(0, '127.0.0.1', done); }); url = `http://localhost:${(s.address() as AddressInfo).port}/`; b = await launch();
}, { timeout: 60_000 });
after(async () => { await b?.close(); s?.closeAllConnections(); s?.close(); rmSync(out, { recursive: true, force: true }); });

/** The page's side, as local-tool.js does it: fetch a pack, then ask its worker one thing. */
const at = async (c: BrowserContext) => { const p = await c.newPage(); p.setDefaultTimeout(15_000); await p.goto(url); return p; };
const fetched = (p: Page, id: string) => p.evaluate(async (id) => { const { packFor } = await import('/hive/roof/local-model.js' as string), { install, stateOf } = await import('/hive/roof/local-storage.js' as string), seen: number[] = []; await install(packFor(id), new AbortController().signal, (n: number) => seen.push(n)); return { ...await stateOf(packFor(id)) as { ready: boolean; bytes: number }, upTo: seen.at(-1) }; }, id);
const asks = (p: Page, id: string, text: string) => p.evaluate(async ({ id, text }) => { const { exchange } = await import('/hive/roof/local-storage.js' as string), w = new Worker('/hive/local/engine.js', { type: 'module' }), on = new AbortController().signal; try { await exchange(w, { load: id }, 'ready', on); return (await exchange(w, { task: id, text }, 'result', on) as { text: string }).text; } catch (e) { return `it stopped: ${(e as Error).message}`; } finally { w.terminate(); } }, { id, text });

test('a pack is fetched, checked, kept and used, and isn’t fetched again', { timeout: 60_000 }, async () => {
  const c = await b.newContext(), p = await at(c); assert.equal(await asks(p, 'spelling', 'A quick recieve'), 'it stopped: missing', 'nothing is fetched that nobody asked for');
  const { ready, bytes, upTo } = await fetched(p, 'spelling'); assert.deepEqual({ ready, bytes, upTo }, { ready: true, bytes: 605018, upTo: 100 });
  asked.length = 0; const said = await asks(p, 'spelling', 'I will recieve the colour chart.'); assert.match(said, /recieve → .*receive/); assert.doesNotMatch(said, /colour/, 'it’s British'); assert.ok(!asked.some((f) => f.endsWith('.json')), 'the words come from the device');
  assert.equal((await fetched(p, 'tone')).ready, true); assert.match(await asks(p, 'tone', 'I love this, thank you!'), /Positive/i); await c.close();
});
test('what a device kept before still opens, and one that’s been changed doesn’t', { timeout: 60_000 }, async () => {
  const c = await b.newContext(), p = await at(c), SHA = 'bff370adfd69f413d88d513e7f93104d57f6f812fdc11000805fdb59033fc144';
  // (put there by hand, under the names the first generation's page and the first InFlite 2s gave it)
  const put = (change: boolean) => p.evaluate(async ({ SHA, change }) => { const bytes = new Uint8Array(await (await fetch('/assets/hive-local/4.0.0/english.json')).arrayBuffer()), k = await caches.open('inflite-hive-weights-spelling'); if (change) bytes[9000]! ^= 1; await k.put(`/hive/local/model-${SHA}/0`, new Response(bytes)); await k.put(`/hive/local/model-${SHA}`, new Response(SHA, { headers: { 'X-Last-Used': '1' } })); }, { SHA, change });
  await put(false); asked.length = 0; assert.match(await asks(p, 'spelling', 'I will recieve it.'), /receive/); assert.ok(!asked.some((f) => f.endsWith('.json')), 'and isn’t fetched again');
  await put(true); assert.equal(await asks(p, 'spelling', 'I will recieve it.'), 'it stopped: integrity'); await c.close();
});
test('the library that runs a model starts, under the engine’s own policy, from what’s here', { timeout: 60_000 }, async () => {
  const c = await b.newContext(), p = await at(c); asked.length = 0;
  const said = await p.evaluate(() => new Promise<string>((done) => { const w = new Worker('/hive/local/engine.js?try', { type: 'module' }); w.onmessage = (e) => done(String(e.data)); w.onerror = (e) => done(`it broke: ${e.message}`); }));
  // (its own words for a file that isn't a model, which only its WebAssembly can tell)
  assert.equal(said, 'Failed to load model'); assert.ok(asked.some((f) => /\/4\.0\.0\/(wllama|compat)\.wasm$/.test(f))); await c.close();
});
