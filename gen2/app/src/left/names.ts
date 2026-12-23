// Whether the first generation left anything on this device. It was at this same address, so what it kept can be opened here. This only looks at names, so
// that nearly everyone, who has nothing, is asked nothing and fetches nothing more. (find.ts is what starts it.)
import { signal } from '@preact/signals';

/** The names of what's here: databases, caches, and keys in this browser's small store. */
export interface Left { stores: string[]; caches: string[]; keys: string[] }
/** The address InFlite 2 had before this one was its own, or staging's. The first generation was never there. */
export const early = () => /^2(-next)?\./.test(location.hostname);
// (it shared two names with what InFlite 2 keeps, so those by themselves are no sign of it)
const ITS = /^(ifl:offline:v1:|left-hive:|(mail-outbox|fitness|inflite-notes)$)/, SHARED = /^(ifl:hive:|inflight$)/, CACHES = /^(inflite-shell-set-|today-app-|roof-)/, KEYS = /^(ifl:offline:v1:|ifl-build:|fitness:|mail:|wx:|markets:plan$)/;
const HIVE = ['resume', 'history', 'index', 'prompt', 'sync'];
/** Whether there's a database by this name, without making one. */
const there = (name: string) => new Promise<boolean>((ok) => { const r = indexedDB.open(name); r.onupgradeneeded = () => r.transaction!.abort(); r.onsuccess = () => { r.result.close(); ok(true); }; r.onerror = (e) => { e.preventDefault(); ok(false); }; });
/** Looks, and changes nothing. Null when there's none of it. */
export async function looks(): Promise<Left | null> {
  const keys = Object.keys(localStorage).filter((k) => KEYS.test(k)); let all: string[] = [];
  // (some browsers can't say what there is: then each name it could have is tried)
  if (indexedDB.databases) all = (await indexedDB.databases()).map((d) => d.name ?? '');
  else for (const n of ['mail-outbox', 'fitness', 'inflite-notes', 'inflight', ...HIVE.flatMap((x) => [`ifl:hive:${x}:v1`, `left-hive:${x}:v1`]), ...keys.filter((k) => k.startsWith('ifl:offline'))]) if (await there(n)) all.push(n);
  const was = 'caches' in globalThis ? (await caches.keys().catch((): string[] => [])).filter((k) => CACHES.test(k)) : [], its = all.filter((n) => ITS.test(n));
  return its.length || was.length || keys.length ? { stores: [...its, ...all.filter((n) => SHARED.test(n))].sort(), caches: was, keys } : null;
}
/** Undefined until it's been looked for. */
export const found = signal<Left | null | undefined>(undefined);
/** With nobody signed in, how many things here still haven't been sent, whoever's they are: they go when that person signs in. For the way in to say. */
export const still = signal(0);
