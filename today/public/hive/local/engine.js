import { Wllama } from "/assets/hive-local/4.0.0/wllama.js";
import { localTasks, localPrompt } from "../roof/local-model.js";
import { readWeights } from "../roof/local-weights.js";

const context = 768;
const runtime = self.location.origin + "/assets/hive-local/4.0.0/";
const silent = () => {};
let engine, busy = false;

async function load() {
  const weights = await readWeights();
  // Feed a verified blob directly. Do not initialise the library's remote
  // model manager, OPFS downloader or default CDN compatibility fallback.
  const llm = new Wllama({ default: runtime + "wllama.wasm" }, {
    cacheManager: Object.freeze({}), modelManager: Object.freeze({}),
    logger: { debug: silent, info: silent, log: silent, warn: silent, error: silent },
  });
  llm.setCompat({ wasm: runtime + "compat.wasm" });
  await llm.loadModel([weights], { n_ctx: context, n_threads: 1, n_gpu_layers: 0, rpc_workers: 0 });
  return llm;
}

self.onmessage = async ({ data }) => {
  if (busy) return;
  busy = true;
  try {
    if (data === "load" && !engine) {
      engine = await load();
      self.postMessage({ type: "ready" });
      return;
    }
    const { task, text } = data;
    const content = localPrompt(task, text);
    if (!engine || !content) throw Error("invalid");
    const tokens = await engine.tokenize(content, { parseSpecial: false });
    // A correction can be as long as its source. Refuse large inputs instead
    // of returning the beginning of a draft as if it were the full edit.
    const maxTokens = task === "polish" ? Math.max(localTasks.polish[1], tokens.length + 12) : localTasks[task][1];
    // Leave room for the chat template and the whole completion.
    if (tokens.length + maxTokens + 64 > context) throw Error("long");
    const out = await engine.createChatCompletion({
      messages: [{ role: "user", content }], temperature: 0, max_tokens: maxTokens,
      chat_template_kwargs: { enable_thinking: false },
    });
    const choice = out.choices[0];
    if (choice.finish_reason !== "stop" || !choice.message.content?.trim()) throw Error("incomplete");
    self.postMessage({ type: "result", text: choice.message.content.trim() });
  } catch (error) {
    // Never forward model logs or exceptions containing user input.
    const code = ["missing", "integrity", "long", "incomplete"].includes(error.message) ? error.message : "engine";
    self.postMessage({ type: "error", code });
  } finally { busy = false; }
};
