// The radar where somebody is, for a notice of rain: RainViewer's newest pictures fetched and read here, by the sums the map
// does, so that the two say the same. Only its own two addresses are ever asked, whatever its list says, and it's told of a tile
// that's hundreds of kilometres across, never of a place.
import { decode, radarAt, type Codes, type Frames, type Radar } from '@inflite/radar/point.ts';
import type { Env } from '../env.ts';
import { HOUR } from '../views/when.ts';

/** What stands in for RainViewer and for its tiles, for tests. */
export type RadarEnv = Env & { RAINVIEWER_URL?: string };
/** Asks where it'll rain near a place in the next two hours; null with no radar to go on. */
export type Look = (spot: { lat: number; lon: number }) => Promise<Radar | null>;
const LIST = 'https://api.rainviewer.com', TILES = 'https://tilecache.rainviewer.com', SIDE = 512;
/** tiles one question may ask for; how long all of it is waited for, in ms (live gives core 20 seconds, and a warning mustn't be kept back by a slow radar); how many are remembered (a quarter of a megabyte each), and for how long where the radar sees, which hardly changes. A picture never does */
const MOST = 60, WAIT = 10e3, HELD = 48, COVER = 6 * HOUR;
const held = new Map<string, { at: number; codes: Codes }>();

/** One look at the radar, for as many places as there are: each tile is asked for once. */
export function radarFor(env: RadarEnv, now: number): Look {
  const test = env.RAINVIEWER_URL, tiles = new Map<string, Promise<Codes | null>>(); let asked = 0, frames: Promise<Frames | null> | undefined, by: AbortSignal | undefined;
  const get = (url: string) => fetch(url, { headers: { 'user-agent': 'inflite/2 (+https://inflite.ai)' }, signal: by ??= AbortSignal.timeout(WAIT) });
  const read = async (url: string, cover: boolean): Promise<Codes | null> => {
    if (asked >= MOST) return null; asked++;
    try { const r = await get(url); if (!r.ok) return null; const p = await readPng(new Uint8Array(await r.arrayBuffer())); return p?.width !== SIDE || p.height !== SIDE ? null : cover ? unseen(p.rgba) : decode(p.rgba) as Codes; } catch { return null; }
  };
  const tile = (url: string) => {
    let p = tiles.get(url); if (p) return p; const cover = url.includes('/v2/coverage/'), had = held.get(url);
    // (what stands in for it in a test changes as the test needs)
    if (!test && had && (!cover || Math.abs(now - had.at) < COVER)) p = Promise.resolve(had.codes);
    else p = read(url, cover).then((codes) => { if (codes && !test) { held.delete(url); held.set(url, { at: now, codes }); if (held.size > HELD) held.delete(held.keys().next().value!); } return codes; });
    tiles.set(url, p); return p;
  };
  return async ({ lat, lon }) => {
    frames ??= get(`${test ?? LIST}/public/weather-maps.json`).then(async (r) => r.ok ? trusted(await r.json(), test ?? TILES) : null).catch(() => null);
    try { const rv = await frames; return rv && await radarAt(lat, lon, rv, tile, now); } catch { return null; }
  };
}
/** Its pictures, each only a time and a path of the kind it has. Where they're fetched from isn't for the list to say. */
function trusted(j: unknown, host: string): Frames | null {
  const all = (j as Frames | null)?.radar?.past, past = (Array.isArray(all) ? all : []).filter((f) => Number.isFinite(f?.time) && typeof f.path === 'string' && /^\/v2\/radar\/[\w-]{1,64}$/.test(f.path)).slice(-13);
  return past.length ? { host, radar: { past } } : null;
}
/** Where the radar sees, from a picture of where it doesn't: 0 where it does. */
function unseen(rgba: Uint8Array): Codes { const out = new Uint8Array(rgba.length / 4); for (let i = 3, o = 0; i < rgba.length; i += 4, o++) out[o] = rgba[i] ? 1 : 0; return out; }

/* ---- a picture's pixels, with no canvas to draw it on ---- */
const SIGNED = [137, 80, 78, 71, 13, 10, 26, 10];
export interface Picture { width: number; height: number; rgba: Uint8Array }
/** A PNG as RainViewer's tiles are: 8 bits a channel, with or without alpha, not interlaced, and no bigger than `most` a side. Null for any other, or a broken one. */
export async function readPng(b: Uint8Array<ArrayBuffer>, most = SIDE): Promise<Picture | null> {
  if (b.length < 33 || SIGNED.some((v, i) => b[i] !== v)) return null; const view = new DataView(b.buffer, b.byteOffset, b.byteLength), data: Uint8Array<ArrayBuffer>[] = []; let w = 0, h = 0, deep = 0, type = 0, laced = 0;
  for (let i = 8; i + 12 <= b.length;) {
    const n = view.getUint32(i), kind = String.fromCharCode(...b.subarray(i + 4, i + 8)); if (i + 12 + n > b.length) return null;
    if (kind === 'IHDR') { w = view.getUint32(i + 8); h = view.getUint32(i + 12); deep = b[i + 16]!; type = b[i + 17]!; laced = b[i + 20]!; } else if (kind === 'IDAT') data.push(b.subarray(i + 8, i + 8 + n)); else if (kind === 'IEND') break;
    i += 12 + n;
  }
  const each = type === 6 ? 4 : type === 2 ? 3 : 0; if (!each || deep !== 8 || laced || !w || !h || w > most || h > most || !data.length) return null;
  const wide = w * each, raw = await inflate(data, h * (wide + 1)); if (!raw) return null; const rgba = new Uint8Array(w * h * 4).fill(255); let above = new Uint8Array(wide);
  for (let y = 0; y < h; y++) {
    // (each row is told by how it differs from the pixel before, the row above, or both)
    const how = raw[y * (wide + 1)]!, row = raw.slice(y * (wide + 1) + 1, (y + 1) * (wide + 1)); if (how > 4) return null;
    if (how) for (let x = 0; x < wide; x++) {
      const a = x >= each ? row[x - each]! : 0, up = above[x]!, c = x >= each ? above[x - each]! : 0, p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
      row[x] = row[x]! + (how === 1 ? a : how === 2 ? up : how === 3 ? (a + up) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? up : c);
    }
    if (each === 4) rgba.set(row, y * wide); else for (let x = 0; x < w; x++) rgba.set(row.subarray(x * 3, x * 3 + 3), (y * w + x) * 4); above = row;
  }
  return { width: w, height: h, rgba };
}
/** Exactly `size` bytes of it, or null. No more than that is ever unpacked, so a small file can't become a huge one. */
async function inflate(data: Uint8Array<ArrayBuffer>[], size: number): Promise<Uint8Array | null> {
  try {
    const from = new Blob(data).stream().pipeThrough(new DecompressionStream('deflate')).getReader(), out = new Uint8Array(size); let got = 0;
    for (;;) { const { done, value } = await from.read(); if (done) return null; out.set(value.subarray(0, size - got), got); got += value.length; if (got >= size) { from.cancel().catch(() => {}); return out; } }
  } catch { return null; }
}
