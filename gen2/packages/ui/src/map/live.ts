// An engine at work: one map in one place on a page, how few of them there may be at once, and the one out of sight that takes pictures.
import type { Engine, GlMap, Said } from './engine.d.ts';
import type { MapProps } from './map.tsx';
import type { Box, Camera } from './camera.ts';
import { calm } from './theme.ts';
import { draw } from './layers.ts';
import { FAR, land } from './style.ts';

/** How long a map may take to answer before what's shown instead of one is shown. */
export const PATIENCE = 15e3;
/** Once that long has gone by with the page in sight. Nothing's drawn in one that isn't, so a map isn't late for that: it's given its time again. What it gives calls it off. */
export function overdue(ms: number, f: () => void): () => void { let t: ReturnType<typeof setTimeout> | undefined; const look = () => { clearTimeout(t); if (!document.hidden) t = setTimeout(() => { off(); f(); }, ms); }, off = () => { clearTimeout(t); document.removeEventListener('visibilitychange', look); }; document.addEventListener('visibilitychange', look); look(); return off; }
let can: boolean | undefined;
/** Whether this browser can draw one at all: asked once, and what it was asked with is let go. */
export function able(): boolean { if (can === undefined) try { const g = document.createElement('canvas').getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); can = !!g; } catch { can = false; } return can; }

/* ---- one ---- */
export interface Live {
  map: GlMap; /** when there's land to see. Refused when there's none to be had, or it's been too long */ ready: Promise<void>;
  draw(p: Pick<MapProps, 'lines' | 'dots'>): void; light(dark: boolean): void; go(c: Camera, how: 'jump' | 'ease' | 'follow'): void; camera(): Camera;
  /** asks again for land that didn't come, if any didn't */ again(): void; /** what it's showing now, as a picture's address */ picture(): Promise<string>; remove(): void;
}
interface How { dark: boolean; camera: Camera; /** the closest zoom there are tiles for, and that the map may be seen from */ deep?: number; least?: number; /** it's only for looking at */ still?: boolean; /** the page scrolls past it: two fingers move it */ shy?: boolean; /** a press puts something there, so two aren't a closer look */ taps?: boolean; /** what's left of how long it may take */ patience?: number }
const at = ({ at: [lat, lon], zoom, turn = 0 }: Camera) => ({ center: [lon, lat] as [number, number], zoom, bearing: turn });
const drawing = (map: GlMap) => map.queryRenderedFeatures().some((f) => f.source === 'land' || f.source === 'far');
export function live(engine: Engine, host: HTMLElement, first: Pick<MapProps, 'lines' | 'dots'>, { dark, camera, deep, least = 0, still, shy, taps, patience = PATIENCE }: How): Live {
  const map = new engine.Map({
    container: host, style: land(dark, engine.land, deep), ...at(camera), minZoom: least, maxZoom: 18, interactive: !still, attributionControl: false, renderWorldCopies: false, trackResize: false, cooperativeGestures: !!shy, doubleClickZoom: !taps,
    dragRotate: false, pitchWithRotate: false, touchPitch: false, rollEnabled: false, boxZoom: false, fadeDuration: still || calm() ? 0 : 150, pixelRatio: Math.min(2, devicePixelRatio), ...(still ? { canvasContextAttributes: { preserveDrawingBuffer: true } } : {}),
    locale: { 'Map.Title': 'Map', 'CooperativeGesturesHandler.WindowsHelpText': 'Hold Ctrl and scroll to zoom the map', 'CooperativeGesturesHandler.MacHelpText': 'Hold ⌘ and scroll to zoom the map', 'CooperativeGesturesHandler.MobileHelpText': 'Use two fingers to move the map' },
  });
  if (!still) { map.touchZoomRotate.disableRotation(); map.keyboard.disableRotation(); }
  let styled = false, gone = false, now = first, night = dark, missed = engine.land.refused(), far = false; const asked = missed;
  // (what doesn't come is told by the land itself. Heard here so that it isn't said to nobody, in the console)
  map.on('error', () => {}); map.on('style.load', () => { styled = true; draw(map, now, host); if (night !== dark) relight(); });
  const relight = () => { const was = new Map(land(!night, engine.land, deep).layers.map((l) => [l.id, l.paint])); for (const l of land(night, engine.land, deep).layers) for (const [k, v] of Object.entries(l.paint ?? {})) if (JSON.stringify(v) !== JSON.stringify(was.get(l.id)?.[k])) map.setPaintProperty(l.id, k, v); };
  // (a piece that isn't to be had is drawn from farther off from then on, so that the edge of what's kept isn't a cliff)
  const wider = () => { if (far || gone || !styled || engine.land.refused() === asked) return; far = true; for (const id of FAR) map.setLayoutProperty(id, 'visibility', 'visible'); }; map.on('idle', wider);
  const ready = new Promise<void>((ok, no) => {
    // (it says it's loaded once every piece has come or been refused. On a slow line it's shown when it's had a few seconds and has something, unless it's
    //  for a picture, which would stay like that)
    let soon: ReturnType<typeof setTimeout> | undefined; const done = () => { off(); clearTimeout(soon); map.off('sourcedata', came); }, came = (e: Said) => { if (!still && e.sourceId === 'land' && e.tile) soon ??= setTimeout(() => { if (!gone && drawing(map)) { done(); ok(); } }, 4e3); }, off = overdue(patience, () => { done(); if (!gone && styled && drawing(map)) ok(); else no(new Error('The map didn’t come in time.')); });
    map.on('sourcedata', came); map.once('load', () => { done(); if (gone) return; wider(); if (engine.land.refused() > asked && !drawing(map)) map.once('idle', () => { if (gone || drawing(map)) ok(); else no(new Error('There’s no map here.')); }); else ok(); });
  });
  return {
    map, ready, draw: (p) => { now = p; if (styled) draw(map, p, host); }, light: (d) => { if (d === night) return; night = d; if (styled) { relight(); draw(map, now, host); } }, camera: () => { const c = map.getCenter(), turn = map.getBearing(); return { at: [c.lat, c.lng], zoom: map.getZoom(), ...(turn ? { turn } : {}) }; },
    go: (c, how) => { if (how === 'jump' || calm()) map.jumpTo(at(c)); else map.easeTo({ ...at(c), ...(how === 'follow' ? { duration: 900, easing: (t) => t } : { duration: 350 }) }); },
    again: () => { if (!gone && styled && engine.land.refused() > missed) { missed = engine.land.refused(); map.refreshTiles('land'); map.refreshTiles('far'); } },
    // (its canvas can be read only in the moment it's drawn)
    picture: () => new Promise((ok, no) => { const off = overdue(1500, () => no(new Error('No picture came.'))); map.once('render', () => { off(); map.getCanvas().toBlob((b) => b ? ok(URL.createObjectURL(b)) : no(new Error('No picture came.')), 'image/jpeg', .86); }); map.triggerRepaint(); }),
    remove: () => { if (gone) return; gone = true; try { map.remove(); } catch { /* it had gone already */ } },
  };
}

/* ---- how many ---- */
// A browser stops the oldest at eight to sixteen, and a phone sooner. Two may be moved at a time: a third makes a picture of the one looked at longest ago.
export interface Seat { /** on the screen */ shown: boolean; /** when it was last looked at or touched */ seen: number; /** makes a picture of itself and goes: over when it has */ rest(): void | Promise<void> }
export const MOST = 2; const seats = new Set<Seat>(); let emptied: Promise<unknown> = Promise.resolve();
/** `room`: when whoever had to go for it has gone, and it may make its engine. */
export function sit(s: Seat): { up(): void; room: Promise<unknown> } { s.seen = performance.now(); seats.add(s); while (seats.size > MOST) { const [old] = [...seats].filter((x) => x !== s).sort((a, b) => Number(a.shown) - Number(b.shown) || a.seen - b.seen); seats.delete(old!); emptied = Promise.all([emptied, old!.rest()]); } return { up: () => { seats.delete(s); }, room: emptied }; }

/* ---- pictures ---- */
// One engine, out of sight, for every picture: one is taken at a time, and kept by what's in it. It's let go a little after the last.
const KEPT = 40, pictures = new Map<string, Promise<string>>(); let dark: { it: Live; host: HTMLElement; from: Engine; deep?: number; /** once its graphics have been taken away */ gone: Promise<'gone'> } | null = null, lane: Promise<unknown> = Promise.resolve(), idle: ReturnType<typeof setTimeout> | undefined;
/** What's in one can be long: a ride of six hours. */
const short = (s: string) => { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b, 33) + c | 0; } return `${s.length}.${a >>> 0}.${b >>> 0}`; };
const letGo = () => { dark?.it.remove(); dark?.host.parentElement?.remove(); dark = null; };
export interface Picture extends Pick<MapProps, 'lines' | 'dots'> { box: Box; camera: Camera; dark: boolean; deep?: number }
export function picture(engine: () => Promise<Engine>, p: Picture): Promise<string> {
  const key = short(JSON.stringify(p)), had = pictures.get(key); if (had) { pictures.delete(key); pictures.set(key, had); return had; }
  const take = async (again = true): Promise<string> => {
    clearTimeout(idle); if (!able()) throw new Error('This browser can’t draw one.'); let off = () => {}, lost = false; const late = new Promise<false>((ok) => { off = overdue(PATIENCE, () => ok(false)); });
    try {
      const from = await Promise.race([engine(), late]); if (!from) throw new Error('The map didn’t come in time.'); const before = from.land.refused(); let first: Promise<void> | undefined; if (dark && (dark.from !== from || dark.deep !== p.deep)) letGo();
      if (!dark) { const host = document.createElement('div'), room = document.createElement('div'); room.className = 'i-map-dark'; room.setAttribute('aria-hidden', 'true'); room.appendChild(host); size(host, p.box); document.body.appendChild(room); try { const it = live(from, host, p, { ...p, still: true }); dark = { host, from, deep: p.deep, it, gone: new Promise((ok) => { it.map.on('webglcontextlost', () => { if (dark?.it === it) letGo(); ok('gone'); }); }) }; first = it.ready; } catch (e) { room.remove(); throw e; } }
      const { it, host, gone } = dark; if (!first) { size(host, p.box); it.map.resize(); it.light(p.dark); it.draw(p); it.go(p.camera, 'jump'); it.again(); }
      // (when some of it didn't come, what's drawn there from farther off comes after)
      const rests = () => new Promise<void>((ok) => { it.map.once('idle', () => ok()); it.map.triggerRepaint(); }), how = await Promise.race([(first ?? rests()).then(() => from.land.refused() > before ? rests() : undefined), late, gone]); if (how === 'gone') { lost = true; throw new Error('Its graphics were taken away.'); }
      // (one with a piece missing is better than none, and is taken afresh the next time)
      if (how === false || from.land.refused() > before) { if (!drawing(it.map)) throw new Error('There’s no map here.'); pictures.delete(key); } return await it.picture();
    } catch (e) { letGo(); if (lost && again) return await take(false); throw e; } finally { off(); clearTimeout(idle); idle = setTimeout(letGo, 8e3); }
  };
  const made = lane.then(() => take()); lane = made.catch(() => {}); pictures.set(key, made); made.catch(() => pictures.delete(key));
  if (pictures.size > KEPT) { const [old, was] = pictures.entries().next().value!; pictures.delete(old); void was.then((u) => URL.revokeObjectURL(u), () => {}); } return made;
}
const size = (el: HTMLElement, { w, h }: Box) => { el.style.width = `${w}px`; el.style.height = `${h}px`; };
