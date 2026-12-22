// Maps kept on this device, for a route with no connection: the land along it, and the engine that draws it. They show where someone
// rides, so they go when they sign out, and when anyone else signs in. Keeping one isn't made yet: this is whose they are, and letting go.
const NAME = 'inflite-maps', WHOSE = 'https://maps.kept/whose';

/** Somewhere to put one, for that account. What anyone else had kept goes first. */
export async function openMaps(account: string): Promise<Cache> { await mapsFor(account); const c = await caches.open(NAME); await c.put(WHOSE, new Response(account)); return c; }
/** For the shell, each time someone's in and there are maps here: what isn't theirs goes. */
export async function mapsFor(account: string): Promise<void> { if (!await caches.has(NAME)) return; const whose = await (await caches.match(WHOSE, { cacheName: NAME }))?.text(); if (whose !== account) await forgetMaps(); }
/** Every one of them, off this device. */
export async function forgetMaps(): Promise<void> { await caches.delete(NAME); }
