// Run Hive's real engine (today/public/hive/local/engine.js) in Chromium against locally supplied, pinned model files.
// The page installs the model through the real download code, from a copy of local-model.js whose URL for this pack
// points at the local file, which must still match the pinned SHA-256. Nothing else is fetched.
//
//   node tools/hive-engine-probe.mjs <pack> /path/to/model.gguf [script]
//
// Scripts: cache (prompt caching between turns and workers), schema (typed output), speed (one timed answer).
import { createReadStream, existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { buildLocalRuntime } from './hive-local-assets.mjs';
import { packFor } from '../today/public/hive/roof/local-model.js';

const [id, file, script = 'cache'] = process.argv.slice(2);
const pack = packFor(id);
if (!file || !existsSync(file) || statSync(file).size !== pack.bytes) throw Error('Usage: node tools/hive-engine-probe.mjs <pack> /path/to/model.gguf [cache|schema|speed]');
const root = fileURLToPath(new URL('../today/public/', import.meta.url));
const assets = mkdtempSync(join(tmpdir(), 'hive-probe-'));
buildLocalRuntime(assets);
const types = { '.js':'text/javascript', '.mjs':'text/javascript', '.wasm':'application/wasm', '.json':'application/json', '.html':'text/html', '.css':'text/css' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/') { res.setHeader('Content-Type', 'text/html'); return res.end('<!doctype html><title>Hive engine probe</title>'); }
  // The model is served from here: local-model.js is sent with this pack's Hugging Face URL pointing at /model.gguf.
  if (path === '/model.gguf') {
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': statSync(file).size });
    return createReadStream(file).pipe(res);
  }
  if (path === '/hive/roof/local-model.js') {
    res.setHeader('Content-Type', 'text/javascript');
    return res.end(readFileSync(join(root, path), 'utf8').replace(pack.url, '/model.gguf'));
  }
  const base = path.startsWith('/assets/hive-local/') ? assets : root;
  const target = normalize(join(base, path));
  if (!target.startsWith(base) || !existsSync(target) || statSync(target).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[extname(target)] || 'application/octet-stream' });
  createReadStream(target).pipe(res);
});

// A profile on disk: an incognito context's storage quota is too small for the larger models.
const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'hive-profile-')));
const browser = context;
try {
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  await context.route(/^https:\/\//, route => route.abort());
  const page = await context.newPage();
  page.on('console', m => console.error('[page]', m.text()));
  page.on('crash', () => console.error('[page] crashed'));
  await page.goto('http://127.0.0.1:' + server.address().port + '/');
  const out = await page.evaluate(async ({ id, script }) => {
    const { install } = await import('/hive/roof/local-storage.js');
    const { packFor } = await import('/hive/roof/local-model.js');
    const t0 = performance.now();
    await install(packFor(id), new AbortController().signal, () => {});
    const log = [{ step: 'install', ms: Math.round(performance.now() - t0) }];
    console.log('installed');
    const ask = (worker, message) => new Promise((ok, bad) => {
      const timer = setTimeout(() => bad(Error('timeout')), 600000);
      worker.onmessage = ({ data }) => {
        if (['partial', 'backend'].includes(data.type)) return;
        clearTimeout(timer); ok(data);
      };
      worker.onerror = e => { clearTimeout(timer); bad(Error(e.message)); };
      worker.postMessage(message);
    });
    const start = async () => {
      const worker = new Worker('/hive/local/engine.js', { type: 'module' });
      const s = performance.now(), ready = await ask(worker, { load: id, gpu: false });
      log.push({ step: 'load', ms: Math.round(performance.now() - s), ready: ready.type });
      return worker;
    };
    const step = async (worker, name, input) => {
      const s = performance.now(), r = await ask(worker, input);
      console.log('done ' + name + ' ' + r.type + ' ' + JSON.stringify(r.pace || {}));
      log.push({ step: name, ms: Math.round(performance.now() - s), type: r.type, code: r.code, text: (r.text || '').slice(0, 400), pace: r.pace, brief: r.brief });
      return r;
    };
    if (script === 'cache') {
      let w = await start();
      const a1 = await step(w, 'chat 1 (primes slot 0)', { task: 'chat', text: 'What do bees make?' });
      const a2 = await step(w, 'chat 2 (follow-up)', { task: 'chat', text: 'And how do they make it?', previous: [{ prompt: 'What do bees make?', answer: a1.text }] });
      await step(w, 'insight (slot 1)', { task: 'insight', text: 'Why does this matter?\nEvidence: Weather · Rain from 15:00. Dry until then. 5°C.' });
      await step(w, 'chat 3 (slot 0 still warm)', { task: 'chat', text: 'Is it hard work?', previous: [{ prompt: 'What do bees make?', answer: a1.text }, { prompt: 'And how do they make it?', answer: a2.text }] });
      w.terminate();
      w = await start();
      await step(w, 'chat 4 (new worker, restored prompt)', { task: 'chat', text: 'What do ants eat?' });
      await step(w, 'insight 2 (new worker, restored prompt)', { task: 'insight', text: 'Should I ride?\nEvidence: Weather · Rain from 15:00. Dry until then. 5°C.' });
      w.terminate();
      const db = await new Promise(ok => { const r = indexedDB.open('ifl:hive:prompt:v1'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); });
      if (db) {
        const rows = await new Promise(ok => { const r = db.transaction('states').objectStore('states').getAll(); r.onsuccess = () => ok(r.result); });
        log.push({ step: 'saved prompts', rows: rows.map(r => r.state.byteLength) });
      }
    }
    if (script === 'slots') {
      // Save each slot after reading each fixed prompt, straight through the runtime.
      const { Wllama } = await import('/assets/hive-local/4.0.0/wllama.js');
      const { cachedSystem } = await import('/hive/roof/local-model.js');
      const base = location.origin + '/assets/hive-local/4.0.0/';
      const llm = new Wllama({ default: base + 'wllama.wasm' }, { cacheManager: Object.freeze({}), modelManager: Object.freeze({}) });
      const blob = await (await fetch('/model.gguf')).blob();
      await llm.loadModel([blob], { n_threads: 1, rpc_workers: 0, n_batch: 128, n_ubatch: 64, n_parallel: 2, kv_unified: true, n_ctx: 3072, n_gpu_layers: 0 });
      for (const [slot, system] of [[1, 0], [0, 1], [1, 1], [0, 0]]) {
        const prompt = '<|im_start|>system\n' + cachedSystem(system) + '<|im_end|>\n';
        const r = await llm.createCompletion({ prompt, n_predict: 0, max_tokens: 0, temperature: 0, cache_prompt: true, id_slot: slot });
        const state = await llm.saveSlotState(slot);
        log.push({ step: 'slot ' + slot + ' prompt ' + system, bytes: state.byteLength, cached: r.timings?.cache_n, read: r.timings?.prompt_n });
      }
    }
    if (script === 'schema') {
      const w = await start();
      // Single clauses the action rules can't read, as local-plan.js sends them.
      for (const text of ['check haircut friday', 'sort the bike brakes on Monday', 'the bins go out tonight',
        'pick up the parcel tomorrow at 5pm', 'what is the capital of France', 'grab coffee with Ana thursday at 10:30'])
        await step(w, 'plan: ' + text, { task: 'plan', text });
      w.terminate();
    }
    if (script === 'speed') {
      const w = await start();
      await step(w, 'chat', { task: 'chat', text: 'Explain in a few sentences why the sky looks blue.' });
      w.terminate();
    }
    return log;
  }, { id, script });
  for (const line of out) console.log(JSON.stringify(line));
} finally {
  await browser.close();
  server.close();
}
