// What else of somebody's this device may have, looked for once they're in: maps that were kept, and rides that haven't gone yet. And the number on its icon, where there can be one.
import { ALONE } from '../alone.ts';
import { load } from '../data.ts';

/** What's on this device beside its own store of things, each only fetched when there's some of it. */
export async function lookRound(account: string) {
  if (!ALONE && 'setAppBadge' in navigator) void load.later(() => import('./icon.tsx')).then((m) => m.follow()).catch(() => {});
  // (neither waits for the other: a browser that won't say what's in its caches still sends a ride)
  if ('caches' in globalThis) void caches.has('inflite-maps').then(async (some) => { if (some) await (await load.later(() => import('./map/kept.ts'))).mapsFor(account); }).catch(() => {});
  if (!indexedDB.databases || (await indexedDB.databases()).some((d) => d.name === 'inflite2-ride')) await load.later(() => import('./rides.ts'));
}
