// Each capability has its own storage. Keep the original Hive writing
// cache so an existing installation does not download the same model twice.
import { model, usesWasm, isWriting, isVision, tiers, fullSize } from "./local-model.js";
import { keepFiles, chooseTier, crashesOf, measuredSpeed, tierOrder } from "./local-device.js";
export const cacheName = pack => "inflite-hive-weights" + (pack === model ? "" : "-" + pack.id);
export const cacheKey = pack => "/hive/local/model-" + pack.sha256;
export const chunkSize = pack => pack.bytes > 100000000 ? 8 * 1024 * 1024 : 2 * 1024 * 1024;
export const part = (pack, offset) => cacheKey(pack) + "/" + offset;
// Hive 9.3: a pack with a projector (Photos) is removed, checked and counted with it.
export const removed = async pack => { const gone = await caches.delete(cacheName(pack)); if (pack.projector) await caches.delete(cacheName(pack.projector)); return gone; };
const entryOf = pack => caches.match(cacheKey(pack), { cacheName: cacheName(pack) });
export const entry = async pack => { const own = await entryOf(pack); return own && (!pack.projector || await entryOf(pack.projector)) ? own : undefined; };
export const stale = state => !!state.used && Date.now() - state.used > 30 * 86400000;

// Every Writing size shares one lock (Standard's original one): only one Writing model loads at a time, and the
// GPU and crash guards are checked under it.
// Photos takes the same lock: it and a Writing model never load together.
export function exclusive(pack, action) {
  return navigator.locks.request(isWriting(pack) || isVision(pack) ? cacheName(model) : cacheName(pack), { ifAvailable: true }, lock => {
    if (!lock) throw Error("busy");
    return action();
  });
}
export async function touch(pack, cache) {
  await cache.put(cacheKey(pack), new Response(pack.sha256, { headers: { "X-Last-Used": String(Date.now()) } }));
}
export async function stateOf(pack) {
  if (!pack.projector) return stateOfOne(pack);
  const [own, part] = await Promise.all([stateOfOne(pack), stateOfOne(pack.projector)]);
  return { ready: own.ready && part.ready, bytes: own.bytes + part.bytes, used: own.used };
}
async function stateOfOne(pack) {
  const saved = await entryOf(pack);
  if (saved) return { ready: true, bytes: pack.bytes, used: Number(saved.headers.get("X-Last-Used")) };
  if (!await caches.has(cacheName(pack))) return { ready: false, bytes: 0 };
  return { ready:false, bytes:await storedBytes(pack, await caches.open(cacheName(pack))) };
}
export async function storedBytes(pack, cache) {
  const parts = new Set((await cache.keys()).map(key => new URL(key.url).pathname));
  let bytes = 0;
  while (bytes < pack.bytes && parts.has(part(pack, bytes))) bytes += Math.min(chunkSize(pack), pack.bytes - bytes);
  return bytes;
}

// One pending operation at a time. A cancelled worker cannot write into
// another sheet or return a result for text edited after cancellation.
// Engine notices: "partial" carries unchecked text as it's written, "backend"
// says the GPU failed to load and the processor took over. Both keep the
// exchange alive; any other unexpected message ends it.
export function exchange(worker, message, expected, abort, progress, notice) {
  return new Promise((resolve, reject) => {
    let timer;
    const finish = (error, response) => {
      clearTimeout(timer);
      abort.removeEventListener("abort", cancel);
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      if (error) reject(error); else resolve(response);
    };
    const cancel = () => finish(Error("cancelled"));
    const restart = () => {
      clearTimeout(timer);
      timer = setTimeout(() => finish(Error("timeout")), 120000);
    };
    if (abort.aborted) return cancel();
    abort.addEventListener("abort", cancel, { once: true });
    worker.onerror = worker.onmessageerror = () => finish(Error(progress ? "download" : "engine"));
    worker.onmessage = ({ data }) => {
      if (data?.type === "progress" && progress) {
        restart();
        progress(data.percent);
      } else if (data?.type === "partial" || data?.type === "backend") {
        restart();
        try { notice?.(data); } catch {}
      } else if (data?.type === expected) finish(null, data);
      else finish(Error(data?.code || "engine"));
    };
    restart();
    try { worker.postMessage(message); } catch (error) { finish(error); }
  });
}

export async function install(pack, abort, progress) {
  const state = await stateOf(pack);
  if (state.ready) return;
  const storage = await navigator.storage?.estimate?.().catch(() => null);
  const left = fullSize(pack) - state.bytes;
  if (storage?.quota && storage.quota - storage.usage < left + (usesWasm(pack) ? 20000000 : 100000)) throw Error("storage");
  abort.throwIfAborted();
  // Ask the browser to keep the files before writing hundreds of megabytes.
  // Safari may still evict them unless InFlite is on the Home Screen.
  await keepFiles();
  abort.throwIfAborted();
  // The projector first (the smaller file), then the model; progress covers both by size.
  const total = fullSize(pack);
  let done = 0;
  for (const file of pack.projector ? [pack.projector, pack] : [pack]) {
    if (await entryOf(file)) { done += file.bytes; continue; }
    const downloader = new Worker("/hive/local/download.js", { type: "module" });
    try {
      await exchange(downloader, file.id, "installed", abort, progress && (percent => progress(Math.floor((done + file.bytes * percent / 100) * 100 / total))));
      // Observe the marker from the page before terminating the download worker.
      if (!await entryOf(file)) throw Error("download");
    } finally { downloader.terminate(); }
    done += file.bytes;
  }
}

// Public display preferences only. Keep place lists and location access
// separate from the units used to format a reply.
export function weatherUnits() {
  try {
    const value = JSON.parse(localStorage.getItem("wx:settings"));
    return {
      temp: value?.temp === "f" ? "f" : "c",
      wind: ["kmh", "ms", "kn"].includes(value?.wind) ? value.wind : "mph",
    };
  } catch { return {}; }
}

export const settingsKey = "inflite-hive-local-preferences";
export const tierChoices = Object.freeze(["auto", ...tierOrder]);
export function preferences() {
  // (history: keep conversations on this device, encrypted; Hive 9.0. tier: which Writing model; Hive 9.1.
  // index: the personal index, roof/local-index.js; Hive 9.5)
  const prefs = { enabled:true, background:false, automatic:true, lookups:true, cleanup:false, gpu:true, history:true, index:true, tier:"auto" };
  try {
    const saved = JSON.parse(localStorage.getItem(settingsKey));
    for (const key of Object.keys(prefs)) {
      if (typeof prefs[key] === "boolean" && typeof saved?.[key] === "boolean") prefs[key] = saved[key];
      if (key === "tier" && tierChoices.includes(saved?.tier)) prefs.tier = saved.tier;
    }
  } catch {}
  return prefs;
}

// Hive 9.1: the Writing model this device should use. gpu: true or false once known, null before (then Plus,
// which needs the graphics processor, still counts). Crashes are read without settling a guard (see crashesOf).
const crashTiers = counts => Object.fromEntries(Object.values(tiers).map(pack => [pack.tier, counts[pack.tier] || 0]));
export function wantedWriting(gpu = null, prefs = preferences()) {
  const usable = Object.values(tiers).filter(pack => !pack.gpuOnly || (gpu !== false && prefs.gpu)).map(pack => pack.tier);
  return chooseTier({ preference:prefs.tier, available:usable, crashes:crashTiers(crashesOf(Date.now(), undefined, false)),
    gpuSpeed:measuredSpeed("standard", "gpu"), gpu:gpu !== false && prefs.gpu && !!globalThis.navigator?.gpu });
}
// The installed model to run: the wanted size, else the nearest smaller one, else a larger one that can run here.
export async function writingPack(gpu = null) {
  const choice = wantedWriting(gpu), wanted = choice.tier || "standard";
  const at = tierOrder.indexOf(wanted);
  const order = [wanted, ...tierOrder.slice(0, at).reverse(), ...tierOrder.slice(at + 1)];
  for (const tier of order) {
    const pack = tiers[tier];
    if (pack.gpuOnly && (gpu === false || !preferences().gpu)) continue;
    if (await entry(pack)) return { ...choice, pack, wanted:tiers[wanted], fallback:tier !== wanted };
  }
  return { ...choice, pack:null, wanted:tiers[wanted], fallback:false };
}
export async function anyWriting() {
  for (const pack of Object.values(tiers)) if (await entry(pack)) return true;
  return false;
}
export function savePreferences(prefs) {
  localStorage.setItem(settingsKey, JSON.stringify(prefs));
  window.dispatchEvent(new Event("hive-local-settings"));
}

// Only public writing weights are transferred. The shell owns this worker,
// independently of the current app, the editor and its private input.
let scope;
export let writingStatus = { phase:"idle" };
function publish(phase, percent = 0) {
  writingStatus = { phase, percent, pack:tiers[wantedWriting().tier] || model };
  if (phase === "ready") window.dispatchEvent(new Event("hive-local-catalog"));
  window.dispatchEvent(new Event("hive-local-progress"));
}

export function watchWriting(signal) {
  if (!signal || signal.aborted || scope && !scope.aborted) return;
  scope = signal;
  let task, retry, attempts = 0, again = false, away = false;
  let revoked = false;
  const wanted = () => {
    const prefs = preferences();
    return !revoked && !signal.aborted && prefs.enabled && prefs.background;
  };
  function pause() {
    clearTimeout(retry);
    again = false;
    task?.abort();
    if (scope === signal) publish(wanted() ? "paused" : "idle");
  }
  async function check() {
    if (!wanted() || away || navigator.onLine === false) return pause();
    if (task) { again = task.signal.aborted; return; }
    if (!window.isSecureContext || !window.caches || !window.Worker || !navigator.locks || !window.WebAssembly) {
      publish("unsupported"); return;
    }
    clearTimeout(retry);
    const controller = task = new AbortController();
    const abort = controller.signal;
    // Hive 9.1: the size this device should use (Standard unless chosen otherwise or stepped down).
    const pack = tiers[wantedWriting().tier] || model;
    try {
      if (await entry(pack)) {
        if (!abort.aborted) publish("ready", 100);
        return;
      }
      abort.throwIfAborted();
      await exclusive(pack, async () => {
        abort.throwIfAborted();
        if (!wanted()) return;
        publish("downloading");
        try {
          await install(pack, abort, value => publish("downloading", value));
        } catch (error) {
          if (error.message === "integrity") await removed(pack);
          throw error;
        }
      });
      if (!abort.aborted && wanted()) { attempts = 0; publish("ready", 100); }
    } catch (error) {
      if (abort.aborted || !wanted()) return;
      const busy = error.message === "busy";
      publish(busy ? "busy" : error.message === "storage" ? "storage" : "paused");
      if (busy || (["download","timeout"].includes(error.message) && ++attempts <= 2)) {
        retry = setTimeout(check, busy ? 12000 : attempts * 15000);
      }
    } finally {
      task = null;
      if (again) { again = false; void check(); }
    }
  }
  const listen = (type, handler) => window.addEventListener(type, handler, { signal });
  signal.addEventListener("abort", pause, { once:true });
  listen("pagehide", () => { away = true; pause(); });
  listen("pageshow", () => { away = false; void check(); });
  listen("hive-local-revoked", () => { revoked = true; pause(); });
  listen("hive-local-authorised", () => { if (revoked) { revoked = false; void check(); } });
  listen("offline", pause);
  listen("online", () => { attempts = 0; void check(); });
  listen("hive-local-settings", check);
  listen("storage", event => { if (!event.key || event.key === settingsKey) void check(); });
  void check();
}
