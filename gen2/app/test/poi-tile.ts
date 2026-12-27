// A square of the map with places in it, as OpenFreeMap sends one: for tests of finding them, here and in a browser.
import { squareAt } from '../src/parts/map/tiles.ts';

export interface Place { lat: number; lon: number; class: string; subclass?: string; name?: string; en?: string }
const num = (n: number): number[] => { const out: number[] = []; for (n >>>= 0; n > 127; n >>>= 7) out.push(n & 127 | 128); out.push(n); return out; }, len = (f: number, b: ArrayLike<number>) => [...num(f << 3 | 2), ...num(b.length), ...Array.from(b)], int = (f: number, n: number) => [...num(f << 3), ...num(n)], text = (s: string) => Array.from(new TextEncoder().encode(s)), zig = (n: number) => num(n << 1 ^ n >> 31);
/** `over`: also those just outside it, which a real one can have too. */
export function poiTile(square: string, all: readonly Place[], over = false): Uint8Array {
  const [z, x, y] = square.split('/').map(Number) as [number, number, number], keys = ['class', 'subclass', 'name', 'name:en', 'rank'], values: (string | number)[] = [7], features: number[][] = [], v = (s: string) => { const i = values.indexOf(s); return i < 0 ? values.push(s) - 1 : i; };
  for (const p of all) { const [px, py] = squareAt(p.lat, p.lon, z), X = Math.round((px - x) * 4096), Y = Math.round((py - y) * 4096), m = over ? 64 : 0; if (X < -m || Y < -m || X >= 4096 + m || Y >= 4096 + m) continue;
    features.push([...len(2, [0, v(p.class), ...(p.subclass ? [1, v(p.subclass)] : []), ...(p.name ? [2, v(p.name)] : []), ...(p.en ? [3, v(p.en)] : []), 4, 0].flatMap(num)), ...int(3, 1), ...len(4, [9, ...zig(X), ...zig(Y)])]); }
  // (between two layers it isn't for, one of them with every kind of value)
  const other = (name: string) => len(3, [...int(15, 2), ...len(1, text(name)), ...len(2, [...len(2, [0, 0]), ...int(3, 2), ...len(4, [9, 2, 2, 10, 4, 4])]), ...len(3, text('ref')), ...len(4, [13, 0, 0, 128, 63]), ...len(4, [17, 0, 0, 0, 0, 0, 0, 240, 63]), ...len(4, int(7, 1)), ...int(5, 4096)]);
  return Uint8Array.from([...other('water'), ...(features.length ? len(3, [...int(15, 2), ...len(1, text('poi')), ...features.flatMap((f) => len(2, f)), ...keys.flatMap((k) => len(3, text(k))), ...values.flatMap((x) => len(4, typeof x === 'string' ? len(1, text(x)) : int(4, x))), ...int(5, 4096)]) : []), ...other('building')]);
}
