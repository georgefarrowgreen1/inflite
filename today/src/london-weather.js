import { bodyUpTo } from "./body.js";
import { fetchUpstream } from "./upstream.js";
import { londonForecast, londonConditions } from "../public/about/weather-data.js";

export async function londonWeather(request, ctx) {
  try {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(5000)]);
    const key = new Request(new URL("/api/about/weather", request.url));
    const cache = globalThis.caches?.default;
    if (cache) {
      // An invalid or older cache entry should be replaced by the next good forecast.
      try {
        const cacheSignal = AbortSignal.any([signal, AbortSignal.timeout(750)]);
        const cached = await fetchUpstream((url, init) => cache.match(new Request(url, init)), key.url, {}, { signal: cacheSignal, timeout: 750 });
        const body = cached && await bodyUpTo(cached, 16 * 1024, { signal: cacheSignal });
        const forecast = body && londonConditions(JSON.parse(body));
        if (forecast) return forecast;
      } catch {}
    }

    signal.throwIfAborted();
    const response = await fetch(londonForecast, {
      headers: { Accept: "application/json", "User-Agent": "inflite.ai About" },
      signal,
    });
    if (!response.ok) {
      response.body?.cancel().catch(() => {});
      return null;
    }
    const body = await bodyUpTo(response, 16 * 1024, { signal });
    const forecast = londonConditions(JSON.parse(body));
    if (forecast && cache && ctx?.waitUntil) ctx.waitUntil(cache.put(key, new Response(body, {
      headers: { "Cache-Control": "max-age=600", "Content-Type": "application/json" },
    })).catch(() => {}));
    return forecast;
  } catch {
    return null;
  }
}
