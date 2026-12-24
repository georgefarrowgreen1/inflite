// The places someone kept in the first generation's Weather without signing in. Nowhere else has them, so they're offered to whoever's signed in here, once.
// Weather draws it (parts/weather/brought.tsx). An address kept by the old Weather's own site hands its places over after the #, which no server is sent.
import { signal } from '@preact/signals';
import type { Item } from '@inflite/contract';
import { idFor } from './read.ts';
import { spotsIn, type Spot } from './spots.ts';
import { notes, type Notes } from './state.ts';
export { spotsIn, type Spot } from './spots.ts';

/** What's offered. Empty until it's been looked for, and once they've said. */
export const spots = signal<Spot[]>([]);
/** The ones handed over in an address: `#places=` and up to 4 KB of base64url JSON. */
export function handed(hash: string): Spot[] { const s = /^#places=([\w-]{1,4096})$/.exec(hash)?.[1]; if (!s) return []; try { return spotsIn(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))))); } catch { return []; } }
/** What this browser's small store has of them. When an account was keeping them they're that person's, and come with their Weather. */
export function ownerless(): Spot[] { try { return JSON.parse(localStorage.getItem('wx:acct') ?? 'null') ? [] : spotsIn(JSON.parse(localStorage.getItem('wx:places') ?? '[]')); } catch { return []; } }
/** Those an account was keeping in this browser. At Weather's own address they're shown with nobody signed in, as they were there. They're that person's, so they're never offered to, added for or cleared by anyone else. */
export function theirs(): Spot[] { try { return JSON.parse(localStorage.getItem('wx:acct') ?? 'null') ? spotsIn(JSON.parse(localStorage.getItem('wx:places') ?? '[]')) : []; } catch { return []; } }
/** Looks, here and in the address, which it's taken out of at once. */
export async function offer(n: Notes = notes): Promise<void> {
  const by = handed(location.hash); if (location.hash.startsWith('#places=')) history.replaceState(history.state, '', location.pathname + location.search); const had = await n.get<Spot[]>('places') ?? [], all = by.length ? spotsIn([...had, ...by]) : had; if (by.length) await n.set('places', all);
  spots.value = spotsIn([...all, ...await n.get('places said') ? [] : ownerless()]);
}
/** Whether or not they were wanted, they aren't offered again. */
export async function notMine(n: Notes = notes): Promise<void> { spots.value = []; await n.set('places', []); await n.set('places said', true); }
/** Keeps each as a place of `who`'s, and gives their ids. An id is made from the place, so that twice is once. */
export async function add(who: string, all: Spot[], make: (p: { id: string; type: 'place'; title: string; data: { lat: number; lon: number; saved: true } }) => unknown): Promise<string[]> {
  const ids = await Promise.all(all.map((s) => idFor('plc', who, String(s.lat), String(s.lon)))); await Promise.all(all.map(({ name, lat, lon }, i) => make({ id: ids[i]!, type: 'place', title: name, data: { lat, lon, saved: true } }))); return ids;
}
/** What came back for one that was added: one they'd had before comes back as they left it, off their places or in the bin, and they've just asked for it. */
export async function putRight(i: Item | null, { restore, save }: { restore: (id: string) => Promise<unknown>; save: (id: string) => Promise<unknown> }): Promise<void> { if (!i) return; if (i.deleted) await restore(i.id); if (i.type === 'place' && !i.data.saved) await save(i.id); }
