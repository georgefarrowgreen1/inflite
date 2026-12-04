// Bound actual bytes, including chunked bodies and a misstated Content-Length.
// A null result means the reader stopped before consuming an oversized body.
export async function bodyUpTo(request, max, { raw = false, signal = request.signal } = {}) {
  signal?.throwIfAborted();
  const length = request.headers.get("Content-Length");
  if (length !== null && !(/^\d+$/.test(length) && Number(length) <= max)) {
    request.body?.cancel().catch(() => {});
    return null;
  }
  if (!request.body) return raw ? new Uint8Array(0) : "";
  const reader = request.body.getReader(), parts = raw ? [] : null;
  const decoder = raw ? null : new TextDecoder();
  let text = "";
  const aborted = () => { reader.cancel(signal.reason).catch(() => {}); };
  signal?.addEventListener("abort", aborted, { once: true });
  let size = 0;
  try {
    for (;;) {
      signal?.throwIfAborted();
      const { done, value } = await reader.read();
      signal?.throwIfAborted();
      if (done) break;
      if ((size += value.byteLength) > max) {
        reader.cancel().catch(() => {});
        return null;
      }
      if (value.byteLength) {
        if (raw) parts.push(value);
        else text += decoder.decode(value, { stream: true });
      }
    }
  } finally {
    signal?.removeEventListener("abort", aborted);
    reader.releaseLock();
  }
  if (!raw) return text + decoder.decode();
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) { bytes.set(part, offset); offset += part.byteLength; }
  return bytes;
}
