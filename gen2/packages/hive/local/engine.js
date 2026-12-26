import { localCompletionPlan, localCompletionResult, packFor, runtime, maxInput, maxChat, contextFor, speedTracker, sideContext, slotFor, contextOf, cachedSystem, planSchema, isVision, maxPhoto, photoPrompt, photoSampling, photoText } from "../roof/local-model.js";
import { promptCache, systemPrefix, keyOf, MAX_STATE } from "../roof/local-prompt-cache.js";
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
  if (isVision(pack)) return reader(llm, pack, gpu && llm.isSupportWebGPU(), base);
  const embedding = pack.id === "meaning";
  // Writing can run on the GPU (WebGPU, Safari 26 on iPhone). Small embedding
  // runs stay on the processor. Keep temporary prompt buffers small on phones.
  // Hive 9.0: LFM2's hybrid layers keep the attention cache small, so Writing has 2,048 tokens of context on the
  // processor and 4,096 on the GPU.
  let onGpu = !embedding && gpu && llm.isSupportWebGPU();
  const context = embedding ? 512 : contextFor(onGpu);
  // Hive 9.1: two slots share one cache (chat, and everything else), with room for both at once.
  const params = { n_threads: 1, rpc_workers: 0,
    ...(embedding ? { n_batch: 512, embeddings: true, pooling_type: "mean" } : { n_batch: 128, n_ubatch: 64, n_parallel: 2, kv_unified: true }) };
  const room = c => embedding ? c : c + sideContext;
  try { await llm.loadModel([weights], { ...params, n_ctx: room(context), n_gpu_layers: onGpu ? 99999 : 0 }); }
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
    await cpu.loadModel([await readWeights(pack)], { ...params, n_ctx: room(contextFor(false)), n_gpu_layers: 0 });
    return writer(cpu, contextFor(false), false, pack);
  }
  if (embedding) return ({ task, text, query }) => {
    const embed = async input => {
      const tokens = await llm.tokenize(input, { parseSpecial:false });
      if (tokens.length > context-4) throw Error("long");
      return (await llm.createEmbedding({ input })).data[0].embedding;
    };
    // Hive 9.5: the personal index (roof/local-index.js) keeps each short line's meaning, and a question's.
    if (task === "vectors") {
      const lines = text.split("\n");
      if (lines.length > 6 || lines.some(line => !line.trim() || line.length > 190)) throw Error("invalid");
      return (async () => {
        const vectors = [];
        for (const line of lines) vectors.push(Array.from(await embed(line)));
        return { vectors };
      })();
    }
    if (["topics","digest"].includes(task)) return reviewLines(task,text,embed);
    if (!["highlights","search"].includes(task)) throw Error("invalid");
    return passages(task,text,query,embed);
  };
  return writer(llm, context, onGpu, pack);
}

// Hive 9.3: Photos reads the text in one JPEG the page made from a photo the person chose. The fixed prompt is the
// only text the model sees, and its answer is returned as unchecked text for the person to compare with the photo.
// A JPEG starts FF D8 FF; anything else, or anything larger than maxPhoto, is refused.
const jpeg = bytes => bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
async function reader(llm, pack, gpu, base) {
  const files = async () => [await readWeights(pack), await readWeights(pack.projector)];
  const params = { n_threads: 1, rpc_workers: 0, n_batch: 512, n_ubatch: 512, n_ctx: 4096 };
  let onGpu = gpu;
  try { await llm.loadModel(await files(), { ...params, n_gpu_layers: onGpu ? 99999 : 0 }); }
  catch (error) {
    if (!onGpu) throw error;
    onGpu = false;
    self.postMessage({ type: "backend", gpu: false, failed: true });
    try { await llm.exit(); } catch {}
    const { Wllama } = await import("/assets/hive-local/4.0.0/wllama.js");
    llm = new Wllama({ default: base + "wllama.wasm" }, {
      cacheManager: Object.freeze({}), modelManager: Object.freeze({}),
      logger: { debug: silent, info: silent, log: silent, warn: silent, error: silent },
    });
    llm.setCompat({ wasm: base + "compat.wasm" });
    await llm.loadModel(await files(), { ...params, n_gpu_layers: 0 });
  }
  const read = async ({ task, image }) => {
    if (task !== "photo" || !(image instanceof ArrayBuffer) || !image.byteLength || image.byteLength > maxPhoto || !jpeg(new Uint8Array(image, 0, 4))) throw Error("invalid");
    const started = performance.now();
    const out = await llm.createChatCompletion({ ...photoSampling,
      messages: [{ role: "user", content: [{ type: "image", data: image }, { type: "text", text: photoPrompt }] }] });
    const choice = out.choices?.[0];
    if (typeof choice?.message?.content !== "string") throw Error("incomplete");
    const pace = measured(out.timings, 0, performance.now() - started);
    return { text: photoText(choice.message.content, choice.finish_reason), partial: choice.finish_reason === "length", ...(pace ? { pace } : {}) };
  };
  read.gpu = onGpu;
  return read;
}

// Longer writing tasks stream their text as it's produced: on a phone the whole
// answer can take many seconds. The page shows partial text as unchecked and
// replaces it with the reviewed result, so nothing skips the answer checks.
const streamed = new Set(["chat", "draft", "reply", "rewrite", "friendly", "formal", "shorten", "bullets"]);
// What the page may keep about an answer's speed: counts and rates, never text.
function measured(timings, tokens, ms) {
  const n = Number(timings?.predicted_n), rate = Number(timings?.predicted_per_second);
  const out = Number.isFinite(n) && n > 0 && Number.isFinite(rate) && rate > 0
    ? { tokens:n, rate, ms:Number(timings.predicted_ms) || n / rate * 1000 }
    : tokens > 0 && ms > 0 ? { tokens, rate:tokens / (ms / 1000), ms } : null;
  if (!out) return null;
  const read = Number(timings?.prompt_per_second), cached = Number(timings?.cache_n), fresh = Number(timings?.prompt_n);
  if (Number.isFinite(read) && read > 0) out.read = read;
  if (Number.isFinite(cached) && cached >= 0) out.cached = cached;
  if (Number.isFinite(fresh) && fresh >= 0) out.fresh = fresh;
  return out;
}

function writer(llm, context, gpu, pack) {
  // (the page never sets brief: only this engine's own measure of its speed does)
  const speed = speedTracker();
  // Hive 9.1: each slot starts from its processed system prompt, restored from the last worker or read once and
  // saved. Any failure here only costs the time it would have saved: the request then runs as before.
  const cache = promptCache();
  let template = "";
  try { template = llm.getChatTemplate() || ""; } catch {}
  let pinned = true;
  const primed = new Map();
  async function prime(slot) {
    const prefix = systemPrefix(template, cachedSystem(slot));
    if (!prefix || !crypto?.subtle) return null;
    const key = await keyOf([pack.sha256, gpu ? "gpu" : "cpu", context + sideContext, slot, prefix, runtime]);
    const saved = await cache.get(key);
    if (saved && !saved.byteLength) return null;
    if (saved) {
      try { if (await llm.restoreSlotState(saved, slot) > 0) return key; } catch {}
      await cache.drop(key);
    }
    // Read the prompt alone into the slot (n_predict 0 writes nothing), then keep that state for the next worker.
    await llm.createCompletion({ prompt:prefix, n_predict:0, max_tokens:0, temperature:0, cache_prompt:true, id_slot:slot });
    // (wllama 4.0.0 returns a near-empty state for the second slot; only a real one is worth keeping)
    const state = await llm.saveSlotState(slot);
    if (state?.byteLength >= 4096 && state.byteLength <= MAX_STATE) await cache.put(key, state);
    return key;
  }
  const primedFor = slot => {
    if (!primed.has(slot)) primed.set(slot, prime(slot).catch(() => null));
    return primed.get(slot);
  };
  // Only chat and insight begin with a fixed system message; each is checked once, on its first request.
  const checked = new Set();
  async function complete(options, task) {
    const slot = slotFor(task);
    const key = pinned && ["chat","insight"].includes(task) && !checked.has(slot) ? await primedFor(slot) : null;
    checked.add(slot);
    try { return { out: await options.send(pinned ? { id_slot:slot, cache_prompt:true } : {}), key }; }
    catch (error) {
      if (!pinned || options.started()) throw error;
      // A build that refuses a pinned slot answers unpinned from now on.
      pinned = false;
      return { out: await options.send({}), key:null };
    }
  }
  const run = async input => {
    const brief = input.task === "chat" && speed.brief;
    const { messages, maxTokens, omitted } = await localCompletionPlan({ ...input, brief }, contextOf(input.task, context),
      async text => (await llm.tokenize(text, { parseSpecial:false })).length);
    const options = { messages, temperature: 0, max_tokens: maxTokens, chat_template_kwargs: { enable_thinking: false },
      // Hive 9.2: a plan can only be JSON in this shape (the server turns the schema into a grammar).
      ...(input.task === "plan" ? { response_format: { type: "json_schema", json_schema: { name: "plan", schema: planSchema, strict: true } } } : {}) };
    let content = "", finish = null, sent = 0, last = 0, first = 0, tokens = 0, timings = null;
    const send = extra => streamed.has(input.task)
      ? llm.createChatCompletion({ ...options, ...extra, stream: true, onData: chunk => {
          const choice = chunk?.choices?.[0];
          if (chunk?.timings) timings = chunk.timings;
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
        } })
      : llm.createChatCompletion({ ...options, ...extra });
    const { out, key } = await complete({ send, started: () => !!content }, input.task);
    if (out?.timings) timings = out.timings;
    const pace = measured(timings, tokens, first ? performance.now() - first : 0);
    // A restored prompt the server didn't reuse is no help: stop restoring it.
    if (key && timings && Number(timings.cache_n) === 0) { void cache.useless(key); primed.set(slotFor(input.task), Promise.resolve(null)); }
    if (pace && streamed.has(input.task)) speed.record(pace.tokens, pace.ms);
    const result = streamed.has(input.task)
      ? localCompletionResult(input.task, { finish_reason: finish, message: { content } }, omitted)
      : localCompletionResult(input.task, out.choices?.[0], omitted);
    return { ...result, ...(brief ? { brief: true } : {}), ...(pace ? { pace } : {}) };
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
    if (!run) throw Error("invalid");
    if (data?.task !== "photo" && (typeof data?.text !== "string" || !data.text.trim() || data.text.length > (data.task === "chat" ? maxChat : maxInput))) throw Error("invalid");
    const result = await run(data);
    self.postMessage({ type:"result", ...(typeof result === "string" ? { text:result } : result) });
  } catch (error) {
    const code = ["missing", "integrity", "long", "incomplete"].includes(error.message) ? error.message : "engine";
    self.postMessage({ type: "error", code });
  } finally { busy = false; }
};
