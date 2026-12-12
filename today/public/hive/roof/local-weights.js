import { sha256 } from "/assets/hive-local/4.0.0/hash.js";
import { model, cacheName, cacheKey } from "./local-model.js";

// Chromium can reject large single Cache entries even with ample quota.
// Keep one 8 MiB buffer and wait for each write before reading further.
const chunkSize = 8 * 1024 * 1024;
const part = offset => cacheKey + "/" + offset;
function verify(hash) {
  const actual = Array.from(hash.digest(), b => b.toString(16).padStart(2, "0")).join("");
  if (actual !== model.sha256) throw Error("integrity");
}

export async function installWeights(progress) {
  const response = await fetch(model.url, {
    credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store",
  });
  const size = response.headers.get("content-length");
  if (response.status !== 200 || !response.body || (size && Number(size) !== model.bytes)) {
    await response.body?.cancel();
    throw Error("download");
  }
  const cache = await caches.open(cacheName);
  const reader = response.body.getReader(), hash = sha256.create(), buffer = new Uint8Array(chunkSize);
  let received = 0, used = 0, last = -1;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (received + value.length > model.bytes) throw Error("integrity");
      hash.update(value);
      for (let start = 0; start < value.length;) {
        const n = Math.min(chunkSize - used, value.length - start);
        buffer.set(value.subarray(start, start + n), used);
        start += n; used += n; received += n;
        if (used === chunkSize || received === model.bytes) {
          await cache.put(part(received - used), new Response(buffer.subarray(0, used)));
          used = 0;
        }
      }
      const percent = Math.floor(100 * received / model.bytes);
      if (percent > last) { last = percent; progress(percent); }
    }
    if (received !== model.bytes) throw Error("integrity");
    verify(hash);
    // Only a complete verified download gets an installation marker.
    await cache.put(cacheKey, new Response(model.sha256));
  } finally { await reader.cancel().catch(() => {}); }
}

export async function readWeights() {
  const cache = await caches.open(cacheName);
  if (!await cache.match(cacheKey)) throw Error("missing");
  const hash = sha256.create(), parts = [];
  for (let offset = 0; offset < model.bytes; offset += chunkSize) {
    const stored = await cache.match(part(offset));
    if (!stored) throw Error("missing");
    const blob = await stored.blob();
    if (blob.size !== Math.min(chunkSize, model.bytes - offset)) throw Error("integrity");
    hash.update(new Uint8Array(await blob.arrayBuffer()));
    parts.push(blob);
  }
  verify(hash);
  return new Blob(parts, { type: "application/octet-stream" });
}
