// Hive Local runs mostly in Safari on an iPhone. Decide how to run the model
// from what this browser actually offers, not from a user agent guess alone:
// Safari has no navigator.deviceMemory or getBattery, and iOS ends a tab that
// uses too much memory without any event the page can observe.

const GUARD = "hive-local-gpu-guard";
const OFF = "hive-local-gpu-off";
// After a crash, stay on the processor for three days before trying again.
const PAUSE = 3 * 24 * 60 * 60 * 1000;

function store(storage) {
  try { return storage ?? globalThis.localStorage ?? null; } catch { return null; }
}
function read(storage, key) {
  try { const value = Number(store(storage)?.getItem(key)); return Number.isFinite(value) && value > 0 ? value : 0; }
  catch { return 0; }
}
function write(storage, key, value) {
  try { value ? store(storage)?.setItem(key, String(value)) : store(storage)?.removeItem(key); } catch {}
}

// iPadOS reports itself as a Mac; a Mac with touch points is an iPad.
export function appleMobile(nav = globalThis.navigator) {
  const agent = String(nav?.userAgent || "");
  return /\b(?:iPhone|iPod|iPad)\b/.test(agent) || (/\bMacintosh\b/.test(agent) && nav?.maxTouchPoints > 1);
}
export function standalone(nav = globalThis.navigator, media = globalThis.matchMedia) {
  try { return nav?.standalone === true || !!media?.("(display-mode: standalone)")?.matches; } catch { return false; }
}

// The crash guard: written just before a GPU load, cleared once the model has
// answered or the page is closed normally (pagehide). iOS ends a tab that runs
// out of memory without pagehide, so a guard that's still there means the last
// GPU attempt took the page down. Loads hold the model's cross-tab lock, so
// another tab can't be part-way through one when this is checked.
export function gpuBlocked(now = Date.now(), storage) {
  const off = read(storage, OFF);
  if (off && now - off < PAUSE) return true;
  if (off) write(storage, OFF, 0);
  if (read(storage, GUARD)) { gpuFailed(now, storage); return true; }
  return false;
}
// For display only: never turns a guard into a pause, since another tab may be
// part-way through a load.
export function gpuPaused(now = Date.now(), storage) {
  const off = read(storage, OFF);
  return !!off && now - off < PAUSE;
}
export function gpuStarting(now = Date.now(), storage) { write(storage, GUARD, now); }
export function gpuSettled(storage) { write(storage, GUARD, 0); }
// A load or answer that failed on the GPU: use the processor for a while.
export function gpuFailed(now = Date.now(), storage) { write(storage, GUARD, 0); write(storage, OFF, now); }
export function gpuReset(storage) { write(storage, GUARD, 0); write(storage, OFF, 0); }

// Ask the GPU itself. A browser can expose navigator.gpu with no usable adapter.
export async function gpuAvailable(nav = globalThis.navigator, timeout = 1500) {
  if (!nav?.gpu?.requestAdapter) return false;
  let timer;
  try {
    const adapter = await Promise.race([nav.gpu.requestAdapter(), new Promise(resolve => { timer = setTimeout(resolve, timeout, null); })]);
    // llama.cpp keeps each weight tensor in a storage buffer. Below 128 MB the
    // larger tensors of the Writing model won't fit, so the CPU is the better path.
    const limit = Number(adapter?.limits?.maxStorageBufferBindingSize) || 0;
    return !!adapter && limit >= 128 * 1024 * 1024;
  } catch { return false; } finally { clearTimeout(timer); }
}

// Whether to offer the GPU for the next model load.
export async function useGpu({ enabled = true, nav = globalThis.navigator, storage, now = Date.now() } = {}) {
  if (!enabled || gpuBlocked(now, storage)) return false;
  return gpuAvailable(nav);
}

// Safari can delete a site's stored files when space runs low. A persisted
// origin keeps them; iOS grants that most readily to a Home Screen web app.
export async function keepFiles(nav = globalThis.navigator) {
  try {
    if (!nav?.storage?.persist) return "unsupported";
    if (await nav.storage.persisted?.()) return "kept";
    return await nav.storage.persist() ? "kept" : "evictable";
  } catch { return "unsupported"; }
}
export async function filesKept(nav = globalThis.navigator) {
  try { return nav?.storage?.persisted ? (await nav.storage.persisted() ? "kept" : "evictable") : "unsupported"; }
  catch { return "unsupported"; }
}

// Plain-language advice for the Downloads screen.
export function storageAdvice(state, nav = globalThis.navigator, media = globalThis.matchMedia) {
  if (state === "kept") return "Safari keeps these files until you remove them.";
  if (appleMobile(nav) && !standalone(nav, media)) {
    const device = /\biPhone\b/.test(String(nav?.userAgent || "")) ? "iPhone" : "iPad";
    return "Safari may remove these files if your " + device + " runs low on space. Add InFlite to your Home Screen to keep them: tap Share, then Add to Home Screen.";
  }
  return "Your browser may remove these files if space runs low. Hive downloads them again when needed.";
}
