// InFlite's road map of the UK, a square at a time, and any number of squares joined into one to search. ../../map makes it, from OpenStreetMap's.
//
// A square's file is 32-bit words at the front, then arrays, each beginning on a whole word, all little-endian:
//   'IRRM', version, its number, junctions, roads out, bytes of lines, words of bans, 0
//   for each junction:  lon, lat (millionths of a degree), where its roads out begin (and one more, where they all end)
//   for each road out:  the junction it goes to (the square, then 19 bits of which), centimetres, where its line is
//   the bans: pairs of roads out of one junction. The first is the way back along the road that was come by, and the second may not be taken after it.
//   for each junction:  how high, in tenths of a metre
//   for each road out:  its kind (kinds.json), then what it climbs and what it falls, in tenths of a metre
//   for each junction:  whether there are lights
//   for each road out:  which of the other junction's roads is the same one the other way; the way it sets off and the way it arrives (256 to a turn); and FLAGS
//   the lines: how many points between the ends, then for each the step from the one before in lon, lat and height, as signed varints
// A road in both directions is two roads out, one from each end, that share a line.
export const WEST = -9, SOUTH = 49.5, WIDE = .25, HIGH = .125, ACROSS = 46, UP = 96, VERSION = 1;
export const SHUT = 1, REVERSED = 2, ROUNDABOUT = 4, LINK = 8;
const HEAD = 32, MAGIC = 0x4d525249, NODE = 19, NODES = (1 << NODE) - 1;

export interface Cell { id: number; nodes: number; roads: number; lon: Int32Array; lat: Int32Array; first: Uint32Array; to: Uint32Array; cm: Uint32Array; geo: Uint32Array; bans: Uint32Array; high: Int16Array; kind: Uint16Array; up: Uint16Array; down: Uint16Array; lights: Uint8Array; twin: Uint8Array; leave: Uint8Array; arrive: Uint8Array; flags: Uint8Array; lines: Uint8Array; bytes: number }
export class WrongMap extends Error { constructor(say: string) { super(say); this.name = 'WrongMap'; } }
export function readCell(b: ArrayBuffer): Cell {
  const [magic, version, id, nodes, roads, lines, bans] = b.byteLength >= HEAD ? new Uint32Array(b, 0, 8) : []; if (magic !== MAGIC || version !== VERSION) throw new WrongMap('that isn’t a square of this map');
  let at = HEAD; const take = <T>(make: new (b: ArrayBuffer, at: number, n: number) => T, n: number, size: number): T => { const x = new make(b, at, n); at += Math.ceil(n * size / 4) * 4; return x; };
  const n = nodes!, m = roads!, cell: Cell = { id: id!, nodes: n, roads: m, lon: take(Int32Array, n, 4), lat: take(Int32Array, n, 4), first: take(Uint32Array, n + 1, 4), to: take(Uint32Array, m, 4), cm: take(Uint32Array, m, 4), geo: take(Uint32Array, m, 4), bans: take(Uint32Array, bans!, 4),
    high: take(Int16Array, n, 2), kind: take(Uint16Array, m, 2), up: take(Uint16Array, m, 2), down: take(Uint16Array, m, 2), lights: take(Uint8Array, n, 1), twin: take(Uint8Array, m, 1), leave: take(Uint8Array, m, 1), arrive: take(Uint8Array, m, 1), flags: take(Uint8Array, m, 1), lines: take(Uint8Array, lines!, 1), bytes: b.byteLength };
  if (at !== b.byteLength) throw new WrongMap('that square of the map isn’t whole'); return cell;
}

export interface Box { west: number; south: number; east: number; north: number }
export const cellAt = (lon: number, lat: number) => { const x = Math.floor((lon - WEST) / WIDE), y = Math.floor((lat - SOUTH) / HIGH); return x < 0 || y < 0 || x >= ACROSS || y >= UP ? -1 : y * ACROSS + x; };
/** Every square that a box touches. `near`: whether to have one, by the middle of it. */
export function cellsIn(b: Box, near: (lon: number, lat: number) => boolean = () => true): number[] {
  const out: number[] = [], x = (v: number) => Math.min(ACROSS - 1, Math.max(0, Math.floor((v - WEST) / WIDE))), y = (v: number) => Math.min(UP - 1, Math.max(0, Math.floor((v - SOUTH) / HIGH)));
  for (let j = y(b.south); j <= y(b.north); j++) for (let i = x(b.west); i <= x(b.east); i++) if (near(WEST + (i + .5) * WIDE, SOUTH + (j + .5) * HIGH)) out.push(j * ACROSS + i); return out;
}

/** The map, a square at a time, with those used last kept to hand. `load`: null where there's no such square, as in the sea. */
export class Atlas {
  #load: (name: string) => Promise<ArrayBuffer | null>; #most: number; #had = new Map<number, Cell | null>(); #bytes = 0; #kinds: Promise<string[]> | undefined;
  constructor(load: (name: string) => Promise<ArrayBuffer | null>, most = 36e6) { this.#load = load; this.#most = most; }
  /** What each kind of road is, in the map's own words. */
  kinds(): Promise<string[]> { return this.#kinds ??= this.#load('kinds.json').then((b) => { if (!b) throw new WrongMap('there’s no map here'); return JSON.parse(new TextDecoder().decode(b)) as string[]; }).catch((e) => { this.#kinds = undefined; throw e; }); }
  async cells(ids: number[]): Promise<Cell[]> {
    const got = new Map<number, Cell | null>(), want = ids.filter((id) => { const x = this.#had.get(id); if (x === undefined) return true; got.set(id, x); this.#had.delete(id); this.#had.set(id, x); return false; }); let i = 0;
    // (six at a time is what a Worker may have open)
    await Promise.all(Array.from({ length: Math.min(6, want.length) }, async () => { while (i < want.length) { const id = want[i++]!, b = await this.#load(`${id}.bin`), c = b && readCell(b); got.set(id, c); if (!this.#had.has(id)) { this.#had.set(id, c); this.#bytes += c?.bytes ?? 0; } } }));
    for (const [id, c] of this.#had) { if (this.#bytes <= this.#most) break; this.#had.delete(id); this.#bytes -= c?.bytes ?? 0; } return ids.flatMap((id) => got.get(id) ?? []);
  }
}

/** Some squares as one map. Junctions and roads are numbered through all of it; a road that leaves it goes to -1. */
export interface Roads {
  cells: Cell[]; nodeAt: Int32Array; roadAt: Int32Array; nodes: number; roads: number;
  lon: Int32Array; lat: Int32Array; first: Int32Array; lights: Uint8Array;
  to: Int32Array; twin: Int32Array; metres: Float32Array; kind: Uint16Array; up: Uint16Array; down: Uint16Array; leave: Uint8Array; arrive: Uint8Array; flags: Uint8Array;
  /** For a road, as the way back along it, those that may not be taken after it. */
  bans: Map<number, number[]>;
}
export function join(cells: Cell[]): Roads {
  const nodeAt = new Int32Array(cells.length + 1), roadAt = new Int32Array(cells.length + 1), where = new Map(cells.map((c, i) => [c.id, i])); for (const [i, c] of cells.entries()) { nodeAt[i + 1] = nodeAt[i]! + c.nodes; roadAt[i + 1] = roadAt[i]! + c.roads; }
  const n = nodeAt[cells.length]!, m = roadAt[cells.length]!, r: Roads = { cells, nodeAt, roadAt, nodes: n, roads: m, lon: new Int32Array(n), lat: new Int32Array(n), first: new Int32Array(n + 1), lights: new Uint8Array(n), to: new Int32Array(m), twin: new Int32Array(m), metres: new Float32Array(m), kind: new Uint16Array(m), up: new Uint16Array(m), down: new Uint16Array(m), leave: new Uint8Array(m), arrive: new Uint8Array(m), flags: new Uint8Array(m), bans: new Map() };
  for (const [i, c] of cells.entries()) {
    const a = nodeAt[i]!, b = roadAt[i]!; r.lon.set(c.lon, a); r.lat.set(c.lat, a); r.lights.set(c.lights, a); r.kind.set(c.kind, b); r.up.set(c.up, b); r.down.set(c.down, b); r.leave.set(c.leave, b); r.arrive.set(c.arrive, b); r.flags.set(c.flags, b);
    for (let j = 0; j < c.nodes; j++) r.first[a + j] = b + c.first[j]!;
    let id = -1, cell = -1; for (let j = 0; j < c.roads; j++) { const t = c.to[j]!, sq = t >>> NODE; if (sq !== id) { id = sq; cell = where.get(sq) ?? -1; } r.metres[b + j] = c.cm[j]! / 100; if (cell < 0) { r.to[b + j] = r.twin[b + j] = -1; continue; } const k = t & NODES; r.to[b + j] = nodeAt[cell]! + k; r.twin[b + j] = roadAt[cell]! + cells[cell]!.first[k]! + c.twin[j]!; }
    for (let j = 0; j < c.bans.length; j += 2) { const by = b + c.bans[j]!, had = r.bans.get(by); if (had) had.push(b + c.bans[j + 1]!); else r.bans.set(by, [b + c.bans[j + 1]!]); }
  }
  r.first[n] = m; return r;
}
const cellOf = (at: Int32Array, i: number) => { let lo = 0, hi = at.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (at[mid]! <= i) lo = mid; else hi = mid; } return lo; };
/** The junction a road sets off from. (which is where the way back along it goes, when that's on the map too) */
export function fromOf(r: Roads, road: number): number { const t = r.twin[road]!; if (t >= 0) return r.to[t]!; let lo = 0, hi = r.nodes; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (r.first[mid]! <= road) lo = mid; else hi = mid; } return lo; }
export const heightAt = (r: Roads, node: number) => { const i = cellOf(r.nodeAt, node); return r.cells[i]!.high[node - r.nodeAt[i]!]! / 10; };

/** A road's line, from the junction it sets off from to the one it goes to: lon and lat in millionths, and tenths of a metre up. */
export function lineOf(r: Roads, road: number): Int32Array {
  const i = cellOf(r.roadAt, road), c = r.cells[i]!, a = fromOf(r, road), b = r.to[road]!; let at = c.geo[road - r.roadAt[i]!]!; const lines = c.lines;
  const next = () => { let v = 0, s = 0, x; do { x = lines[at++]!; v |= (x & 127) << s; s += 7; } while (x & 128); return (v >>> 1) ^ -(v & 1); }, n = next(), out = new Int32Array((n + 2) * 3), back = (r.flags[road]! & REVERSED) !== 0, [p, q] = back ? [b, a] : [a, b];
  const put = (k: number, node: number) => { out[k * 3] = r.lon[node]!; out[k * 3 + 1] = r.lat[node]!; out[k * 3 + 2] = Math.round(heightAt(r, node) * 10); }; put(0, p); for (let k = 1; k <= n; k++) for (let j = 0; j < 3; j++) out[k * 3 + j] = out[(k - 1) * 3 + j]! + next(); put(n + 1, q);
  if (back) for (let x = 0, y = n + 1; x < y; x++, y--) for (let j = 0; j < 3; j++) { const t = out[x * 3 + j]!; out[x * 3 + j] = out[y * 3 + j]!; out[y * 3 + j] = t; } return out;
}
