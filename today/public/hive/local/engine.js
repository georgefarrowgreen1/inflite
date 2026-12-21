import { localCompletionPlan, localCompletionResult, packFor, runtime, maxInput, maxChat, contextFor, speedTracker } from "../roof/local-model.js";
import { readWeights } from "../roof/local-weights.js";
import { spelling, tone, passages, reviewLines } from "../roof/local-specialists.js";

const silent = () => {};
let run, busy = false;

async function load(pack, gpu = false) {
  const weights = await readWeights(pack);
  if (pack.id === "spelling") {
    const { default: nspell } = await import("/assets/hive-local/4.0.0/spelling.js");
    const dictionary = nspell(JSON.parse(await weights.text()));
    return ({ task, text }) => {
      if (task !== "spelling") throw Error("invalid");
      return spelling(text, dictionary);
    };
  }
  if (pack.id === "tone") {
    const { init } = await import("/assets/hive-local/4.0.0/tone.js");
    const analyse = init(JSON.parse(await weights.text()));
    return ({ task, text }) => {
      if (task !== "tone") throw Error("invalid");
      return tone(text, analyse);
    };
  }
  const { Wllama } = await import("/assets/hive-local/4.0.0/wllama.js");
  const base = self.location.origin + runtime;
  const llm = new Wllama({ default: base + "wllama.wasm" }, {
    cacheManager: Object.freeze({}), modelManager: Object.freeze({}),
    logger: { debug: silent, info: silent, log: silent, warn: silent, error: silent },
  });
  llm.setCompat({ wasm: base + "compat.wasm" });
  const embedding = pack.id === "meaning";
  // Writing can run on the GPU (WebGPU, Safari 26 on iPhone). Small embedding
  // runs stay on the processor. Keep temporary prompt buffers small on phones.
  // Hive 9.0: LFM2's hybrid layers keep the attention cache small, so Writing has 2,048 tokens of context on the
  // processor and 4,096 on the GPU.
  let onGpu = !embedding && gpu && llm.isSupportWebGPU();
  const context = embedding ? 512 : contextFor(onGpu);
  const params = { n_threads: 1, rpc_workers: 0,
    ...(embedding ? { n_batch: 512, embeddings: true, pooling_type: "mean" } : { n_batch: 128, n_ubatch: 64 }) };
  try { await llm.loadModel([weights], { ...params, n_ctx: context, n_gpu_layers: onGpu ? 99999 : 0 }); }
  catch (error) {
    if (!onGpu) throw error;
    // The GPU path failed to load: report it and use the processor instead.
    onGpu = false;
    self.postMessage({ type: "backend", gpu: false, failed: true });
    try { await llm.exit(); } catch {}
    const cpu = new Wllama({ default: base + "wllama.wasm" }, {
      cacheManager: Object.freeze({}), modelManager: Object.freeze({}),
      logger: { debug: silent, info: silent, log: silent, warn: silent, error: silent },
    });
    cpu.setCompat({ wasm: base + "compat.wasm" });
    await cpu.loadModel([await readWeights(pack)], { ...params, n_ctx: contextFor(false), n_gpu_layers: 0 });
    return writer(cpu, contextFor(false), false);
  }
  if (embedding) return ({ task, text, query }) => {
    const embed = async input => {
      const tokens = await llm.tokenize(input, { parseSpecial:false });
      if (tokens.length > context-4) throw Error("long");
      return (await llm.createEmbedding({ input })).data[0].embedding;
    };
    if (["topics","digest"].includes(task)) return reviewLines(task,text,embed);
    if (!["highlights","search"].includes(task)) throw Error("invalid");
    return passages(task,text,query,embed);
  };
  return writer(llm, context, onGpu);
}

// Longer writing tasks stream their text as it's produced: on a phone the whole
// answer can take many seconds. The page shows partial text as unchecked and
// replaces it with the reviewed result, so nothing skips the answer checks.
const streamed = new Set(["chat", "draft", "reply", "rewrite", "friendly", "formal", "shorten", "bullets"]);
function writer(llm, context, gpu) {
  // (the page never sets brief: only this engine's own measure of its speed does)
  const speed = speedTracker();
  const run = async input => {
    const brief = input.task === "chat" && speed.brief;
    const { messages, maxTokens, omitted } = await localCompletionPlan({ ...input, brief }, context,
      async text => (await llm.tokenize(text, { parseSpecial:false })).length);
    const options = { messages, temperature: 0, max_tokens: maxTokens, chat_template_kwargs: { enable_thinking: false } };
    if (!streamed.has(input.task)) {
      const out = await llm.createChatCompletion(options);
      return localCompletionResult(input.task, out.choices?.[0], omitted);
    }
    let content = "", finish = null, sent = 0, last = 0, first = 0, tokens = 0;
    await llm.createChatCompletion({ ...options, stream: true, onData: chunk => {
      const choice = chunk?.choices?.[0];
      if (typeof choice?.delta?.content === "string" && choice.delta.content) {
        content += choice.delta.content;
        if (!first) first = performance.now(); else tokens++;
      }
      if (choice?.finish_reason) finish = choice.finish_reason;
      const now = Date.now();
      // Post at most every 80 ms to keep the main thread free for scrolling.
      if (content.length > sent && now - last >= 80) {
        sent = content.length; last = now;
        self.postMessage({ type: "partial", text: content });
      }
    } });
    if (first) speed.record(tokens, performance.now() - first);
    const result = localCompletionResult(input.task, { finish_reason: finish, message: { content } }, omitted);
    return brief ? { ...result, brief: true } : result;
  };
  run.gpu = gpu;
  return run;
}

self.onmessage = async ({data}) => {
  if (busy) return;
  busy = true;
  try {
    if (!run && data?.load) {
      run = await load(packFor(data.load), data.gpu === true);
      self.postMessage({ type: "ready", gpu: run.gpu === true });
      return;
    }
    if (!run || typeof data?.text !== "string" || !data.text.trim() || data.text.length > (data.task === "chat" ? maxChat : maxInput)) throw Error("invalid");
    const result = await run(data);
    self.postMessage({ type:"result", ...(typeof result === "string" ? { text:result } : result) });
  } catch (error) {
    const code = ["missing", "integrity", "long", "incomplete"].includes(error.message) ? error.message : "engine";
    self.postMessage({ type: "error", code });
  } finally { busy = false; }
};
