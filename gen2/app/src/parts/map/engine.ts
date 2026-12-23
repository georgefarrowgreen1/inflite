// What draws a map, and where its land comes from: the only place that knows their addresses. The engine is MapLibre, the one copy that's kept with
// the rain map (packages/radar), and comes the first time a map's wanted. The land is OpenFreeMap's, or what this device has kept of it.
import type { Engine, Land } from '@inflite/ui/map/map.tsx';
import { load } from '../../load.ts';

declare const INFLITE_RADAR: string | undefined;
/** (until 2.1's build says where its own copy is, it's the first generation's, as it is for the rain map) */
const FROM = typeof INFLITE_RADAR === 'undefined' ? '/gen1/weather/' : INFLITE_RADAR, OUT = 'https://tiles.openfreemap.org', KEPT = 'https://maps.kept';

/* ---- the land ---- */
let came = 0, refused = 0, dated: Promise<string> | undefined; const coming = new Map<string, Promise<ArrayBuffer>>();
/** The tiles are at an address with a date in it, which their own list gives. It's asked for once, and again if it can't be had. */
const latest = () => dated ??= (async () => { const r = await fetch(`${OUT}/planet`); if (!r.ok) throw new Error(String(r.status)); const at = ((await r.json()) as { tiles?: string[] }).tiles?.[0]; if (!at?.startsWith(`${OUT}/`)) throw new Error('The map’s list has no address in it.'); return at; })().catch((e) => { dated = undefined; throw e; });
async function fetched(path: string): Promise<ArrayBuffer> {
  if ('caches' in globalThis) { const had = await caches.match(KEPT + path, { cacheName: 'inflite-maps' }).catch(() => undefined); if (had) return had.arrayBuffer(); }
  const get = async (at: string) => { const r = await fetch(at); if (!r.ok) throw Object.assign(new Error(String(r.status)), { status: r.status }); return r.arrayBuffer(); }; if (path.startsWith('/fonts/')) return get(OUT + path);
  // (left open overnight, the list may have moved on and the old address gone. Asked for again once, by whoever finds out first)
  const from = await latest(), tile = (a: string) => a.replace('{z}/{x}/{y}', path.slice(1)); try { return await get(tile(from)); } catch (e) { if ((e as { status?: number }).status !== 404 && (e as { status?: number }).status !== 410) throw e; if (await dated === from) dated = undefined; const now = await latest(); if (now === from) throw e; return get(tile(now)); }
}
/** One piece: `/14/8177/5466`, or `/fonts/Noto Sans Regular/0-255.pbf`. What's kept here, else what's out there. Two who ask at once are given the same one. */
export function piece(path: string): Promise<ArrayBuffer> { let p = coming.get(path); if (!p) { p = fetched(path); coming.set(path, p); const over = () => { if (coming.get(path) === p) coming.delete(path); }; p.then(over, over); } return p; }
const land: Land = { tiles: 'land://at/{z}/{x}/{y}', letters: 'land://at/fonts/{fontstack}/{range}.pbf', came: () => came, refused: () => refused };
/** What the engine asks. The one refusal it takes as "nothing here" is a 404: with any other, it never says it's ready. */
async function answer({ url }: { url: string }, stop: AbortController): Promise<{ data: ArrayBuffer }> {
  const path = url.slice('land://at'.length), letters = path.startsWith('/fonts/'); try { const data = await piece(encodeURI(decodeURI(path))); if (!letters) came++; return { data: data.slice(0) }; /* (its own copy: it's handed to a worker, and gone from here) */ }
  catch (e) { if (stop.signal.aborted) throw e; if (!letters) refused++; throw Object.assign(new Error('There’s none of the map there.'), { status: 404 }); }
}

/* ---- what draws it ---- */
interface Module { Map: Engine['Map']; setWorkerUrl(at: string): void; addProtocol(name: string, f: typeof answer): void }
let had: Promise<Engine> | undefined;
const styled = () => new Promise<void>((ok, no) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `${FROM}vendor/maplibre-gl.css`; l.onload = () => ok(); l.onerror = () => { l.remove(); no(new Error('The map’s styles didn’t come.')); }; document.head.appendChild(l); });
/** (a browser remembers for as long as the page is open that a file didn't come. One that never came has no state of its own, so it's asked for under another address) */
let missed = 0; const drawer = () => load.quietly(() => import(`${FROM}vendor/maplibre-gl.mjs${missed ? `?again=${missed}` : ''}`).catch((e) => { missed++; throw e; }) as Promise<Module>);
/** Once: every map shares it. When it can't be had it's asked for afresh the next time. */
export function engine(): Promise<Engine> {
  return had ??= (async () => { const [m] = await Promise.all([drawer(), styled()]); m.setWorkerUrl(new URL(`${FROM}vendor/maplibre-gl-worker.mjs`, location.href).href); m.addProtocol('land', answer); return { Map: m.Map, land }; })().catch((e) => { had = undefined; throw e; });
}
