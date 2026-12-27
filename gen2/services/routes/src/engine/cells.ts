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
export const SHUT = 1, REVERSED = 2, ROUNDABOUT = 4, LINK = 8, /** put on here, and not in the file */ BANS = 128;
const HEAD = 32, MAGIC = 0x4d525249, NODE = 19, NODES = (1 << NODE) - 1;

export interface Cell { id: number; nodes: number; roads: number; lon: Int32Array; lat: Int32Array; first: Uint32Array; to: Uint32Array; cm: Uint32Array; geo: Uint32Array; bans: Uint32Array; high: Int16Array; kind: Uint16Array; up: Uint16Array; down: Uint16Array; lights: Uint8Array; twin: Uint8Array; leave: Uint8Array; arrive: Uint8Array; flags: Uint8Array; lines: Uint8Array; bytes: number;
  /** On one that's been cut down (`prune`): the number each road had, and what each junction and road that it had is now, or -1. */
  was?: Uint32Array; now?: { node: Int32Array; road: Int32Array; first: Uint32Array } }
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
  #load: (name: string) => Promise<ArrayBuffer | null>; #most: number; #had = new Map<number, Cell | null>(); #bytes = 0; #kinds: string[] | undefined;
  constructor(load: (name: string) => Promise<ArrayBuffer | null>, most = 12e6) { this.#load = load; this.#most = most; }
  /** What each kind of road is, in the map's own words. */
  // (what's kept is the answer and never the asking: another request's may end with that request, and then nobody would be told)
  async kinds(): Promise<string[]> { if (this.#kinds) return this.#kinds; const b = await this.#load('kinds.json'); if (!b) throw new WrongMap('there’s no map here'); return this.#kinds = JSON.parse(new TextDecoder().decode(b)) as string[]; }
  async #cell(id: number): Promise<Cell | null> {
    const had = this.#had.get(id); if (had !== undefined) { this.#had.delete(id); this.#had.set(id, had); return had; } const b = await this.#load(`${id}.bin`), c = b && readCell(b); if (this.#had.has(id)) return c;
    this.#had.set(id, c); this.#bytes += c?.bytes ?? 0; for (const [old, x] of this.#had) { if (this.#bytes <= this.#most) break; this.#had.delete(old); this.#bytes -= x?.bytes ?? 0; } return c;
  }
  /** Each of these squares made into something, in order. The square itself is let go of, as all of them at once can be more than there's room for. */
  async each<T>(ids: number[], make: (c: Cell) => T): Promise<T[]> {
    const got = new Array<T | undefined>(ids.length); let i = 0; await Promise.all(Array.from({ length: Math.min(4, ids.length) }, async () => { while (i < ids.length) { const at = i++, c = await this.#cell(ids[at]!); if (c) got[at] = make(c); } })); return got.filter((x): x is T => x !== undefined);
  }
  /** Lets go of every square, to make room. */
  forget() { this.#had.clear(); this.#bytes = 0; }
  cells(ids: number[]): Promise<Cell[]> { return this.each(ids, (c) => c); }
}

/** A square with only what can be part of a way through it: no road this rider can't use, none that goes nowhere, and no junction that isn't `near`. `ids`: the squares there'll be. `keep`: junctions that may be where a way ends. */
export function prune(c: Cell, closed: (kind: number) => boolean, ids: Set<number>, keep: Set<number> | undefined, near: (lon: number, lat: number) => boolean): Cell {
  const { nodes: n, roads: m } = c, on = new Uint8Array(n), left = new Int32Array(n), node = new Int32Array(n).fill(-1), road = new Int32Array(m).fill(-1), stay = (i: number) => !!keep?.has(i), goes = (j: number) => { const t = c.to[j]!, sq = t >>> NODE; return sq === c.id ? on[t & NODES] === 1 : ids.has(sq); };
  for (let i = 0; i < n; i++) if (near(c.lon[i]! / 1e6, c.lat[i]! / 1e6) || stay(i)) on[i] = 1; const ends: number[] = [];
  for (let i = 0; i < n; i++) { if (!on[i]) continue; let k = 0; for (let j = c.first[i]!; j < c.first[i + 1]!; j++) if (!closed(c.kind[j]!) && goes(j)) k++; left[i] = k; if (k < 2 && !stay(i)) ends.push(i); }
  while (ends.length) { const i = ends.pop()!; if (!on[i]) continue; on[i] = 0; for (let j = c.first[i]!; j < c.first[i + 1]!; j++) { const t = c.to[j]!, k = t & NODES; if (closed(c.kind[j]!) || t >>> NODE !== c.id || !on[k]) continue; if (--left[k]! < 2 && !stay(k)) ends.push(k); } }
  let a = 0, b = 0; for (let i = 0; i < n; i++) { if (!on[i]) continue; node[i] = a++; for (let j = c.first[i]!; j < c.first[i + 1]!; j++) if (!closed(c.kind[j]!) && goes(j)) road[j] = b++; }
  const cut = <T extends { length: number; [i: number]: number }>(from: T, map: Int32Array, to: T): T => { for (let i = 0; i < map.length; i++) { const k = map[i]!; if (k >= 0) to[k] = from[i]!; } return to; }, first = new Uint32Array(a + 1), was = new Uint32Array(b), bans: number[] = [];
  let at = 0; for (let i = 0; i < n; i++) { if (node[i]! < 0) continue; first[node[i]!] = at; for (let j = c.first[i]!; j < c.first[i + 1]!; j++) if (road[j]! >= 0) { was[at++] = j; } } first[a] = b;
  for (let i = 0; i < c.bans.length; i += 2) { const x = road[c.bans[i]!]!, y = road[c.bans[i + 1]!]!; if (x >= 0 && y >= 0) bans.push(x, y); }
  return { id: c.id, nodes: a, roads: b, lon: cut(c.lon, node, new Int32Array(a)), lat: cut(c.lat, node, new Int32Array(a)), high: cut(c.high, node, new Int16Array(a)), lights: cut(c.lights, node, new Uint8Array(a)), first, to: cut(c.to, road, new Uint32Array(b)), cm: cut(c.cm, road, new Uint32Array(b)), kind: cut(c.kind, road, new Uint16Array(b)), up: cut(c.up, road, new Uint16Array(b)), down: cut(c.down, road, new Uint16Array(b)),
    twin: cut(c.twin, road, new Uint8Array(b)), leave: cut(c.leave, road, new Uint8Array(b)), arrive: cut(c.arrive, road, new Uint8Array(b)), flags: cut(c.flags, road, new Uint8Array(b)), geo: NONE, lines: new Uint8Array(0), bans: Uint32Array.from(bans), bytes: 0, was, now: { node, road, first: c.first.slice() } };
}
const NONE = new Uint32Array(0);

/** Some squares as one map. Junctions and roads are numbered through all of it; a road that leaves it goes to -1. */
export interface Roads {
  cells: Cell[]; nodeAt: Int32Array; roadAt: Int32Array; nodes: number; roads: number;
  lon: Int32Array; lat: Int32Array; first: Int32Array; lights: Uint8Array;
  to: Int32Array; twin: Int32Array; metres: Float32Array; kind: Uint16Array; up: Uint16Array; down: Uint16Array; leave: Uint8Array; arrive: Uint8Array; flags: Uint8Array;
  /** Turns that aren't allowed, in order: the way back along the road that was come by (which has BANS among its flags) times 256, and how much further on in the list the one that can't be taken is, plus 128. (`banned`) */
  bans: Int32Array; high: Int16Array;
  /** Of a map that's been cut down, what's been fetched since of the roads that are to be drawn (`look`): their lines, and every road there is at the junctions they go to. */
  drawn?: { lines: Map<number, Int32Array>; forks: Map<number, Fork[]> };
}
/** Whether `onto` can't be taken after a road, by the way back along it. */
export function banned(r: Roads, by: number, onto: number): boolean {
  if (by < 0 || !(r.flags[by]! & BANS)) return false; const want = by * 256 + (onto - by) + 128, { bans } = r; let lo = 0, hi = bans.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (bans[mid]! < want) lo = mid + 1; else hi = mid; } return bans[lo] === want;
}
export interface Fork { road: number; kind: number; leave: number }
export function join(cells: Cell[]): Roads {
  const nodeAt = new Int32Array(cells.length + 1), roadAt = new Int32Array(cells.length + 1), where = new Map(cells.map((c, i) => [c.id, i])); for (const [i, c] of cells.entries()) { nodeAt[i + 1] = nodeAt[i]! + c.nodes; roadAt[i + 1] = roadAt[i]! + c.roads; }
  const n = nodeAt[cells.length]!, m = roadAt[cells.length]!;
  // (one thing at a time, and a square that was cut down for this lets go of each as it's taken: both whole at once is more than there may be room for)
  const all = <T extends Int32Array | Int16Array | Uint16Array | Uint8Array>(to: T, at: Int32Array, name: 'lon' | 'lat' | 'high' | 'lights' | 'kind' | 'up' | 'down' | 'leave' | 'arrive' | 'flags'): T => { for (const [i, c] of cells.entries()) { to.set(c[name], at[i]!); if (c.was) (c[name] as unknown) = NONE; } return to; };
  const r: Roads = { cells, nodeAt, roadAt, nodes: n, roads: m, lon: all(new Int32Array(n), nodeAt, 'lon'), lat: all(new Int32Array(n), nodeAt, 'lat'), lights: all(new Uint8Array(n), nodeAt, 'lights'), high: all(new Int16Array(n), nodeAt, 'high'), kind: all(new Uint16Array(m), roadAt, 'kind'), up: all(new Uint16Array(m), roadAt, 'up'), down: all(new Uint16Array(m), roadAt, 'down'),
    leave: all(new Uint8Array(m), roadAt, 'leave'), arrive: all(new Uint8Array(m), roadAt, 'arrive'), flags: all(new Uint8Array(m), roadAt, 'flags'), first: new Int32Array(n + 1), to: new Int32Array(m), twin: new Int32Array(m), metres: new Float32Array(m), bans: new Int32Array(cells.reduce((s, c) => s + c.bans.length / 2, 0)) }; let ban = 0;
  for (const [i, c] of cells.entries()) {
    const a = nodeAt[i]!, b = roadAt[i]!; for (let j = 0; j < c.nodes; j++) r.first[a + j] = b + c.first[j]!;
    let id = -1, cell = -1; for (let j = 0; j < c.roads; j++) { const t = c.to[j]!, sq = t >>> NODE; if (sq !== id) { id = sq; cell = where.get(sq) ?? -1; } r.metres[b + j] = c.cm[j]! / 100; if (cell < 0) { r.to[b + j] = r.twin[b + j] = -1; continue; } const k = t & NODES, there = cells[cell]!, { now } = there;
      if (!now) { r.to[b + j] = nodeAt[cell]! + k; r.twin[b + j] = roadAt[cell]! + there.first[k]! + c.twin[j]!; continue; } const node = now.node[k]!, back = node < 0 ? -1 : now.road[now.first[k]! + c.twin[j]!]!; r.to[b + j] = back < 0 ? -1 : nodeAt[cell]! + node; r.twin[b + j] = back < 0 ? -1 : roadAt[cell]! + back; }
    for (let j = 0; j < c.bans.length; j += 2) { const by = b + c.bans[j]!; r.flags[by]! |= BANS; r.bans[ban++] = by * 256 + (c.bans[j + 1]! - c.bans[j]!) + 128; } if (c.was) c.to = c.cm = c.bans = NONE;
  }
  r.first[n] = m; r.bans.sort(); if (cells.some((c) => c.was)) r.cells = cells.map((c) => ({ id: c.id, was: c.was }) as Cell); return r;
}
/** Which road of which square one of a joined map's is, by the square's own number for it. */
export function homeOf(r: Roads, road: number): { cell: number; id: number; road: number } { const cell = cellOf(r.roadAt, road), c = r.cells[cell]!, k = road - r.roadAt[cell]!; return { cell, id: c.id, road: c.was ? c.was[k]! : k }; }
/** …and the other way: -1 if it isn't on it. */
export function roadFrom(r: Roads, id: number, road: number): number { const i = r.cells.findIndex((c) => c.id === id); if (i < 0) return -1; const { was } = r.cells[i]!; if (!was) return r.roadAt[i]! + road; let lo = 0, hi = was.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (was[mid]! < road) lo = mid + 1; else hi = mid; } return was[lo] === road ? r.roadAt[i]! + lo : -1; }
const cellOf = (at: Int32Array, i: number) => { let lo = 0, hi = at.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (at[mid]! <= i) lo = mid; else hi = mid; } return lo; };
/** The junction a road sets off from. (which is where the way back along it goes, when that's on the map too) */
export function fromOf(r: Roads, road: number): number { const t = r.twin[road]!; if (t >= 0) return r.to[t]!; let lo = 0, hi = r.nodes; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (r.first[mid]! <= road) lo = mid; else hi = mid; } return lo; }
export const heightAt = (r: Roads, node: number) => r.high[node]! / 10;

/** A road's line, from the junction it sets off from to the one it goes to: lon and lat in millionths, and tenths of a metre up. */
export function lineOf(r: Roads, road: number): Int32Array {
  const had = r.drawn?.lines.get(road); if (had) return had; const i = cellOf(r.roadAt, road); return readLine(r.cells[i]!, road - r.roadAt[i]!, r, road);
}
/** `k`: which of the square's roads it is. */
function readLine(c: Cell, k: number, r: Roads, road: number): Int32Array {
  const a = fromOf(r, road), b = r.to[road]!; let at = c.geo[k]!; const lines = c.lines;
  const next = () => { let v = 0, s = 0, x; do { x = lines[at++]!; v |= (x & 127) << s; s += 7; } while (x & 128); return (v >>> 1) ^ -(v & 1); }, n = next(), out = new Int32Array((n + 2) * 3), back = (r.flags[road]! & REVERSED) !== 0, [p, q] = back ? [b, a] : [a, b];
  const put = (k: number, node: number) => { out[k * 3] = r.lon[node]!; out[k * 3 + 1] = r.lat[node]!; out[k * 3 + 2] = r.high[node]!; }; put(0, p); for (let k = 1; k <= n; k++) for (let j = 0; j < 3; j++) out[k * 3 + j] = out[(k - 1) * 3 + j]! + next(); put(n + 1, q);
  if (back) for (let x = 0, y = n + 1; x < y; x++, y--) for (let j = 0; j < 3; j++) { const t = out[x * 3 + j]!; out[x * 3 + j] = out[y * 3 + j]!; out[y * 3 + j] = t; } return out;
}
/** Fetches what's needed to draw some roads of a map that's been cut down. */
export async function look(atlas: Atlas, r: Roads, roads: Iterable<number>): Promise<void> {
  if (!r.cells.some((c) => c.was)) return; const drawn = r.drawn ??= { lines: new Map(), forks: new Map() }, want = new Map<number, { roads: [road: number, k: number][]; nodes: Set<number> }>(), of = (i: number) => { let w = want.get(i); if (!w) want.set(i, w = { roads: [], nodes: new Set() }); return w; };
  for (const road of new Set(roads)) { if (drawn.lines.has(road)) continue; const { cell, road: k } = homeOf(r, road); of(cell).roads.push([road, k]); const node = r.to[road]!; if (!drawn.forks.has(node)) of(cellOf(r.nodeAt, node)).nodes.add(node); }
  const at = new Map([...want].map(([i, w]) => [r.cells[i]!.id, w])); await atlas.each([...at.keys()], (c) => {
    const w = at.get(c.id)!; for (const [road, k] of w.roads) drawn.lines.set(road, readLine(c, k, r, road));
    // (the square's own number for a junction is had from any road out of it)
    for (const node of w.nodes) { const { road: k } = homeOf(r, r.first[node]!); let lo = 0, hi = c.nodes; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (c.first[mid]! <= k) lo = mid; else hi = mid; } drawn.forks.set(node, Array.from({ length: c.first[lo + 1]! - c.first[lo]! }, (_, j) => { const road = c.first[lo]! + j; return { road, kind: c.kind[road]!, leave: c.leave[road]! }; })); }
  });
}
