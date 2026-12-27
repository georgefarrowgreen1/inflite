// What else of somebody's this device may have, looked for once they're in: maps that were kept, and rides that haven't gone yet. The number on its icon, where
// there can be one; and what's been shared from another app, which is asked about.
import { ALONE } from '../alone.ts';
import { effect, untracked } from '@preact/signals';
import { load } from '../data.ts';
import { at } from '../router.ts';
import { SHARED } from './shared-here.ts';

/** (the address says so when it's just been shared. It may be a while before that's where they are, if they had to sign in first) */
let watching = () => {};
function shares(account: string): void {
  const ask = () => INFLITE_ALONE ? undefined : void load.quietly(() => import('./shared.tsx')).then((m) => m.ask(account)).catch(() => {}); watching(); if (!INFLITE_ALONE) watching = effect(() => { if (at.value.list.query.share) untracked(ask); });
  if (!at.peek().list.query.share) void caches.has(SHARED).then((some) => { if (some) ask(); }).catch(() => {});
}
/** What's on this device beside its own store of things, each only fetched when there's some of it. */
export async function lookRound(account: string) {
  if (!ALONE && 'caches' in globalThis) shares(account);
  if (!INFLITE_ALONE && 'setAppBadge' in navigator) void load.later(() => import('./icon.tsx')).then((m) => m.follow()).catch(() => {});
  // (neither waits for the other: a browser that won't say what's in its caches still sends a ride)
  if ('caches' in globalThis) void caches.has('inflite-maps').then(async (some) => { if (some) await (await load.later(() => import('./map/kept.ts'))).mapsFor(account); }).catch(() => {});
  if (!indexedDB.databases || (await indexedDB.databases()).some((d) => d.name === 'inflite2-ride')) await load.later(() => import('./rides.ts'));
}
