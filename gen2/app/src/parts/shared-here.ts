// What another app has given InFlite to keep, on this device while somebody decides what to do with it. The service worker takes it in (../sw-share.ts) and the page asks (shared.tsx).
// It's a copy, in a cache of its own that no new version of InFlite clears, and it goes nowhere until they choose. It says whose it is, so that whoever else signs in here is never shown it.
export const SHARED = 'inflite2-shared', KEPT_FOR = 864e5, WHAT = '/what', fileAt = (i: number) => `/file/${i}`;
export interface About { name: string; type: string; size: number }
export interface What { who: string; at: number; title: string; text: string; url: string; files: About[] }
/** What the address says once something's been shared, for the page to say what became of it: it's here, nobody was signed in, there's no room, there was nothing in it, it came to nothing, or
 *  there was no service worker yet to take it (services/web/src/pages.ts). */
export type Came = 'here' | 'out' | 'full' | 'none' | 'lost' | 'later';
export const isOver = (w: Pick<What, 'at'>, now: number) => now - w.at > KEPT_FOR || w.at > now + 3600e3;

export async function whatsHere(): Promise<What | null> { if (!await caches.has(SHARED)) return null; const r = await caches.match(WHAT, { cacheName: SHARED }); return r ? await r.json() as What : null; }
/** `when`: only if it's the one that came then, as another may have come since, asked about in another window. */
export const letGo = async (when?: number): Promise<void> => { if (when === undefined || (await whatsHere())?.at === when) await caches.delete(SHARED); };
/** The files themselves, by the names they came with. One the browser has cleared is left out. */
export async function filesOf(w: What): Promise<File[]> {
  const all = await Promise.all(w.files.map(async (f, i) => { const r = await caches.match(fileAt(i), { cacheName: SHARED }); return r ? new File([await r.blob()], f.name, { type: f.type }) : null; })); return all.filter((f) => !!f);
}
/** Lets go of what nobody's dealt with in a day, and of what's left of one that was only half taken in. */
export async function tidied(now: number): Promise<void> { if (!await caches.has(SHARED)) return; const w = await whatsHere(); if (!w || isOver(w, now)) await letGo(); }
