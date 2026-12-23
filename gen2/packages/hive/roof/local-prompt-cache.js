// Hive 9.1: the engine's processed system prompts, kept between workers. Each entry is the state of one slot after
// it has read a fixed, public system prompt and nothing else, so it holds no message, answer or account data. A new
// worker restores it instead of reading the prompt again, which on an iPhone's processor takes seconds.
//
// The key names the model file, the processor or graphics processor, the context size, the slot, the prompt and the
// runtime, so a state is only ever restored into the engine that made it. An empty entry marks a prompt whose state
// didn't help (the server reused none of it): the engine stops trying for that key.

const NAME = "ifl:hive:prompt:v1", STORE = "states", KEEP = 6;
export const MAX_STATE = 64 * 1024 * 1024;

function request(operation) {
  return new Promise((resolve, reject) => {
    operation.onsuccess = () => resolve(operation.result);
    operation.onerror = () => reject(operation.error || Error("store"));
  });
}

export function indexedPromptStore(factory = globalThis.indexedDB) {
  let opened;
  const open = () => opened ??= new Promise((resolve, reject) => {
    if (!factory?.open) return reject(Error("store"));
    const req = factory.open(NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "key" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || Error("store"));
  });
  const run = async (mode, action) => {
    const db = await open(), tx = db.transaction(STORE, mode), result = await request(action(tx.objectStore(STORE)));
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = tx.onabort = () => reject(tx.error || Error("store")); });
    return result;
  };
  return {
    get: key => run("readonly", store => store.get(key)),
    all: () => run("readonly", store => store.getAll()),
    put: row => run("readwrite", store => store.put(row)),
    remove: key => run("readwrite", store => store.delete(key)),
  };
}

export function promptCache(store = indexedPromptStore()) {
  return {
    // A saved state (Uint8Array), an empty array for a key that didn't help, or null.
    async get(key) {
      try {
        const row = await store.get(key);
        return row?.state instanceof Uint8Array ? row.state : null;
      } catch { return null; }
    },
    async put(key, state) {
      if (!(state instanceof Uint8Array) || state.byteLength > MAX_STATE) return false;
      try {
        await store.put({ key, state, at: Date.now() });
        const rows = (await store.all()).sort((a, b) => b.at - a.at);
        for (const row of rows.slice(KEEP)) await store.remove(row.key);
        return true;
      } catch { return false; }
    },
    useless(key) { return this.put(key, new Uint8Array(0)); },
    async drop(key) { try { await store.remove(key); } catch {} },
  };
}

// The start of a chat prompt in the ChatML layout LFM2 uses: the system message alone. The server tokenizes a raw
// prompt the same way as a rendered chat, so a later chat with this system message begins with these tokens.
export function systemPrefix(template, system) {
  if (typeof template !== "string" || !template.includes("<|im_start|>") || !template.includes("<|im_end|>")) return null;
  return "<|im_start|>system\n" + system + "<|im_end|>\n";
}

export async function keyOf(parts) {
  const bytes = new TextEncoder().encode(parts.join("\n"));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest.slice(0, 16), b => b.toString(16).padStart(2, "0")).join("");
}
