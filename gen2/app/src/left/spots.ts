// A place as a device keeps it, with nobody signed in: in the first generation's Weather (places.ts) and in this one's (parts/weather/device.ts). Pure.
export interface Spot { name: string; lat: number; lon: number }
/** More than anyone has: it's only so that nonsense in a store can't fill the page. */
export const EVERY = 500;
const two = (n: number) => Math.round(n * 100) / 100;
/** The same place, as they're kept: the same square, about a kilometre across. A mile away is another one, and theirs. */
export const same = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => two(a.lat) === two(b.lat) && two(a.lon) === two(b.lon);
/** Only what's really a place, to about a kilometre, each once, and no more than `most`. Where someone was, which it followed, isn't one they kept. */
export function spotsIn(v: unknown, most = EVERY): Spot[] {
  const out: Spot[] = []; for (const x of Array.isArray(v) ? v as Record<string, unknown>[] : []) { const { name, lat, lon, gps } = x ?? {}; if (gps || typeof name !== 'string' || !name.trim() || typeof lat !== 'number' || typeof lon !== 'number' || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) continue; const p = { name: name.replace(/\s+/g, ' ').trim().slice(0, 100), lat: two(lat), lon: two(lon) }; if (!out.some((o) => o.lat === p.lat && o.lon === p.lon)) out.push(p); if (out.length === most) break; } return out;
}
