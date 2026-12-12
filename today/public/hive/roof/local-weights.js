import { sha256 } from "/assets/hive-local/4.0.0/hash.js";
import { cacheName, cacheKey, chunkSize, part, touch, storedBytes } from "./local-storage.js";

function verify(pack, hash) {
  const actual = Array.from(hash.digest(), b => b.toString(16).padStart(2, "0")).join("");
  if (actual !== pack.sha256) throw Error("integrity");
}

// Re-hash the contiguous prefix on resume. Only persist whole chunks and
// never trust an offset or checksum supplied by the page or download host.
async function prefix(pack, cache, hash, parts) {
  let offset = 0;
  while (offset < pack.bytes) {
    const saved = await cache.match(part(pack, offset));
    if (!saved) break;
    const blob = await saved.blob();
    if (blob.size !== Math.min(chunkSize(pack), pack.bytes - offset)) throw Error("integrity");
    hash.update(new Uint8Array(await blob.arrayBuffer()));
    parts?.push(blob);
    offset += blob.size;
  }
  return offset;
}

// Only the contiguous prefix can be resumed. Release any orphaned tail so
// inaccessible chunks cannot use hundreds of MB with no Remove control.
async function invalidate(pack, cache, offset) {
  await cache.delete(cacheKey(pack));
  if (!offset) { await caches.delete(cacheName(pack)); return; }
  for (let pos = offset; pos < pack.bytes; pos += chunkSize(pack)) await cache.delete(part(pack, pos));
}

export async function installWeights(pack, progress) {
  const cache = await caches.open(cacheName(pack));
  let hash = sha256.create(), received = await prefix(pack, cache, hash);
  if (received < pack.bytes) {
    const response = await fetch(pack.url, {
      credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store",
      headers: received ? { Range: "bytes=" + received + "-" } : {},
    });
    // Some CDNs ignore Range. Replace the prefix, never append a full file.
    if (response.status === 200) { received = 0; hash = sha256.create(); }
    const range = response.headers.get("content-range");
    if (!response.body || (response.status !== 200 && !(received && response.status === 206)) ||
        (range && !range.startsWith("bytes " + received + "-"))) {
      await response.body?.cancel();
      throw Error("download");
    }
    const reader = response.body.getReader(), buffer = new Uint8Array(Math.min(pack.bytes, chunkSize(pack)));
    let used = 0, last = -1;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (received + value.length > pack.bytes) throw Error("integrity");
        hash.update(value);
        for (let start = 0; start < value.length;) {
          const n = Math.min(buffer.length - used, value.length - start);
          buffer.set(value.subarray(start, start + n), used);
          start += n; received += n; used += n;
          if (used === buffer.length || received === pack.bytes) {
            await cache.put(part(pack, received - used), new Response(buffer.subarray(0, used)));
            used = 0;
          }
        }
        const percent = Math.floor(100 * received / pack.bytes);
        if (percent !== last) { last = percent; progress(percent); }
      }
    } finally { await reader.cancel().catch(() => {}); }
  }
  if (received !== pack.bytes) throw Error("download");
  verify(pack, hash);
  // A correct network digest doesn't guarantee that the browser retained
  // earlier chunks. Private browsing can evict them during the same transfer.
  const saved = await storedBytes(pack, cache);
  if (saved !== pack.bytes) {
    await invalidate(pack, cache, saved);
    throw new DOMException("storage", "QuotaExceededError");
  }
  await touch(pack, cache);
}

export async function readWeights(pack) {
  const cache = await caches.open(cacheName(pack));
  if (!await cache.match(cacheKey(pack))) throw Error("missing");
  const hash = sha256.create(), parts = [];
  const saved = await prefix(pack, cache, hash, parts);
  if (saved !== pack.bytes) {
    await invalidate(pack, cache, saved);
    throw Error("missing");
  }
  verify(pack, hash);
  await touch(pack, cache);
  return new Blob(parts, { type: "application/octet-stream" });
}
