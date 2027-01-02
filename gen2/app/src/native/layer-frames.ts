// The map's other layers as pictures, for the app to lay over its own map: one for each hour, from what the web's own map asks for and in its colours (packages/radar). As the rain's are (./rain-frames.ts), so that the app asks nobody for anything.
import { load } from '../load.ts'; import { ask } from '../native.ts'; import { base64 } from './small.ts'; import { HOURS, type Layer, type LayerDrawn, type LayerGrid } from './layer-paper.ts';

declare const INFLITE_RADAR: string;
type Stops = [number, [number, number, number]][];
interface Sums { paintField(buf: Uint8ClampedArray, w: number, h: number, g: LayerGrid, values: (number | null)[], stops: Stops, alpha: number): Uint8ClampedArray; fieldAt(times: number[], series: (number | null)[][], t: number): (number | null)[] | null }
interface Radar { layerOf(kind: Layer, lat: number, lon: number): Promise<{ g: LayerGrid; times: number[]; series: (number | null)[][]; dir?: (number | null)[][]; stops: Stops; alpha: number }> }
/** Each is smooth, so it's small, and the app makes it as large as the map. */
const WIDE = 120;
/** From this hour on. Null: it isn't wanted any more. It throws where the layer can't be had. */
export async function drawLayer(kind: Layer, { lat, lon }: { lat: number; lon: number }, from: number, o: { bank: number; going: () => boolean }): Promise<LayerDrawn | null> {
  const at = INFLITE_RADAR, [s, r] = await Promise.all([load(() => import(`${at}rainmap.js`) as Promise<Sums>), load(() => import(`${at}radar.js`) as Promise<Radar>)]), l = await r.layerOf(kind, lat, lon), pics: string[] = [], values: (number | null)[][] = [];
  if (!l.series?.some((x) => x.some((v) => v !== null))) throw new Error('None of it came');
  for (let i = 0; i < HOURS; i++) {
    if (!o.going()) return null; const t = from + i * 36e5; if (t > l.times.at(-1)!) break; const vals = s.fieldAt(l.times, l.series, t)!, c = new OffscreenCanvas(WIDE, WIDE), x = c.getContext('2d')!, px = x.createImageData(WIDE, WIDE);
    s.paintField(px.data, WIDE, WIDE, l.g, vals, l.stops, l.alpha); x.putImageData(px, 0, 0); const key = `rain:${o.bank}:${i}`; await ask('native.pic', { key, jpeg: base64(new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer())) }); pics.push(key); values.push(vals);
  }
  const dirs = l.dir && values.map((_, i) => { const t = from + i * 36e5, k = l.times.reduce((b, x, j) => Math.abs(x - t) < Math.abs(l.times[b]! - t) ? j : b, 0); return l.dir![k]!; });
  return { from, g: l.g, pics, values, stops: l.stops, ...(dirs ? { dirs } : {}) };
}
