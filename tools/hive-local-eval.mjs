// Reproduce the writing comparison with a locally supplied, approved GGUF.
// Nothing is downloaded, no API or InFlite credentials are required.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright';
import { buildGrounding, insightPrompt } from '../today/public/hive/roof/local-data.js';
import { inboxReview } from '../today/public/hive/roof/local-answers.js';
import { localTasks, localCompletionPlan, localCompletionResult, checkedInsight } from '../today/public/hive/roof/local-model.js';

const read = file => JSON.parse(readFileSync(new URL('../hive/quality/local/' + file, import.meta.url), 'utf8'));
const [file, browserName = 'chromium', count = '20', ...apps] = process.argv.slice(2);
if (!file || !['chromium','webkit'].includes(browserName) || !/^(?:[1-9]|[1-4]\d|50|insights)$/.test(count)) {
  throw Error('Usage: node tools/hive-local-eval.mjs /path/to/model.gguf [chromium|webkit] [1-50|insights [app ...]]');
}
const hash = createHash('sha256');
for await (const part of createReadStream(file)) hash.update(part);
const digest = hash.digest('hex');
const model = Object.values(read('models.json')).find(m => m.sha256 === digest);
if (!model) throw Error('File does not match a tested model revision.');
const tasks = {
  ...localTasks,
  deadline: ['Copy the exact deadline, including the day and time. If there is no deadline output None. Only output the deadline or None.', 20],
  app: ['Choose the InFlite app that handles this request. Output exactly one of these names: Calendar, Mail, Weather, Fitness, Notes.', 12],
};

const modules = path => fileURLToPath(new URL('../node_modules/@wllama/' + path, import.meta.url));
const files = new Map([
  ['/model.gguf', file],
  ['/runtime.js', modules('wllama/esm/index.min.js')],
  ['/runtime.wasm', modules('wllama/esm/wasm/wllama.wasm')],
  ['/compat.wasm', modules('wllama-compat/wasm/wllama.wasm')],
]);
const server = createServer((req, res) => {
  res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self' blob:");
  if (req.url === '/') {
    res.setHeader('Content-Type', 'text/html');
    return res.end('<!doctype html><title>Hive Local evaluation</title>');
  }
  if (req.url === '/bench.js') {
    res.setHeader('Content-Type', 'text/javascript');
    return res.end(`import { Wllama } from '/runtime.js';
      const llm = new Wllama({ default: location.origin + '/runtime.wasm' },
        { cacheManager: Object.freeze({}), modelManager: Object.freeze({}) });
      llm.setCompat({ wasm: location.origin + '/compat.wasm' });
      self.onmessage = async ({data}) => {
        const start = performance.now();
        try {
          if (!data) {
            const blob = await (await fetch('/model.gguf')).blob();
            await llm.loadModel([blob], { n_ctx:768, n_threads:1, n_gpu_layers:0, rpc_workers:0 });
            return postMessage({loadMs:Math.round(performance.now()-start)});
          }
          if (data.count) return postMessage({tokens:(await llm.tokenize(data.count,{parseSpecial:false})).length});
          const response = await llm.createChatCompletion({messages:data.messages || [{role:'user',content:data.prompt}],
            temperature:0, chat_template_kwargs:{enable_thinking:false}, max_tokens:data.limit});
          const answer = response.choices[0];
          postMessage({answer:answer.message.content, finish:answer.finish_reason, ms:Math.round(performance.now()-start)});
        } catch(e) { postMessage({error:String(e)}); }
      };`);
  }
  const path = files.get(req.url);
  if (!path) { res.writeHead(404); return res.end(); }
  const type = path.endsWith('.js') ? 'text/javascript' : path.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
  res.writeHead(200, { 'Content-Type':type, 'Content-Length':statSync(path).size });
  createReadStream(path).pipe(res);
});

let browser;
try {
  await new Promise((ok,bad) => server.on('error',bad).listen(0,'127.0.0.1',ok));
  const executablePath = process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  browser = browserName === 'webkit' ? await webkit.launch() : await chromium.launch({ executablePath });
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:' + server.address().port);
  const run = data => page.evaluate(input => new Promise((ok, bad) => {
    const worker = window.worker ||= new Worker('/bench.js', { type:'module' });
    const timer = setTimeout(() => bad(Error('Model timed out')), 120000);
    worker.onerror = e => { clearTimeout(timer); bad(Error(e.message)); };
    worker.onmessage = e => {
      clearTimeout(timer);
      if (e.data.error) bad(Error(e.data.error)); else ok(e.data);
    };
    worker.postMessage(input);
  }), data);
  const load = await run(null);
  await context.setOffline(true);
  console.log(JSON.stringify({model:model.name, digest, browser:browserName, version:browser.version(), ...load}));
  if (count==='insights') {
    for (const {question,app,items,text,market,summaries,dialogue} of read('insights.json')) {
      if (apps.length && !apps.includes(app)) continue;
      const result=items ? inboxReview({view:'attention'},{items}) : {text,market,summaries};
      const input=insightPrompt({...buildGrounding({app},result),dialogue},question);
      if (!input) { console.log(JSON.stringify({app,question,skipped:true})); continue; }
      const {messages,maxTokens:limit}=await localCompletionPlan({task:'insight',text:input},768,
        async count=>(await run({count})).tokens);
      const answer=await run({messages,limit});
      const choice={message:{content:answer.answer},finish_reason:answer.finish};
      const completion=localCompletionResult('insight',choice,false);
      const accepted=checkedInsight(input,completion.text);
      console.log(JSON.stringify({app,question,...answer,accepted}));
    }
  } else for (const [task, input] of read('cases.json').slice(0, Number(count))) {
    const [instruction, limit] = tasks[task];
    const answer = await run({prompt:instruction + '\n\nText: ' + JSON.stringify(input), limit});
    console.log(JSON.stringify({task, input, ...answer}));
  }
} finally {
  await browser?.close();
  server.close();
}
