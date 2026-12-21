// Read rendered test images with a local vision model and its projector in Chromium, through Hive's wasm runtime, and
// score each answer: how many of the image's words it found, and how many words it added that aren't in the image.
//
//   node tools/hive-vision-probe.mjs /path/to/model.gguf /path/to/mmproj.gguf [prompt]
//
// Nothing is fetched: the runtime is built locally and the two files are served from disk.
import { createReadStream, existsSync, mkdtempSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';
import { buildLocalRuntime } from './hive-local-assets.mjs';

const [model, projector, prompt = 'Write out all the text in this image, line by line, exactly as written. Output only the text. If there is no text, say: No text.'] = process.argv.slice(2);
if (!model || !existsSync(model) || !projector || !existsSync(projector)) throw Error('Usage: node tools/hive-vision-probe.mjs model.gguf mmproj.gguf [prompt]');

export const cases = [
  { name:'receipt', words:'THE CORNER CAFE 21/12/2026 10:42 Flat white 3.40 Croissant 2.80 TOTAL £6.20 Paid by card Thank you',
    html:`<div style="width:360px;padding:28px;background:#fbfaf6;font:20px/1.5 'Courier New',monospace;color:#222;transform:rotate(-2deg)">
      <b style="font-size:24px">THE CORNER CAFE</b><br>21/12/2026 10:42<br><br>Flat white ....... 3.40<br>Croissant ........ 2.80<br>
      <br><b>TOTAL £6.20</b><br>Paid by card<br><br>Thank you</div>` },
  { name:'poster', words:'Norwich Cycling Club Winter social Friday 9 January 7:30pm The Plough St Benedicts Street All welcome',
    html:`<div style="width:520px;padding:40px;background:linear-gradient(#1d3557,#457b9d);color:#fff;font:600 26px/1.35 Helvetica,Arial;text-align:center">
      <div style="font-size:36px">Norwich Cycling Club</div><div style="font-size:48px;margin:18px 0">Winter social</div>
      <div>Friday 9 January · 7:30pm</div><div>The Plough, St Benedicts Street</div><div style="margin-top:20px;font-size:22px">All welcome</div></div>` },
  { name:'whiteboard', words:'Sprint plan 1 fix login bug 2 ship Hive 9.3 3 review budget by Thursday',
    html:`<div style="width:560px;padding:36px;background:#f4f6f4;color:#1546a0;font:30px/1.6 'Comic Sans MS','Segoe Print',cursive;transform:rotate(1.5deg);box-shadow:inset 0 0 40px #ccd">
      <u>Sprint plan</u><br>1. fix login bug<br>2. ship Hive 9.3<br>3. review budget by Thursday</div>` },
  { name:'message', words:'Alex Morgan Can you confirm for Saturday\'s ride by Friday Start 9am at the market 14:05',
    html:`<div style="width:390px;padding:16px;background:#fff;font:17px/1.4 -apple-system,Helvetica,Arial">
      <div style="font-weight:600;margin-bottom:8px">Alex Morgan</div>
      <div style="background:#e9e9eb;border-radius:18px;padding:10px 14px;max-width:290px">Can you confirm for Saturday's ride by Friday? Start 9am at the market.</div>
      <div style="color:#888;font-size:13px;margin-top:6px">14:05</div></div>` },
  { name:'no text', words:'',
    html:`<div style="width:420px;height:300px;background:radial-gradient(circle at 30% 40%,#f4a261,#e76f51 30%,#264653 70%)"></div>` },
];
const tokens = s => (s.toLowerCase().normalize('NFKC').match(/[\p{L}\d£:/.']+/gu) || []).map(w => w.replace(/^[.']+|[.']+$/g, '')).filter(Boolean);
export function score(expected, answer) {
  const want = tokens(expected), got = tokens(answer), seen = new Set(got), known = new Set(want);
  const found = want.filter(w => seen.has(w)).length;
  const added = got.filter(w => !known.has(w) && !['no', 'text', '...', '.'].includes(w));
  return { recall: want.length ? found / want.length : (/no text/i.test(answer) ? 1 : 0), added: [...new Set(added)] };
}

const assets = mkdtempSync(join(tmpdir(), 'hive-vision-'));
buildLocalRuntime(assets);
const types = { '.js':'text/javascript', '.wasm':'application/wasm' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/') { res.setHeader('Content-Type', 'text/html'); return res.end('<!doctype html><title>Hive vision probe</title>'); }
  const file = path === '/model.gguf' ? model : path === '/mmproj.gguf' ? projector : null;
  if (file) { res.writeHead(200, { 'Content-Type':'application/octet-stream', 'Content-Length':statSync(file).size }); return createReadStream(file).pipe(res); }
  const target = normalize(join(assets, path));
  if (!path.startsWith('/assets/hive-local/') || !target.startsWith(assets) || !existsSync(target) || statSync(target).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type':types[extname(target)] || 'application/octet-stream' });
  createReadStream(target).pipe(res);
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const browser = await chromium.launch();
try {
  const shots = await browser.newPage({ deviceScaleFactor:1 });
  const images = [];
  for (const c of cases) {
    await shots.setContent(`<body style="margin:0;padding:24px;background:#777;display:inline-block">${c.html}</body>`);
    images.push([...(await shots.locator('body').screenshot({ type:'jpeg', quality:85 }))]);
  }
  const page = await browser.newPage();
  page.on('console', m => console.error('[page]', m.text()));
  await page.goto('http://127.0.0.1:' + server.address().port + '/');
  const extra = process.env.EXTRA ? JSON.parse(process.env.EXTRA) : {};
  const out = await page.evaluate(async ({ images, prompt, extra }) => {
    globalThis.EXTRA = extra;
    const { Wllama } = await import('/assets/hive-local/4.0.0/wllama.js');
    const base = location.origin + '/assets/hive-local/4.0.0/';
    const silent = () => {};
    const llm = new Wllama({ default: base + 'wllama.wasm' }, { cacheManager:Object.freeze({}), modelManager:Object.freeze({}),
      logger:{ debug:silent, info:silent, log:silent, warn:silent, error:silent } });
    llm.setCompat({ wasm: base + 'compat.wasm' });
    const t0 = performance.now();
    const blobs = [await (await fetch('/model.gguf')).blob(), await (await fetch('/mmproj.gguf')).blob()];
    await llm.loadModel(blobs, { n_threads:1, rpc_workers:0, n_batch:512, n_ubatch:512, n_ctx:4096, n_gpu_layers:0 });
    const log = [{ step:'load', ms:Math.round(performance.now() - t0), info:JSON.stringify(llm.getLoadedContextInfo?.() || {}).slice(0, 300) }];
    for (const bytes of images) {
      const s = performance.now();
      try {
        const r = await llm.createChatCompletion({ messages:[{ role:'user', content:[{ type:'image', data:new Uint8Array(bytes).buffer }, { type:'text', text:prompt }] }],
          max_tokens:160, temperature:0, ...(globalThis.EXTRA || {}) });
        log.push({ ms:Math.round(performance.now() - s), text:r.choices?.[0]?.message?.content || '', finish:r.choices?.[0]?.finish_reason, timings:r.timings });
      } catch (error) { log.push({ ms:Math.round(performance.now() - s), error:String(error) }); }
    }
    return log;
  }, { images, prompt, extra });
  console.log(JSON.stringify(out[0]));
  out.slice(1).forEach((r, i) => console.log(JSON.stringify({ case:cases[i].name, ms:r.ms, ...score(cases[i].words, r.text || ''), finish:r.finish,
    image_tokens:r.timings?.prompt_n, text:(r.text || r.error || '').replace(/\n/g, ' | ').slice(0, 300) })));
} finally {
  await browser.close();
  server.close();
}
