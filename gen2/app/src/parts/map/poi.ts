// Places to stop beside a route: cafés, water, a train home. They're in the map's own closest squares, so nobody else is asked where someone rides.
// A square is protobuf, and this reads the one layer of it that has them. What it's told is OpenStreetMap's: it has no opening times.
import { CallFailed } from '@inflite/client';
import { alongs, flat, keeping, type Point } from '@inflite/fit/route/line.ts';
import { words, type RouteWay, type Stop } from '@inflite/fit/route/route.ts';
import { placeAt, squaresBy } from './tiles.ts';

export type Kind = Exclude<Stop['kind'], 'other'>;
export interface Place { kind: Kind; label?: string; lat: number; lon: number }
/** `off`: metres from the route. */
export interface Found extends Place { at: number; off: number }

/** What it is, by OpenMapTiles' words for it. Whole words only: a bicycle's parking isn't a bicycle shop. */
function kindOf(is: string, sub: string): Kind | null {
  switch (is) {
    case 'cafe': case 'ice_cream': case 'bakery': return 'cafe'; case 'beer': return 'pub'; case 'bar': return sub === 'nightclub' ? null : 'pub'; case 'grocery': return sub === 'department_store' ? null : 'shop'; case 'shop': return ['convenience', 'newsagent', 'kiosk'].includes(sub) ? 'shop' : null;
    case 'drinking_water': return 'water'; case 'toilets': return 'toilet'; case 'bicycle': return sub === 'bicycle' ? 'bike' : null; case 'railway': return sub === 'station' || sub === 'halt' ? 'station' : null; default: return null;
  }
}
/** Those in one square, 'z/x/y'. Throws when it can't be read. */
export function placesIn(tile: Uint8Array, square: string): Place[] {
  const [z, x, y] = square.split('/').map(Number) as [number, number, number], text = new TextDecoder(), out: Place[] = []; let p = 0;
  const num = () => { let n = 0, by = 1, b: number; do { if (p >= tile.length) throw new Error('A square of the map ends too soon.'); b = tile[p++]!; n += (b & 127) * by; by *= 128; } while (b & 128); return n; }, till = () => { const end = num() + p; if (end > tile.length) throw new Error('A square of the map ends too soon.'); return end; }, said = () => { const end = till(); return text.decode(tile.subarray(p, p = end)); }, list = () => { const end = till(), all: number[] = []; while (p < end) all.push(num()); return all; };
  /** Each field up to `end`, given to `read` by its number. What it doesn't read is passed over. */
  const each = (end: number, read: (field: number) => boolean) => { while (p < end) { const key = num(), how = key & 7; if (read(Math.floor(key / 8))) continue; if (how === 0) num(); else if (how === 1) p += 8; else if (how === 2) p = till(); else if (how === 5) p += 4; else throw new Error('A square of the map can’t be read.'); } };
  each(tile.length, (f) => {
    if (f !== 3) return false; const end = till(), keys: string[] = [], values: string[] = [], features: { tags: number[]; at: number[] }[] = []; let name = '', side = 4096;
    each(end, (g) => {
      if (g === 1) { name = said(); if (name !== 'poi') p = end; return true; } if (g === 3) { keys.push(said()); return true; } if (g === 5) { side = num(); return true; }
      if (g === 4) { let v = ''; each(till(), (h) => { if (h !== 1) return false; v = said(); return true; }); values.push(v); return true; }
      if (g === 2) { const one = { tags: [] as number[], at: [] as number[] }; each(till(), (h) => { if (h === 2) one.tags = list(); else if (h === 4) one.at = list(); else return false; return true; }); features.push(one); return true; } return false;
    });
    if (name !== 'poi') return true;
    for (const { tags, at } of features) {
      const is = (key: string) => { for (let i = 0; i < tags.length; i += 2) if (keys[tags[i]!] === key) return values[tags[i + 1]!] ?? ''; return ''; }, kind = kindOf(is('class'), is('subclass')); if (!kind || at.length < 3) continue;
      // (one past the edge is in the next square as well)
      const [px, py] = [at[1]!, at[2]!].map((n) => n % 2 ? -(n + 1) / 2 : n / 2) as [number, number]; if (px < 0 || py < 0 || px >= side || py >= side) continue; const label = words(is('name:en') || is('name'), 100), [lat, lon] = placeAt(x + px / side, y + py / side, z); out.push({ kind, ...(label && { label }), lat: Number(lat.toFixed(6)), lon: Number(lon.toFixed(6)) });
    } return true;
  });
  return out;
}

const NEAR = 300, MOST = 160, AT_ONCE = 4, SAME = 60;
/** Every one within 300 m of a route, in the order they're come to. `missed`: some of the way wasn't looked at. `lost`: some of that was asked for and didn't come, so it's worth asking again. */
export async function placesBy(way: Pick<RouteWay, 'line' | 'distance'>, d: { piece(path: string): Promise<ArrayBuffer>; /** 0 to 1 */ told?(done: number): void; signal?: AbortSignal }): Promise<{ found: Found[]; missed: boolean; lost: boolean }> {
  const every = squaresBy(way.line, NEAR), by = Math.ceil(every.length / MOST), squares = every.filter((_, i) => i % by === 0), all: Place[] = []; let done = 0, read = 0, why: unknown;
  const next = squares.values(); await Promise.all(Array.from({ length: AT_ONCE }, async () => { for (const s of next) { d.signal?.throwIfAborted(); try { all.push(...placesIn(new Uint8Array(await d.piece(`/${s}`)), s)); read++; } catch (e) { const { status } = e as { status?: number }; if (status === 404 || status === 410) read++; else why = e; } d.signal?.throwIfAborted(); d.told?.(++done / squares.length); } }));
  if (squares.length && !read) throw why instanceof TypeError ? new CallFailed('offline', 'The map can’t be reached. Check your connection.') : new CallFailed('source_down', 'The map isn’t answering. Try again in a few minutes.');
  // (thinned by no more than 3 m, which is nothing here, or a long way through a city would take a while)
  const measured = alongs(way.line), k = way.distance / (measured.at(-1) || 1), keep = keeping(way.line, 3), line = keep.map((i) => way.line[i]!), along = keep.map((i) => measured[i]! * k), found: Found[] = [];
  for (const p of all) { const f = nearest(line, along, [p.lat, p.lon]); if (f.off <= NEAR) found.push({ ...p, at: Math.round(f.at), off: Math.round(f.off) }); }
  found.sort((a, b) => a.at - b.at || a.off - b.off); const once: Found[] = [];
  for (const f of found) if (!once.some((o) => { const [e, n] = flat([o.lat, o.lon], [f.lat, f.lon]); return o.kind === f.kind && (o.label ?? '').toLowerCase() === (f.label ?? '').toLowerCase() && Math.hypot(e, n) < SAME; })) once.push(f);
  return { found: once, missed: by > 1 || read < squares.length, lost: read < squares.length };
}
/** Where a line is nearest to a place: the first time it's by, if it comes by again. */
function nearest(line: Point[], along: number[], p: Point): { at: number; off: number } {
  let best = { at: 0, off: Infinity }; const deg = (NEAR * 1.5) / 111_195, wide = deg / Math.max(.05, Math.cos(p[0] * Math.PI / 180));
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!, b = line[i]!; if (Math.min(a[0], b[0]) > p[0] + deg || Math.max(a[0], b[0]) < p[0] - deg || Math.abs(a[1] - b[1]) < 1 && (Math.min(a[1], b[1]) > p[1] + wide || Math.max(a[1], b[1]) < p[1] - wide)) continue;
    const [x, y] = flat(p, a), [u, v] = flat(p, b), dx = u - x, dy = v - y, l = dx * dx + dy * dy, t = l ? Math.min(1, Math.max(0, -(x * dx + y * dy) / l)) : 0, off = Math.hypot(x + t * dx, y + t * dy); if (off < best.off - 20) best = { at: along[i - 1]! + (along[i]! - along[i - 1]!) * t, off }; else if (off < best.off && along[i - 1]! + (along[i]! - along[i - 1]!) * t - best.at < 500) best = { at: along[i - 1]! + (along[i]! - along[i - 1]!) * t, off };
  }
  return best;
}
