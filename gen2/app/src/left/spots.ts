// A place as a device keeps it, with nobody signed in: in the first generation's Weather (places.ts) and in this one's (parts/weather/device.ts). Pure.
export interface Spot { name: string; lat: number; lon: number }
const MOST = 20, two = (n: number) => Math.round(n * 100) / 100;
/** Only what's really a place, to about a kilometre, each once, and no more than `most`. Where someone was, which it followed, isn't one they kept. */
export function spotsIn(v: unknown, most = MOST): Spot[] {
  const out: Spot[] = []; for (const x of Array.isArray(v) ? v as Record<string, unknown>[] : []) { const { name, lat, lon, gps } = x ?? {}; if (gps || typeof name !== 'string' || !name.trim() || typeof lat !== 'number' || typeof lon !== 'number' || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) continue; const p = { name: name.replace(/\s+/g, ' ').trim().slice(0, 100), lat: two(lat), lon: two(lon) }; if (!out.some((o) => o.lat === p.lat && o.lon === p.lon)) out.push(p); if (out.length === most) break; } return out;
}
