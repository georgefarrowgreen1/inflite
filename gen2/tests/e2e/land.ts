// A made-up country for maps in tests: a moor with two villages, a river, a wood and some roads, the same wherever it's looked at from and answered as
// OpenFreeMap answers. No test ever asks for the real one. `await land(page)` answers for it, and says what was asked for:
//   const l = await land(page); … l.tiles, l.stop() and l.go() for a map that isn't to be had
import { existsSync, readFileSync } from 'node:fs'; import { join, resolve } from 'node:path'; import type { BrowserContext, Page } from 'playwright';

type P = [lat: number, lon: number]; type Kind = 'Point' | 'Line' | 'Area'; interface Thing { layer: string; kind: Kind; at: P[]; tags: Record<string, string | number>; from?: number }
const wave = (from: P, to: P, bend: number, n = 24): P[] => Array.from({ length: n + 1 }, (_, i) => { const f = i / n, s = Math.sin(f * Math.PI * 2) * bend; return [from[0] + (to[0] - from[0]) * f + s, from[1] + (to[1] - from[1]) * f]; }), blob = ([lat, lon]: P, r: number, k = 0): P[] => Array.from({ length: 28 }, (_, i) => { const t = i / 28 * 2 * Math.PI, q = r * (1 + .18 * Math.sin(3 * t + k) + .1 * Math.sin(5 * t)); return [lat + q * .58 * Math.sin(t), lon + q * Math.cos(t)]; });
export const VILLAGES: Record<string, P> = { Fenwick: [54.416, -.868], 'Harlow Green': [54.386, -.945], 'Long Wood': [54.43, -.95] };
const THINGS: Thing[] = [
  { layer: 'landcover', kind: 'Area', at: blob([54.43, -.95], .035), tags: { class: 'wood' } }, { layer: 'landcover', kind: 'Area', at: blob([54.372, -.84], .05, 2), tags: { class: 'grass' } }, { layer: 'park', kind: 'Area', at: blob([54.37, -.88], .03, 1), tags: { class: 'national_park' } }, { layer: 'water', kind: 'Area', at: blob([54.445, -.86], .012, 2), tags: { class: 'lake' } },
  ...Object.values(VILLAGES).slice(0, 2).map((v, i): Thing => ({ layer: 'landuse', kind: 'Area', at: blob(v, .011, i), tags: { class: 'residential' } })), { layer: 'waterway', kind: 'Line', at: wave([54.36, -1.05], [54.4, -.7], .008), tags: { class: 'river' } },
  { layer: 'transportation', kind: 'Line', at: wave([54.35, -.86], [54.47, -.88], .006), tags: { class: 'primary' } }, { layer: 'transportation', kind: 'Line', at: wave([54.385, -1.06], [54.42, -.72], .006), tags: { class: 'secondary' } }, { layer: 'transportation', kind: 'Line', at: wave([54.46, -1.02], [54.37, -.76], .005), tags: { class: 'tertiary' } }, { layer: 'transportation', kind: 'Line', at: wave([54.44, -1.03], [54.36, -.93], .004), tags: { class: 'minor' }, from: 11 }, { layer: 'transportation', kind: 'Line', at: wave([54.41, -.96], [54.45, -.83], -.005), tags: { class: 'minor' }, from: 11 },
  { layer: 'transportation', kind: 'Line', at: wave([54.4, -.93], [54.38, -.82], .003), tags: { class: 'track' }, from: 13 }, ...Object.entries(VILLAGES).map(([name, v], i): Thing => ({ layer: 'place', kind: 'Point', at: [v], tags: { class: 'village', name, rank: i + 1 } })), { layer: 'place', kind: 'Point', at: [[54.41, -.79]], tags: { class: 'town', name: 'Brackley Moor', rank: 9 } },
];

/* ---- a vector tile, by hand ---- */
const num = (n: number): number[] => { const out: number[] = []; for (n = n >>> 0; n > 127; n >>>= 7) out.push(n & 127 | 128); out.push(n); return out; }, zig = (n: number) => num(n << 1 ^ n >> 31), len = (field: number, b: ArrayLike<number>) => [...num(field << 3 | 2), ...num(b.length), ...Array.from(b)], int = (field: number, n: number) => [...num(field << 3), ...num(n)], text = (s: string) => Array.from(new TextEncoder().encode(s));
type XY = [number, number]; const SIDE = 4096, OVER = 128, LOW = -OVER, HIGH = SIDE + OVER;
const cut = (pts: XY[], closed: boolean): XY[][] => {
  // (what's far outside a tile is more than the engine can count to, so each is cut to the tile and a little over: areas side by side, lines into runs)
  if (closed) { let all = pts; for (const [i, edge, more] of [[0, LOW, true], [0, HIGH, false], [1, LOW, true], [1, HIGH, false]] as const) { const inside = (p: XY) => more ? p[i] >= edge : p[i] <= edge, next: XY[] = []; all.forEach((b, k) => { const a = all.at(k - 1)!; if (inside(a) !== inside(b)) { const f = (edge - a[i]) / (b[i] - a[i]); next.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); } if (inside(b)) next.push(b); }); all = next; } return all.length > 2 ? [all] : []; }
  const runs: XY[][] = []; let run: XY[] = []; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1]!, pts[i]!]; let t0 = 0, t1 = 1; const d = [b[0] - a[0], b[1] - a[1]]; for (const [p, q] of [[-d[0]!, a[0] - LOW], [d[0]!, HIGH - a[0]], [-d[1]!, a[1] - LOW], [d[1]!, HIGH - a[1]]] as XY[]) { if (!p) { if (q < 0) t0 = 2; } else if (p < 0) t0 = Math.max(t0, q / p); else t1 = Math.min(t1, q / p); } if (t0 > t1) { if (run.length > 1) runs.push(run); run = []; continue; } const on = (t: number): XY => [a[0] + d[0]! * t, a[1] + d[1]! * t]; if (!run.length) run.push(on(t0)); run.push(on(t1)); if (t1 < 1) { runs.push(run); run = []; } } if (run.length > 1) runs.push(run); return runs;
};
export function tile(z: number, x: number, y: number): Buffer {
  const at = ([lat, lon]: P): XY => [((lon + 180) / 360 * 2 ** z - x) * SIDE, ((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z - y) * SIDE], layers = new Map<string, { keys: string[]; values: (string | number)[]; features: number[][] }>();
  for (const t of THINGS) {
    if (z < (t.from ?? 0)) continue; const pts = t.at.map(at), parts = t.kind === 'Point' ? pts[0]!.every((n) => n >= 0 && n < SIDE) ? [pts] : [] : cut(pts, t.kind === 'Area'); if (!parts.length) continue; let l = layers.get(t.layer); if (!l) layers.set(t.layer, l = { keys: [], values: [], features: [] });
    const tags = Object.entries(t.tags).flatMap(([k, v]) => { let a = l.keys.indexOf(k), b = l.values.indexOf(v); if (a < 0) a = l.keys.push(k) - 1; if (b < 0) b = l.values.push(v) - 1; return [...num(a), ...num(b)]; }), geometry: number[] = []; let cx = 0, cy = 0; const go = (p: XY) => { const X = Math.round(p[0]), Y = Math.round(p[1]); geometry.push(...zig(X - cx), ...zig(Y - cy)); cx = X; cy = Y; };
    for (const part of parts) { const turned = t.kind === 'Area' && part.reduce((n, p, i) => { const q = part[(i + 1) % part.length]!; return n + p[0] * q[1] - q[0] * p[1]; }, 0) < 0 ? [...part].reverse() : part; geometry.push(...num(1 | 1 << 3)); go(turned[0]!); if (turned.length > 1) { geometry.push(...num(2 | turned.length - 1 << 3)); turned.slice(1).forEach(go); } if (t.kind === 'Area') geometry.push(...num(7 | 1 << 3)); }
    l.features.push([...len(2, tags), ...int(3, { Point: 1, Line: 2, Area: 3 }[t.kind]), ...len(4, geometry)]);
  }
  return Buffer.from([...layers].flatMap(([name, l]) => len(3, [...int(15, 2), ...len(1, text(name)), ...l.features.flatMap((f) => len(2, f)), ...l.keys.flatMap((k) => len(3, text(k))), ...l.values.flatMap((v) => len(4, typeof v === 'string' ? len(1, text(v)) : int(5, v))), ...int(5, SIDE)])));
}

/* ---- answering for it ---- */
const OUT = 'https://tiles.openfreemap.org';
export interface Pretend { /** every tile asked for, as 'z/x/y' */ tiles: string[]; lists: number; /** from now on nothing comes, or it does again, or it never answers */ stop(): void; go(): void; hang(): void; /** the tiles move to another address, as they do each week */ move(): void }
export async function land(on: Page | BrowserContext): Promise<Pretend> {
  let how: 'go' | 'stop' | 'hang' = 'go', week = 1; const said: Pretend = { tiles: [], lists: 0, stop: () => { how = 'stop'; }, go: () => { how = 'go'; }, hang: () => { how = 'hang'; }, move: () => { week++; } }, open = { 'access-control-allow-origin': '*' };
  await on.route(`${OUT}/**`, async (r) => {
    if (how === 'hang') return; if (how === 'stop') return r.abort('internetdisconnected'); const path = decodeURI(new URL(r.request().url()).pathname); if (path === '/planet') { said.lists++; return r.fulfill({ json: { tiles: [`${OUT}/planet/week${week}/{z}/{x}/{y}.pbf`] }, headers: open }); }
    const t = /^\/planet\/week(\d+)\/(\d+)\/(\d+)\/(\d+)\.pbf$/.exec(path); if (!t || Number(t[1]) !== week) return r.fulfill({ status: 404, headers: open }); const [z, x, y] = t.slice(2).map(Number) as [number, number, number]; said.tiles.push(`${z}/${x}/${y}`); return r.fulfill({ body: tile(z, x, y), contentType: 'application/x-protobuf', headers: open });
  });
  return said;
}
/** What draws a map, as files on this machine: this repository's copy once it has one, else the first generation's. Null where there's neither. */
export function engineFiles(): ((name: string) => Buffer | null) | null {
  const dir = [resolve(import.meta.dirname, '../../packages/radar/src/vendor'), join(process.env.GF_ROOT ?? resolve(import.meta.dirname, '../../../../georgefarrowgreen'), 'weather/vendor')].find((d) => existsSync(join(d, 'maplibre-gl.mjs'))); return dir ? (name) => /^[\w-]+\.(mjs|css)$/.test(name) && existsSync(join(dir, name)) ? readFileSync(join(dir, name)) : null : null;
}
