// Run Hive's real engine (today/public/hive/local/engine.js) in Chromium against locally supplied, pinned model files.
// The page installs the model through the real download code, from a copy of local-model.js whose URL for this pack
// points at the local file, which must still match the pinned SHA-256. Nothing else is fetched.
//
//   node tools/hive-engine-probe.mjs <pack> /path/to/model.gguf [script] [/path/to/projector.gguf]
//
// Scripts: cache (prompt caching between turns and workers), schema (typed output), speed (one timed answer),
// rewrite (Hive 9.4's writing tasks and Your voice, with the page's review), index (Hive 9.5's personal index: speed and ranking on Search & highlights), photo (Photos: a rendered poster and receipt through the real reader; give the projector file too).
import { createReadStream, existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { buildLocalRuntime } from './hive-local-assets.mjs';
import { packFor } from '../today/public/hive/roof/local-model.js';

const [id, file, script = 'cache', projectorFile] = process.argv.slice(2);
const pack = packFor(id);
if (pack.projector && (!projectorFile || !existsSync(projectorFile) || statSync(projectorFile).size !== pack.projector.bytes)) throw Error('Give the projector file as the fourth argument');
if (!file || !existsSync(file) || statSync(file).size !== pack.bytes) throw Error('Usage: node tools/hive-engine-probe.mjs <pack> /path/to/model.gguf [cache|schema|speed|rewrite|index]');
const root = fileURLToPath(new URL('../today/public/', import.meta.url));
const assets = mkdtempSync(join(tmpdir(), 'hive-probe-'));
buildLocalRuntime(assets);
const types = { '.js':'text/javascript', '.mjs':'text/javascript', '.wasm':'application/wasm', '.json':'application/json', '.html':'text/html', '.css':'text/css' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/') { res.setHeader('Content-Type', 'text/html'); return res.end('<!doctype html><title>Hive engine probe</title>'); }
  // The model is served from here: local-model.js is sent with this pack's Hugging Face URL pointing at /model.gguf.
  if (path === '/model.gguf' || (path === '/projector.gguf' && projectorFile)) {
    const served = path === '/model.gguf' ? file : projectorFile;
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': statSync(served).size });
    return createReadStream(served).pipe(res);
  }
  if (path === '/hive/roof/local-model.js') {
    res.setHeader('Content-Type', 'text/javascript');
    let source = readFileSync(join(root, path), 'utf8').replace(pack.url, '/model.gguf');
    if (pack.projector) source = source.replace(pack.projector.url, '/projector.gguf');
    return res.end(source);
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
  const images = [];
  if (script === 'photo') {
    const shot = await context.newPage();
    for (const html of [
      `<div style="width:520px;padding:40px;background:#1d3557;color:#fff;font:600 26px/1.35 Arial;text-align:center"><div style="font-size:36px">Norwich Cycling Club</div><div style="font-size:48px;margin:18px 0">Winter social</div><div>Friday 9 January · 7:30pm</div><div>The Plough, St Benedicts Street</div></div>`,
      `<div style="width:360px;padding:28px;background:#fbfaf6;font:20px/1.5 'Courier New',monospace;color:#222"><b>THE CORNER CAFE</b><br>21/12/2026 10:42<br><br>Flat white ....... 3.40<br>Croissant ........ 2.80<br><br><b>TOTAL £6.20</b></div>`]) {
      await shot.setContent('<body style="margin:0;padding:24px;background:#777;display:inline-block">' + html + '</body>');
      images.push([...(await shot.locator('body').screenshot({ type: 'jpeg', quality: 85 }))]);
    }
    await shot.close();
  }
  const out = await page.evaluate(async ({ id, script, images }) => {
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
    if (script === 'index') {
      // Hive 9.5: the personal index's lines, read in batches of six as the index reads them, then questions ranked
      // the way local-index.js ranks them (one-byte meanings, a floor below which nothing is shown).
      const { quantize, similarity, indexLimits } = await import('/hive/roof/local-index.js');
      const lines = ['Bike service · New brakes and chain before the sportive', 'Dentist · Check-up at Riverside Dental, 9am',
        'Sam Lee · Cycling coach, Tuesdays and Thursdays', 'Budget 2027 · Rent, bills, savings for the holiday',
        'Lisbon trip · Flights booked, hotel in Alfama, 3 nights', 'Boiler · Engineer said the pressure valve needs replacing',
        'Priya Shah · Manager at Northwind, prefers email', 'Passport renewal · Photos done, form to post by Friday',
        'Book club · Reading The Overstory for January', 'Car insurance · Renews 14 March, compare quotes first',
        'Mum’s birthday · Dinner at Rosa’s on Saturday', 'Garden · Plant the tulip bulbs before the frost',
        'Team offsite · Agenda: roadmap, hiring, budget review', 'Vet · Max’s vaccinations due in February',
        'Running plan · 10k on Sunday, easy 5k midweek', 'Recipe · Lentil soup with cumin and lemon',
        'Ana Costa · Neighbour, has the spare key', 'Tax return · Gather receipts and P60 by 31 January'];
      const w = await start(), vectors = [];
      for (let i = 0; i < lines.length; i += indexLimits.batch) {
        const r = await step(w, 'vectors ' + (i / indexLimits.batch + 1), { task: 'vectors', text: lines.slice(i, i + indexLimits.batch).join('\n') });
        vectors.push(...(r.vectors || []).map(quantize));
      }
      for (const [question, expected] of [['when is my dentist appointment', 1], ['who coaches my cycling', 2], ['fix my bicycle', 0],
        ['what do I have about the Portugal holiday', 4], ['heating is broken', 5], ['travel documents', 7], ['what is my boss like', 6],
        ['pet appointments', 13], ['what should I cook tonight', 15], ['knitting patterns', -1], ['quantum physics lecture', -1]]) {
        const s0 = performance.now(), r = await ask(w, { task: 'vectors', text: question }), q = quantize(r.vectors[0]);
        const ranked = vectors.map((v, n) => [n, similarity(q, v)]).sort((a, b) => b[1] - a[1]);
        log.push({ step: 'ask: ' + question, ms: Math.round(performance.now() - s0), top: lines[ranked[0][0]].split(' · ')[0], score: +ranked[0][1].toFixed(3),
          second: +ranked[1][1].toFixed(3), right: expected < 0 ? 'none' : ranked[0][0] === expected, expectedScore: expected < 0 ? null : +ranked.find(([n]) => n === expected)[1].toFixed(3) });
      }
      w.terminate();
    }
    if (script === 'rewrite') {
      // Hive 9.4: Rewrite with Hive's new tasks and Your voice, each checked by the same review the page uses.
      const { reviewLocalAnswer } = await import('/hive/roof/local-model.js');
      const w = await start();
      const voice = ['Cheers both, all sorted on my end. Shout if you need anything!', 'Ha, brilliant. Count me in, I will bring the snacks.'];
      const cases = [
        ['expand', { task: 'expand', text: 'thanks for lunch, great to catch up, lets do it again soon' }],
        ['expand (with a time)', { task: 'expand', text: 'running late, there by 7:15pm' }],
        ['translate French', { task: 'translate', language: 'French', text: 'Can we move our meeting to Thursday at 3pm?' }],
        ['translate Spanish', { task: 'translate', language: 'Spanish', text: 'Thanks for the lovely dinner last night.' }],
        ['translate German', { task: 'translate', language: 'German', text: 'The train is delayed by 20 minutes.' }],
        ['friendly, no voice', { task: 'friendly', text: 'Send me the report by Friday.' }],
        ['friendly, voice', { task: 'friendly', text: 'Send me the report by Friday.', voice }],
        ['draft, no voice', { task: 'draft', text: 'Write a short message to Ana saying thanks for the lift home' }],
        ['draft, voice', { task: 'draft', text: 'Write a short message to Ana saying thanks for the lift home', voice }],
        ['shorten', { task: 'shorten', text: 'I just wanted to let you know that I will not be able to make it to the meeting tomorrow morning because of a dentist appointment.' }],
      ];
      for (const [name, input] of cases) {
        const r = await step(w, name, input);
        let review;
        try { review = reviewLocalAnswer(input.task, input.text, r.text || '', input.voice) || 'ok'; } catch (e) { review = 'refused: ' + e.message; }
        log.push({ step: name + ' · review', review });
      }
      w.terminate();
    }
    if (script === 'photo') {
      const w = await start();
      await step(w, 'not a JPEG', { task: 'photo', image: new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4]).buffer });
      for (const [i, bytes] of images.entries()) await step(w, 'photo ' + (i + 1), { task: 'photo', image: new Uint8Array(bytes).buffer });
      w.terminate();
    }
    if (script === 'speed') {
      const w = await start();
      await step(w, 'chat', { task: 'chat', text: 'Explain in a few sentences why the sky looks blue.' });
      w.terminate();
    }
    return log;
  }, { id, script, images });
  for (const line of out) console.log(JSON.stringify(line));
} finally {
  await browser.close();
  server.close();
}
