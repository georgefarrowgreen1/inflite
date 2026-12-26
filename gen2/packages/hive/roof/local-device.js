// Hive runs mostly in Safari on an iPhone. Decide how to run the model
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

// Hive 9.1: what this device has shown it can do. Speeds come from real answers (tokens a second, from the engine's
// own timings), kept per model and processor; crashes are loads or first answers that took the page down. Both stay
// in this browser and hold no text.
const SPEED = "hive-local-speed";
const LOAD = "hive-local-load-guard";
const CRASHES = "hive-local-crashes";
const DAY = 24 * 60 * 60 * 1000;
export const crashWindow = 14 * DAY;
function readJson(storage, key, fallback) {
  try { const value = JSON.parse(store(storage)?.getItem(key) || "null"); return value ?? fallback; } catch { return fallback; }
}
function writeJson(storage, key, value) {
  try { value == null ? store(storage)?.removeItem(key) : store(storage)?.setItem(key, JSON.stringify(value)); } catch {}
}

// Keep the last eight answers of at least 24 tokens for each model and processor, for 30 days.
export function recordSpeed(pack, backend, pace, now = Date.now(), storage) {
  if (!pack || !["gpu","cpu"].includes(backend) || !(pace?.tokens >= 24) || !(pace.rate > 0) || pace.rate > 1000) return;
  const all = readJson(storage, SPEED, {}), key = pack + ":" + backend;
  const kept = (Array.isArray(all[key]) ? all[key] : []).filter(([at, rate]) => now - at < 30 * DAY && rate > 0);
  kept.push([now, Math.round(pace.rate * 10) / 10]);
  all[key] = kept.slice(-8);
  writeJson(storage, SPEED, all);
}
// The median of the kept speeds, or 0 before three answers.
export function measuredSpeed(pack, backend, now = Date.now(), storage) {
  const rates = (readJson(storage, SPEED, {})[pack + ":" + backend] || [])
    .filter(([at, rate]) => now - at < 30 * DAY && rate > 0).map(([, rate]) => rate).sort((a, b) => a - b);
  if (rates.length < 3) return 0;
  const mid = rates.length >> 1;
  return rates.length % 2 ? rates[mid] : (rates[mid - 1] + rates[mid]) / 2;
}
// Words a second, for people: about three words for every four tokens.
export const wordsPerSecond = rate => Math.max(1, Math.round(rate * 0.75));

// The load guard works like the GPU guard, for every Writing load on either processor: written before the load,
// cleared once the first answer is back or the page is hidden or closed normally.
export function loadStarting(pack, now = Date.now(), storage) { writeJson(storage, LOAD, { pack, at: now }); }
export function loadSettled(storage) { writeJson(storage, LOAD, null); }
// Call under the model's cross-tab lock, as for gpuBlocked: a guard that's still there is a crash. With settle false
// (for display, outside the lock) a guard is left alone, since another tab may be part-way through a load.
export function crashesOf(now = Date.now(), storage, settle = true) {
  let log = readJson(storage, CRASHES, []);
  log = Array.isArray(log) ? log.filter(x => typeof x?.pack === "string" && now - x.at < crashWindow) : [];
  const guard = readJson(storage, LOAD, null);
  if (settle && guard && typeof guard.pack === "string") {
    log.push({ pack: guard.pack, at: Number(guard.at) || now });
    writeJson(storage, LOAD, null);
  }
  if (settle) writeJson(storage, CRASHES, log.length ? log.slice(-20) : null);
  const counts = {};
  for (const { pack } of log) counts[pack] = (counts[pack] || 0) + 1;
  return counts;
}
export function clearCrashes(storage) { writeJson(storage, CRASHES, null); writeJson(storage, LOAD, null); }

// Hive 9.1: which Writing model to use. Tiers run smallest to largest; only pinned ones are available.
//   - A tier chosen in Settings is used unless it took the page down twice in 14 days; then the next smaller one.
//   - Automatic uses Standard, and steps down the same way.
//   - Plus is never chosen automatically (it's a 1 GB download). It's offered when the graphics processor has
//     measured at least plusSpeed tokens a second on Standard and nothing has crashed in 14 days.
export const tierOrder = Object.freeze(["compact", "standard", "plus"]);
export const plusSpeed = 18;
export function chooseTier({ preference = "auto", available = ["standard"], crashes = {}, gpuSpeed = 0, gpu = false } = {}) {
  const usable = tierOrder.filter(t => available.includes(t));
  if (!usable.length) return { tier: null, steppedDown: false, offerPlus: false };
  let wanted = preference !== "auto" && usable.includes(preference) ? preference : usable.includes("standard") ? "standard" : usable[0];
  let steppedDown = false;
  while ((crashes[wanted] || 0) >= 2) {
    const smaller = usable[usable.indexOf(wanted) - 1];
    if (!smaller) break;
    wanted = smaller; steppedDown = true;
  }
  const quiet = !Object.values(crashes).some(n => n > 0);
  const offerPlus = usable.includes("plus") && wanted !== "plus" && gpu && gpuSpeed >= plusSpeed && quiet;
  return { tier: wanted, steppedDown, offerPlus };
}
