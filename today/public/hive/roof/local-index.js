// Hive 9.5: your personal index. Notes, People and Calendar records and your Hive History, each read for its meaning
// by Search & highlights (MiniLM, on this device) and kept here, so Hive and Search can find things by what they're
// about, not only by their words. It's built a slice at a time while Hive is open, saved after each slice, and picks
// up where it stopped after iOS ends the page. Each item is one sealed row in IndexedDB, encrypted with AES-GCM
// under the browser's non-extractable device key and bound to the account and the item: another account can't list,
// open or swap one in. Only a short line of each record is read (its title and the start of its text), and only that
// line, its title and where it came from are kept, with its meaning as 384 numbers. Nothing here is sent anywhere.
import { browserKey } from "./local-recovery.js";

const NAME = "ifl:hive:index:v1", STORE = "items";
export const sources = Object.freeze(["notes", "people", "calendar", "history"]);
export const indexLimits = Object.freeze({ items: 1500, line: 190, title: 100, batch: 6, slice: 24, page: 100, stale: 7200000, dims: 384, floor: 0.36, spread: 0.15 });
const encoder = new TextEncoder(), decoder = new TextDecoder();
const RECORD = /^[a-f0-9]{32}$/, THREAD = /^[0-9a-f-]{36}$/;

export function indexStore(api = globalThis.indexedDB) {
  let opened;
  const db = () => opened ||= new Promise((resolve, reject) => {
    if (!api) return reject(Error("storage"));
    const open = api.open(NAME, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: "key" }).createIndex("scope", "scope");
    open.onblocked = open.onerror = () => { opened = null; reject(Error("storage")); };
    open.onsuccess = () => {
      const handle = open.result;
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
    put: rows => run("readwrite", store => { for (const row of rows) store.put(row); }),
    remove: keys => run("readwrite", store => { for (const key of keys) store.delete(key); }),
  };
}

const clean = (text, max) => typeof text === "string" ? text.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
// The one line a record is read as: its title, then the start of what it says.
export function lineOf(item) {
  const title = clean(item.title, indexLimits.title), rest = clean(item.text, indexLimits.line);
  return clean(!title ? rest : !rest ? title : rest.startsWith(title) ? rest : title + " · " + rest, indexLimits.line);
}
// Where a record opens in its app. (A conversation in History has no address: Hive opens it, see the open-local intent.)
export function hrefOf(item) {
  return ["notes", "people", "calendar"].includes(item.app) && RECORD.test(item.ref) ? "/" + item.app + "/#item=" + item.ref : null;
}
// A valid item from a source's record, or null.
export function itemOf(app, record) {
  if (!sources.includes(app) || !record || typeof record !== "object") return null;
  const ref = String(record.id ?? "");
  if (!(app === "history" ? THREAD : RECORD).test(ref) || record.deleted) return null;
  const item = { app, ref, title: clean(record.title, indexLimits.title) || "Untitled", text: record.text, at: Number.isFinite(record.at) ? record.at : null,
    version: record.version == null ? "" : String(record.version).slice(0, 64) };
  const line = lineOf(item);
  return line.length >= 3 ? { app, ref, title: item.title, line, at: item.at, version: item.version } : null;
}

// (each number of a meaning, a unit vector, kept in one byte)
export function quantize(vector) {
  if (!Array.isArray(vector) && !ArrayBuffer.isView(vector)) throw Error("invalid");
  if (vector.length !== indexLimits.dims || ![...vector].every(Number.isFinite)) throw Error("invalid");
  let norm = 0;
  for (const v of vector) norm += v * v;
  norm = Math.sqrt(norm) || 1;
  return Int8Array.from(vector, v => Math.max(-127, Math.min(127, Math.round(v / norm * 127))));
}
export function similarity(a, b) {
  let dot = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; }
  return x && y ? dot / Math.sqrt(x * y) : 0;
}

// What a source gives the index for one of its records: { id, title, text, at, version }, and nothing else.
const day = ms => new Date(ms).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
export function recordOf(app, row) {
  if (!row || typeof row !== "object" || row.deleted || row.formDraft || !RECORD.test(String(row.id))) return null;
  const at = Number.isFinite(row.updatedAt) ? row.updatedAt : null, base = { id: row.id, title: row.title, version: row.version ?? "", at };
  if (app === "notes") {
    const list = Array.isArray(row.checklist) ? row.checklist.map(c => c?.text).filter(t => typeof t === "string") : [];
    return { ...base, text: typeof row.text === "string" && row.text.trim() ? row.text.slice(0, 600) : list.join(", ").slice(0, 600) };
  }
  if (app === "people")
    return { ...base, text: [row.organisation, row.details].filter(t => typeof t === "string" && t.trim()).join(" · ").slice(0, 600) };
  if (app === "calendar") {
    const start = Number.isFinite(row.start) ? row.start : null;
    return { ...base, at: start ?? at, text: [start != null && day(start), typeof row.description === "string" && row.description].filter(Boolean).join(" · ").slice(0, 600) };
  }
  return null;
}
// A conversation in History, read as its title and its first questions.
export function threadOf(thread) {
  if (!thread || !THREAD.test(String(thread.id)) || !Array.isArray(thread.turns)) return null;
  const text = thread.turns.map(t => t?.prompt).filter(t => typeof t === "string").join(" · ").slice(0, 600);
  return { id: thread.id, title: thread.title, text, at: Number.isFinite(thread.updated) ? thread.updated : null, version: String(thread.updated ?? "") };
}
// The line a search is read as (null: too short or too long to mean anything).
export function queryLine(text) {
  const line = clean(text, indexLimits.line + 1);
  return line.length >= 3 && line.length <= indexLimits.line && /\p{L}/u.test(line) ? line : null;
}
// One search of the index for what text means: the embedder's meaning for it, then the closest items.
export async function findInIndex(index, embedder, text, { apps = sources, limit = 5, floor, signal } = {}) {
  const line = queryLine(text);
  if (!line || !apps.length) return [];
  const [vector] = await embedder.vectors([line], signal);
  signal?.throwIfAborted();
  return index.search(vector, { limit, apps, ...(floor != null && { floor }) });
}

export function personalIndex(owner, current = () => true, { keyFor = browserKey, store = indexStore() } = {}) {
  let scoped;
  const scope = () => scoped ||= (async () => {
    if (typeof owner !== "string" || !owner) throw Error("session");
    const digest = await crypto.subtle.digest("SHA-256", encoder.encode("hive-index:" + owner));
    return btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/[+/=]/g, c => ({ "+": "-", "/": "_", "=": "" })[c]);
  })();
  const check = () => { if (!current()) throw Error("session"); };
  const settings = (where, id, iv) => ({ name: "AES-GCM", iv, additionalData: encoder.encode(NAME + "/" + where + "/" + id) });
  async function seal(where, id, value) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = await crypto.subtle.encrypt(settings(where, id, iv), await keyFor(), encoder.encode(JSON.stringify(value)));
    const bytes = new Uint8Array(12 + cipher.byteLength);
    bytes.set(iv); bytes.set(new Uint8Array(cipher), 12);
    return { key: where + "/" + id, scope: where, id, sealed: bytes };
  }
  async function open(where, row) {
    if (row?.scope !== where || typeof row.id !== "string" || !(row.sealed instanceof Uint8Array) || row.sealed.length < 29) return null;
    try {
      const plain = await crypto.subtle.decrypt(settings(where, row.id, row.sealed.subarray(0, 12)), await keyFor(), row.sealed.subarray(12));
      const value = JSON.parse(decoder.decode(plain));
      return value?.v === 1 && value.id === row.id ? value : null;
    } catch { return null; }
  }
  // Everything this browser can open for the account: the items and the build's progress (meta).
  async function read() {
    const where = await scope(); check();
    const rows = await store.all(where); check();
    const values = (await Promise.all(rows.map(row => open(where, row)))).filter(Boolean);
    check();
    const meta = values.find(v => v.id === "meta") || { v: 1, id: "meta", cursors: {}, done: {}, seen: {}, built: 0 };
    const items = values.filter(v => v.id !== "meta" && v.vec?.length === indexLimits.dims)
      .map(v => ({ ...v, vec: Int8Array.from(v.vec) }));
    return { where, meta, items };
  }
  async function write(where, values, removed = []) {
    const rows = await Promise.all(values.map(v => seal(where, v.id, { ...v, v: 1, ...(v.vec ? { vec: [...v.vec] } : {}) })));
    check();
    if (rows.length) await store.put(rows);
    if (removed.length) await store.remove(removed.map(id => where + "/" + id));
  }
  return {
    read,
    async status() {
      const { meta, items } = await read();
      const counts = Object.fromEntries(sources.map(app => [app, items.filter(i => i.app === app).length]));
      return { count: items.length, counts, built: meta.built || 0, complete: sources.every(app => meta.done?.[app]) };
    },
    // One slice of the build. read(app, cursor) → { records, cursor } (cursor null: that source is read to its end);
    // embed(lines) → one meaning for each line. Unchanged records aren't read again; records gone from their app are
    // dropped once its source has been read to the end.
    async slice({ readSource, embed, signal, now = Date.now() }) {
      const state = await read();
      const { where, meta } = state;
      if (meta.built && now - meta.built > indexLimits.stale && sources.every(app => meta.done?.[app])) {
        meta.cursors = {}; meta.done = {}; meta.seen = {};
      }
      const app = sources.find(a => !meta.done?.[a]);
      if (!app) return { done: true, count: state.items.length };
      const known = new Map(state.items.map(i => [i.id, i]));
      const page = await readSource(app, meta.cursors?.[app] || null, signal);
      signal?.throwIfAborted(); check();
      // (a source reads indexLimits.slice records a page; more than a page's worth is a broken source)
      if (Array.isArray(page?.records) && page.records.length > indexLimits.page) throw Error("invalid");
      const records = (Array.isArray(page?.records) ? page.records : []).map(r => itemOf(app, r)).filter(Boolean);
      meta.seen ||= {};
      const seen = new Set(meta.seen[app] || []);
      const fresh = [];
      for (const item of records) {
        const id = app + ":" + item.ref;
        seen.add(id);
        const before = known.get(id);
        if (!before || before.version !== item.version || before.line !== item.line) fresh.push({ ...item, id });
      }
      for (let i = 0; i < fresh.length; i += indexLimits.batch) {
        const batch = fresh.slice(i, i + indexLimits.batch);
        const vectors = await embed(batch.map(item => item.line), signal);
        signal?.throwIfAborted(); check();
        if (!Array.isArray(vectors) || vectors.length !== batch.length) throw Error("invalid");
        batch.forEach((item, n) => { item.vec = quantize(vectors[n]); });
      }
      let removed = [];
      meta.cursors = { ...meta.cursors, [app]: page?.cursor || null };
      meta.seen[app] = [...seen];
      if (!page?.cursor) {
        meta.done = { ...meta.done, [app]: true };
        removed = state.items.filter(i => i.app === app && !seen.has(i.id)).map(i => i.id);
        if (sources.every(a => meta.done[a])) { meta.built = now; meta.seen = {}; }
      }
      // (the oldest go first past the limit)
      const total = state.items.length - removed.length + fresh.filter(i => !known.has(i.id)).length;
      if (total > indexLimits.items) {
        const keep = new Set(fresh.map(i => i.id));
        const extra = state.items.filter(i => !keep.has(i.id) && !removed.includes(i.id)).sort((a, b) => (a.at || 0) - (b.at || 0)).slice(0, total - indexLimits.items);
        removed = [...removed, ...extra.map(i => i.id)];
      }
      await write(where, [...fresh, meta], removed);
      return { done: false, app, read: records.length, added: fresh.length, removed: removed.length };
    },
    // The closest items to a meaning, best first: above a floor, and near the best. Measured on Search & highlights
    // (tools/hive-engine-probe.mjs meaning … index): related questions score 0.37–0.68 against the line they're about,
    // unrelated ones at most 0.34, and the next-best line is usually more than 0.15 behind the right one.
    async search(vector, { limit = 5, floor = indexLimits.floor, spread = indexLimits.spread, apps = sources } = {}) {
      const target = quantize(vector);
      const { items } = await read();
      const ranked = items.filter(i => apps.includes(i.app)).map(i => ({ ...i, score: similarity(target, i.vec) }))
        .filter(i => i.score >= floor).sort((a, b) => b.score - a.score);
      return ranked.filter(i => i.score >= ranked[0].score - spread).slice(0, limit)
        .map(({ vec, ...i }) => ({ ...i, href: hrefOf(i) }));
    },
    async clear() {
      const where = await scope(); check();
      const rows = await store.all(where);
      if (rows.length) await store.remove(rows.map(r => r.key));
    },
  };
}
