// The rain as pictures, for the app to lay over its own map: one for each quarter of an hour, all of the same square round a place. They're made here, from what the web's own rain map asks for and by its
// own sums (packages/radar), so that the app asks nobody for anything and both show the same rain.
import { load } from '../load.ts'; import { ask } from '../native.ts'; import { base64 } from './small.ts'; import { blowsOf, type Drawn } from './rain-paper.ts';

declare const INFLITE_RADAR: string;
interface Grid { n: number; north: number; south: number; west: number; east: number }
interface Series { times: number[]; rain: number[][]; snow: number[][]; g?: Grid }
interface Frame { time: number; path: string }
interface Part { k?: number; dx?: number; dy?: number; alpha: number; rates?: number[]; snow?: number[]; g?: Grid }
type Bytes = Uint8ClampedArray<ArrayBuffer>; type Look = { edge: [number, number]; soft: number };
interface Sums {
  AROUND: number; pixelOf(lat: number, lon: number): [number, number]; tileOf(lat: number, lon: number, z: number): [number, number]; cornerOf(x: number, y: number, z: number): [number, number]; grid(lat: number, lon: number): Grid;
  squareAt(lat: number, lon: number, get: (x: number, y: number) => Promise<Uint8Array | null>): Promise<Uint8Array | null>; rainSaid(codes: Uint8Array | null, cover: Uint8Array | null, lat: number, drift: Drift | null, miles: boolean): string;
  rainValues(out: Bytes, w: number, src: { data: Uint8Array; w: number; h: number; ox: number; oy: number }, x0: number, y0: number, span: number, look: Look): Bytes; colour(values: Bytes, out: Bytes, soft: number): Bytes; paint(out: Bytes, w: number, h: number, g: Grid, rates: number[], snow?: number[]): Bytes; fadeEdges(out: Bytes, w: number, h: number, edge?: number): Bytes;
  timeline(radar: number[], models: number[], now: number, ahead: number, hours: number[]): { frames: { kind: 'radar' | 'model' | 'hour'; t: number; k: number }[]; split: number }; partsAt(src: object, t: number): Part[];
}
interface Drift { vx: number; vy: number }
interface Map { modelRain(g: Grid): Promise<Series>; modelHours(g: Grid): Promise<Series>; hourGrid(lat: number, lon: number): Grid; driftAt(host: string, past: Frame[], lat: number, lon: number): Promise<Drift | null> }
interface Radar { framesNow(): Promise<{ host: string; radar?: { past?: Frame[] } }>; tileCodes(url: string): Promise<Uint8Array | null> }

/** Across, in the radar's own finest pixels, which a picture has one for one: 275 km or so here. And how they're smoothed, as the web's map has them. */
const WIDE = 384, LOOK: Look = { edge: [.16, .5], soft: 1.4 }, GRID = 200, LONGEST = 200_000, AHEAD = 2 * 36e5;
const canvas = (w: number): [OffscreenCanvas, OffscreenCanvasRenderingContext2D] => { const c = new OffscreenCanvas(w, w); return [c, c.getContext('2d', { willReadFrequently: true })!]; }, blank = (w: number): Bytes => new Uint8ClampedArray(w * w * 4);
const laid = (px: Bytes, w: number): OffscreenCanvas => { const [c, x] = canvas(w); x.putImageData(new ImageData(px, w, w), 0, 0); return c; };
/** As the app's given it: smaller, if it would be too long. */
async function text(c: OffscreenCanvas): Promise<string> { for (let w = WIDE; ; w = Math.round(w * .7)) { let its = c; if (w !== WIDE) { const [s, x] = canvas(w); x.drawImage(c, 0, 0, w, w); its = s; } const t = base64(new Uint8Array(await (await its.convertToBlob({ type: 'image/png' })).arrayBuffer())); if (t.length <= LONGEST || w < 100) return t; } }

/** Pictures of the rain round a place at each of these times, and what the radar says of it now, in the web map's words. `bank`: which of the app's two sets they go in, so that one's whole before it's shown. `going`: whether they're still wanted. */
export async function drawRain({ lat, lon }: { lat: number; lon: number }, times: number[], o: { bank: number; soon: boolean; miles: boolean; going: () => boolean }): Promise<(Drawn & { said: string }) | null> {
  const at = INFLITE_RADAR, [s, m, r] = await Promise.all([load(() => import(`${at}rainmap.js`) as Promise<Sums>), load(() => import(`${at}radar.js`) as Promise<Map>), load(() => import(`${at}radarrain.js`) as Promise<Radar>)]);
  const hg = m.hourGrid(lat, lon), later = m.modelHours(hg).then((h) => ({ ...h, g: hg }), () => null), list = await r.framesNow().catch(() => null), host = list?.host ?? '', past = list?.radar?.past ?? [], last = past[past.length - 1];
  const square = (path: string) => s.squareAt(lat, lon, (x, y) => r.tileCodes(`${host}${path}/512/6/${x}/${y}/`.concat(path === '/v2/coverage/0' ? '0/0_0.png' : '2/1_1.png'))).catch(() => null);
  const [codes, cover, drift] = last ? await Promise.all([square(last.path), square('/v2/coverage/0'), past.length > 2 ? m.driftAt(host, past, lat, lon).catch(() => null) : null]) : [null, null, null];
  // (as the web's map: the radar carried on the way it's going, or the models' where that can't be told and there's any about. A radar that didn't come isn't a dry one)
  const seen = codes ? past : [], lastly = codes ? last!.time * 1000 : 0, wet = !!codes?.some(Boolean), model = drift && codes || codes && !o.soon && !wet ? null : await m.modelRain(s.grid(lat, lon)).catch(() => null), hours = await later; if (!codes && !model && !hours) throw new Error('No rain came');
  const now = Date.now(), ahead = model ? model.times : codes ? Array.from({ length: 12 }, (_, k) => lastly + (k + 1) * 6e5) : [], line = s.timeline(seen.map((f) => f.time * 1000), ahead, now, AHEAD, hours?.times ?? []);
  const src = { past: seen, drift, model, models: model ? line.frames.filter((f) => f.kind === 'model') : [], hours, hourly: line.frames.filter((f) => f.kind === 'hour'), split: line.split };
  const N = s.AROUND, [px, py] = s.pixelOf(lat, lon), left = Math.round(px) - WIDE / 2, top = Math.round(py) - WIDE / 2, fine = codes && laid(s.colour(s.rainValues(blank(N), N, { data: codes, w: N, h: N, ox: 0, oy: 0 }, 0, 0, N, LOOK), blank(N), LOOK.soft), N), mg = s.grid(lat, lon);
  const pics: string[] = []; for (const [i, t] of times.entries()) {
    if (!o.going()) return null; const [c, x] = canvas(WIDE);
    for (const p of s.partsAt(src, Math.max(t, i ? t : now))) { x.globalAlpha = p.alpha;
      if (p.rates) { const g = p.g ?? mg, [l, u] = s.tileOf(g.north, g.west, 7), [e, d] = s.tileOf(g.south, g.east, 7); x.drawImage(laid(s.fadeEdges(s.paint(blank(GRID), GRID, GRID, g, p.rates, p.snow), GRID, GRID), GRID), l * 256 - left, u * 256 - top, (e - l) * 256, (d - u) * 256); }
      else if (fine) x.drawImage(fine, (WIDE - N) / 2 + (p.dx ?? 0), (WIDE - N) / 2 + (p.dy ?? 0)); }
    const all = x.getImageData(0, 0, WIDE, WIDE); s.fadeEdges(all.data as Bytes, WIDE, WIDE, .1); x.putImageData(all, 0, 0); const key = `rain:${o.bank}:${i}`; await ask('native.pic', { key, jpeg: await text(c) }); pics.push(key);
  }
  const [north, west] = s.cornerOf(left / 256, top / 256, 7), [south, east] = s.cornerOf((left + WIDE) / 256, (top + WIDE) / 256, 7), blows = blowsOf(drift, lat);
  return { from: times[0] ?? now, box: { north, south, west, east }, pics, ...(blows === undefined ? {} : { blows }), said: s.rainSaid(codes, cover, lat, drift, o.miles) };
}
