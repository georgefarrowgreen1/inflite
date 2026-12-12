// Each capability has its own storage. Keep the original Hive Local writing
// cache so an existing installation does not download the same model twice.
import { model } from "./local-model.js";
export const cacheName = pack => "inflite-hive-weights" + (pack === model ? "" : "-" + pack.id);
export const cacheKey = pack => "/hive/local/model-" + pack.sha256;
export const chunkSize = pack => pack.bytes > 100000000 ? 8 * 1024 * 1024 : 2 * 1024 * 1024;
export const part = (pack, offset) => cacheKey(pack) + "/" + offset;
export const removed = pack => caches.delete(cacheName(pack));
export const entry = pack => caches.match(cacheKey(pack), { cacheName: cacheName(pack) });
export const stale = state => !!state.used && Date.now() - state.used > 30 * 86400000;

export function exclusive(pack, action) {
  return navigator.locks.request(cacheName(pack), { ifAvailable: true }, lock => {
    if (!lock) throw Error("busy");
    return action();
  });
}
export async function touch(pack, cache) {
  await cache.put(cacheKey(pack), new Response(pack.sha256, { headers: { "X-Last-Used": String(Date.now()) } }));
}
export async function stateOf(pack) {
  const saved = await entry(pack);
  if (saved) return { ready: true, bytes: pack.bytes, used: Number(saved.headers.get("X-Last-Used")) };
  if (!await caches.has(cacheName(pack))) return { ready: false, bytes: 0 };
  const cache = await caches.open(cacheName(pack));
  const parts = new Set((await cache.keys()).map(key => new URL(key.url).pathname));
  let bytes = 0;
  while (bytes < pack.bytes && parts.has(part(pack, bytes))) bytes += Math.min(chunkSize(pack), pack.bytes - bytes);
  return { ready: false, bytes };
}
