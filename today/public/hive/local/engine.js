import { localTasks, localPrompt, chatMessages, packFor, runtime, maxInput } from "../roof/local-model.js";
import { readWeights } from "../roof/local-weights.js";
import { spelling, tone, passages } from "../roof/local-specialists.js";

const silent = () => {};
let run, busy = false;

async function load(pack) {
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
  const context = embedding ? 512 : 768;
  await llm.loadModel([weights], { n_ctx: context, n_threads: 1, n_gpu_layers: 0, rpc_workers: 0,
    ...(embedding ? { n_batch: 512, embeddings: true, pooling_type: "mean" } : {}) });
  if (embedding) return ({ task, text, query }) => {
    if (!["highlights","search"].includes(task)) throw Error("invalid");
    return passages(task, text, query, async input => {
      const tokens = await llm.tokenize(input, { parseSpecial:false });
      if (tokens.length > context-4) throw Error("long");
      return (await llm.createEmbedding({ input })).data[0].embedding;
    });
  };
  return async ({ task, text, previous }) => {
    const content = localPrompt(task, text);
    if (!content) throw Error("invalid");
    const messages = task === "chat" ? chatMessages(content, previous) : [{ role:"user", content }];
    const tokens = await llm.tokenize(messages.map(message => message.content).join("\n"), { parseSpecial: false });
    const maxTokens = task === "polish" ? Math.max(localTasks.polish[1], tokens.length + 12) : localTasks[task][1];
    if (tokens.length + maxTokens + 64 > context) throw Error("long");
    const out = await llm.createChatCompletion({
      messages, temperature: 0, max_tokens: maxTokens,
      chat_template_kwargs: { enable_thinking: false },
    });
    const choice = out.choices[0];
    if (choice.finish_reason !== "stop" || !choice.message.content?.trim()) throw Error("incomplete");
    return choice.message.content.trim();
  };
}

self.onmessage = async ({data}) => {
  if (busy) return;
  busy = true;
  try {
    if (!run && data?.load) {
      run = await load(packFor(data.load));
      self.postMessage({ type: "ready" });
      return;
    }
    if (!run || typeof data?.text !== "string" || !data.text.trim() || data.text.length > maxInput) throw Error("invalid");
    self.postMessage({ type: "result", text: await run(data) });
  } catch (error) {
    const code = ["missing", "integrity", "long", "incomplete"].includes(error.message) ? error.message : "engine";
    self.postMessage({ type: "error", code });
  } finally { busy = false; }
};
