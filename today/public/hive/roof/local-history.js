// Hive 9.0: conversations kept on this device. Each one is a single sealed row in IndexedDB, encrypted with AES-GCM
// under the browser's non-extractable device key and bound, through the additional data, to the account and the
// conversation's id: another account's rows can't be listed, opened or swapped in. Only what you typed and what Hive
// answered after review is kept. An answer from an app lookup keeps its question and which app was checked, never the
// app's data, so an old answer can't pass for a current one. Nothing here is sent anywhere.
import { browserKey } from "./local-recovery.js";

const NAME = "ifl:hive:history:v1", STORE = "threads";
export const limits = Object.freeze({ threads: 100, turns: 80, prompt: 4000, answer: 8000, title: 80 });
const encoder = new TextEncoder(), decoder = new TextDecoder();
const STATUSES = new Set(["completed", "partial", "stopped"]);
const APP = /^[a-z]{2,16}$/;
const ID = /^[0-9a-f-]{36}$/;

// The browser's store: one object store keyed by "scope/id", with the scope indexed.
export function indexedStore(api = globalThis.indexedDB) {
  let opened;
  const db = () => opened ||= new Promise((resolve, reject) => {
    if (!api) return reject(Error("storage"));
    const open = api.open(NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: "key" }).createIndex("scope", "scope");
    open.onblocked = open.onerror = () => { opened = null; reject(Error("storage")); };
    open.onsuccess = () => {
      const handle = open.result;
      // (another tab upgrading the database closes ours; the next call opens it again)
      handle.onversionchange = () => { handle.close(); opened = null; };
      resolve(handle);
    };
  });
  const run = (mode, work) => db().then(handle => new Promise((resolve, reject) => {
    const tx = handle.transaction(STORE, mode), store = tx.objectStore(STORE);
    let result;
    const request = work(store);
    if (request) request.onsuccess = () => { result = request.result; };
    tx.oncomplete = () => resolve(result);
    tx.onabort = tx.onerror = () => reject(tx.error || Error("storage"));
  }));
  return {
    all: scope => run("readonly", store => store.index("scope").getAll(scope)),
    get: key => run("readonly", store => store.get(key)),
    put: row => run("readwrite", store => store.put(row)),
    remove: key => run("readwrite", store => store.delete(key)),
  };
}

const clip = (text, max) => typeof text === "string" ? text.trim().slice(0, max) : "";
// A turn worth keeping: a question and either a reviewed answer or the app it checked.
export function keptTurn(turn) {
  const prompt = clip(turn?.prompt, limits.prompt), app = typeof turn?.app === "string" && APP.test(turn.app) ? turn.app : "";
  const answer = app ? "" : clip(turn?.answer, limits.answer);
  const status = STATUSES.has(turn?.status) ? turn.status : "completed";
  const at = Number.isFinite(turn?.at) ? Math.round(turn.at) : Date.now();
  if (!prompt || (!answer && !app)) return null;
  return app ? { prompt, app, status, at } : { prompt, answer, status, at };
}
export function titleFor(turns) {
  const first = turns.find(t => t.prompt)?.prompt.replace(/\s+/g, " ") || "Conversation";
  return first.length > 48 ? first.slice(0, 47).replace(/\s+\S*$/, "") + "…" : first;
}

export function localHistory(owner, current = () => true, { keyFor = browserKey, store = indexedStore() } = {}) {
  let scoped;
  const scope = () => scoped ||= (async () => {
    if (typeof owner !== "string" || !owner) throw Error("session");
    const digest = await crypto.subtle.digest("SHA-256", encoder.encode("hive-history:" + owner));
    return btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/[+/=]/g, c => ({ "+": "-", "/": "_", "=": "" })[c]);
  })();
  const check = () => { if (!current()) throw Error("session"); };
  const settings = (where, id, iv) => ({ name: "AES-GCM", iv, additionalData: encoder.encode(NAME + "/" + where + "/" + id) });
  async function seal(where, thread) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = await crypto.subtle.encrypt(settings(where, thread.id, iv), await keyFor(), encoder.encode(JSON.stringify(thread)));
    const bytes = new Uint8Array(12 + cipher.byteLength);
    bytes.set(iv); bytes.set(new Uint8Array(cipher), 12);
    return bytes;
  }
  async function open(where, row) {
    if (row?.scope !== where || !ID.test(row.id) || !(row.sealed instanceof Uint8Array) || row.sealed.length < 29) return null;
    try {
      const plain = await crypto.subtle.decrypt(settings(where, row.id, row.sealed.subarray(0, 12)), await keyFor(), row.sealed.subarray(12));
      const thread = JSON.parse(decoder.decode(plain));
      if (thread?.v !== 1 || thread.id !== row.id || !Array.isArray(thread.turns)) return null;
      const turns = thread.turns.map(keptTurn).filter(Boolean);
      if (!turns.length) return null;
      return { id: thread.id, title: clip(thread.title, limits.title) || titleFor(turns), created: thread.created, updated: thread.updated, turns };
    } catch { return null; }
  }
  // (newest first; a row this browser can't open, from a reset key or another build, is left out)
  async function list() {
    const where = await scope(); check();
    const rows = await store.all(where); check();
    const threads = (await Promise.all(rows.map(row => open(where, row)))).filter(Boolean);
    check();
    return threads.sort((a, b) => b.updated - a.updated)
      .map(({ id, title, updated, turns }) => ({ id, title, updated, count: turns.length }));
  }
  async function get(id) {
    if (!ID.test(id)) return null;
    const where = await scope(); check();
    const thread = await open(where, await store.get(where + "/" + id));
    check();
    return thread;
  }
  // Keep the newest turns and conversations within the limits; the oldest go first.
  async function save({ id, title, created, turns }) {
    if (!ID.test(id)) throw Error("invalid");
    const kept = (Array.isArray(turns) ? turns : []).map(keptTurn).filter(Boolean).slice(-limits.turns);
    if (!kept.length) return null;
    const where = await scope(); check();
    // (strictly after every saved conversation, so newest-first and oldest-out never tie)
    const before = await store.all(where); check();
    const now = Math.max(Date.now(), ...before.map(row => Number(row.updated) + 1 || 0));
    const thread = { v: 1, id, title: clip(title, limits.title) || titleFor(kept), created: Number.isFinite(created) ? created : now, updated: now, turns: kept };
    const sealed = await seal(where, thread); check();
    await store.put({ key: where + "/" + id, scope: where, id, updated: now, sealed });
    const rows = await store.all(where);
    if (rows.length > limits.threads) {
      for (const old of rows.sort((a, b) => b.updated - a.updated).slice(limits.threads)) await store.remove(old.key);
    }
    return { id, title: thread.title, updated: now, count: kept.length };
  }
  // Hive 10.1: a conversation from another of your devices, kept with its own times (sync, roof/local-sync.js).
  async function put({ id, title, created, updated, turns }) {
    if (!ID.test(id)) throw Error("invalid");
    const kept = (Array.isArray(turns) ? turns : []).map(keptTurn).filter(Boolean).slice(-limits.turns);
    if (!kept.length) return null;
    const where = await scope(); check();
    const at = Number.isFinite(updated) ? Math.round(updated) : Date.now();
    const thread = { v: 1, id, title: clip(title, limits.title) || titleFor(kept), created: Number.isFinite(created) ? created : at, updated: at, turns: kept };
    const sealed = await seal(where, thread); check();
    await store.put({ key: where + "/" + id, scope: where, id, updated: at, sealed });
    const rows = await store.all(where);
    if (rows.length > limits.threads) {
      for (const old of rows.sort((a, b) => b.updated - a.updated).slice(limits.threads)) await store.remove(old.key);
    }
    return { id, title: thread.title, updated: at, count: kept.length };
  }
  async function remove(id) {
    if (!ID.test(id)) return;
    const where = await scope(); check();
    await store.remove(where + "/" + id);
  }
  async function clear() {
    const where = await scope(); check();
    for (const row of await store.all(where)) await store.remove(row.key);
  }
  // Markdown, as History's export for saved conversations.
  function exported(thread) {
    const lines = ["# " + thread.title, ""];
    for (const turn of thread.turns) {
      lines.push("**You:** " + turn.prompt, "");
      lines.push("**Hive:** " + (turn.app ? "Checked " + turn.app[0].toUpperCase() + turn.app.slice(1) + " on this device." : turn.answer) +
        (turn.status === "stopped" ? " (stopped early)" : turn.status === "partial" ? " (partial)" : ""), "");
    }
    return lines.join("\n");
  }
  return { list, get, save, put, remove, clear, exported };
}
