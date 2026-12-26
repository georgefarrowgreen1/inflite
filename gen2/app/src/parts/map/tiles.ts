// Which squares of the map a line goes through: for what's kept of one on this device, and for what's looked for beside one. Pure.
import { apart, at as along, type Line } from '@inflite/fit/route/line.ts';

/** The closest there is. Nearer than this, the same squares are drawn larger. */
export const CLOSEST = 14;
/** Where a place is in the squares of zoom `z`, counted from the top left of the world. */
export const squareAt = (lat: number, lon: number, z = CLOSEST): [x: number, y: number] => [(lon + 180) / 360 * 2 ** z, (1 - Math.asinh(Math.tan(Math.max(-85, Math.min(85, lat)) * Math.PI / 180)) / Math.PI) / 2 * 2 ** z];
/** And back: [lat, lon]. */
export const placeAt = (x: number, y: number, z = CLOSEST): [lat: number, lon: number] => [Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) * 180 / Math.PI, x / 2 ** z * 360 - 180];

/** Every square within `metres` of it, as 'z/x/y', in the order it comes to them. */
export function squaresBy(line: Line, metres: number, z = CLOSEST): string[] {
  const out = new Set<string>(), n = 2 ** z, step = Math.max(100, metres / 2);
  const by = (lat: number, lon: number) => { const up = metres / 111_195, across = up / Math.max(.05, Math.cos(lat * Math.PI / 180)), [x0, y0] = squareAt(lat + up, lon - across, z), [x1, y1] = squareAt(lat - up, lon + across, z); for (let x = Math.floor(x0); x <= Math.floor(x1); x++) for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(n - 1, Math.floor(y1)); y++) out.add(`${z}/${(x % n + n) % n}/${y}`); };
  line.forEach((b, i) => { const a = line[i - 1]; if (a) { const far = apart(a, b); for (let m = step; m < far; m += step) by(...along([a, b], m, [0, far])); } by(...b); }); return [...out];
}
/** The squares they're each a quarter of, `up` times over. */
export const widerThan = (squares: readonly string[], up: number): string[] => [...new Set(squares.map((s) => { const [z, x, y] = s.split('/').map(Number) as [number, number, number]; return `${z - up}/${x >> up}/${y >> up}`; }))];
