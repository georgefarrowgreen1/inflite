// The places someone kept in the first generation's Weather without signing in. Nowhere else has them, so they're offered to whoever's signed in here, once.
// Weather draws it (parts/weather/brought.tsx). An address kept by the old Weather's own site hands its places over after the #, which no server is sent.
import { signal } from '@preact/signals';
import { idFor } from './read.ts';
import { notes, type Notes } from './state.ts';

export interface Spot { name: string; lat: number; lon: number }
/** What's offered. Empty until it's been looked for, and once they've said. */
export const spots = signal<Spot[]>([]);
const MOST = 20, two = (n: number) => Math.round(n * 100) / 100;
/** Only what's really a place, to about a kilometre, each once. Where someone was, which it followed, isn't one they kept. */
export function spotsIn(v: unknown): Spot[] {
  const out: Spot[] = []; for (const x of Array.isArray(v) ? v as Record<string, unknown>[] : []) { const { name, lat, lon, gps } = x ?? {}; if (gps || typeof name !== 'string' || !name.trim() || typeof lat !== 'number' || typeof lon !== 'number' || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) continue; const p = { name: name.replace(/\s+/g, ' ').trim().slice(0, 100), lat: two(lat), lon: two(lon) }; if (!out.some((o) => o.lat === p.lat && o.lon === p.lon)) out.push(p); if (out.length === MOST) break; } return out;
}
/** The ones handed over in an address: `#places=` and up to 4 KB of base64url JSON. */
export function handed(hash: string): Spot[] { const s = /^#places=([\w-]{1,4096})$/.exec(hash)?.[1]; if (!s) return []; try { return spotsIn(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))))); } catch { return []; } }
/** What this browser's small store has of them. When an account was keeping them they're that person's, and come with their Weather. */
export function ownerless(): Spot[] { try { return JSON.parse(localStorage.getItem('wx:acct') ?? 'null') ? [] : spotsIn(JSON.parse(localStorage.getItem('wx:places') ?? '[]')); } catch { return []; } }
/** Looks, here and in the address, which it's taken out of at once. */
export async function offer(n: Notes = notes): Promise<void> {
  const by = handed(location.hash); if (location.hash.startsWith('#places=')) history.replaceState(history.state, '', location.pathname + location.search); if (by.length) await n.set('places', by);
  spots.value = spotsIn([...await n.get<Spot[]>('places') ?? [], ...await n.get('places said') ? [] : ownerless()]);
}
/** Whether or not they were wanted, they aren't offered again. */
export async function notMine(n: Notes = notes): Promise<void> { spots.value = []; await n.set('places', []); await n.set('places said', true); }
/** Keeps each as a place of `who`'s, and gives their ids. An id is made from the place, so that twice is once. */
export async function add(who: string, make: (p: { id: string; type: 'place'; title: string; data: { lat: number; lon: number; saved: true } }) => unknown, n: Notes = notes): Promise<string[]> {
  const ids: string[] = []; for (const { name, lat, lon } of spots.peek()) { const id = await idFor('plc', who, String(lat), String(lon)); await make({ id, type: 'place', title: name, data: { lat, lon, saved: true } }); ids.push(id); } await notMine(n); return ids;
}
