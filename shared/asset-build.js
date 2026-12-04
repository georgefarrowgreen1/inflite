import { fetchUpstream } from './upstream.js';

const RELEASE_TIMEOUT = 5000;
// Cloudflare Workers static assets may be up to 25 MiB, including legacy bundles.
const MAX_ASSET = 25 * 1024 * 1024;

// The public entry points declare their release near the beginning of the file.
// Keep only a resolved build in the isolate. A failed lookup is retried on the next request.
export function assetBuild(path) {
  let last;
  return async (env, request) => {
    const key = env.BUILD_ID || env.CF_VERSION_METADATA?.id || env.ASSETS;
    if (last && last.key === key) return last.build;
    const url = new URL(path, request.url);
    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(), RELEASE_TIMEOUT);
    const signal = AbortSignal.any([request.signal, deadline.signal]);
    const load = headers => fetchUpstream((target, init) => env.ASSETS.fetch(new Request(target, init)), url,
      { headers }, { signal, timeout: RELEASE_TIMEOUT });
    try {
      let response = await load({ Range: 'bytes=0-16383' });
      let build = await readBuild(response, signal);
      // Older or future entry points can declare the build beyond the prefix.
      if (!build && (response.status === 206 || response.status === 416)) {
        response = await load();
        build = await readBuild(response, signal);
      }
      if (build) last = { key, build };
      return build;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };
}

async function readBuild(response, signal) {
  if (!response.ok || !response.body) {
    response.body?.cancel().catch(() => {});
    return null;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const cancel = () => { reader.cancel().catch(() => {}); };
  signal.addEventListener('abort', cancel, { once: true });
  let tail = '', bytes = 0;
  try {
    for (;;) {
      if (signal.aborted) { cancel(); return null; }
      const { done, value } = await reader.read();
      if (done || signal.aborted) return null;
      bytes += value.byteLength;
      if (bytes > MAX_ASSET) { cancel(); return null; }
      const text = tail + decoder.decode(value, { stream: true });
      const match = /\bconst BUILD\s*=\s*"(\d{1,8}\.\d{1,8}(?:\.\d{1,8})?)"/.exec(text);
      if (match) {
        cancel();
        return match[1];
      }
      tail = text.slice(-128);
    }
  } finally {
    signal.removeEventListener('abort', cancel);
    reader.releaseLock();
  }
}
