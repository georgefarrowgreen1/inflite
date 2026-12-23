// What the older Fitness leaves in a browser, made up: its own keys and shapes, for Maya and for Tom, who shares her computer.
import type { Box } from '../src/parts/fit/older.ts';

export const MAYA = 'u-maya', TOM = 'u-tom';
/** Midnight on a phone in Britain in winter: how it writes a day. */
export const midnight = (day: string) => Date.parse(`${day}T00:00:00Z`);
/** What it never sent, as it writes it: text, with the whole of what it had, whatever had changed. */
export const outbox = (id: string, parts: string[], data: Box['data'], at = '2026-12-20T18:00:00Z', base: string[] = []) => JSON.stringify({ v: 1, id, parts, data: { profile: {}, plan: null, rhythm: null, swaps: {}, feel: {}, workouts: [], prefs: { examples: false, maps: 'always' }, ...data }, base, at: Date.parse(at) });
/** A ride it was recording, `n` seconds in: out along a lane at 25 km/h and slightly up. `world`: it's Astra's. */
export function paused(n = 600, { world, start = Date.parse('2026-03-03T09:12:30.250Z'), name = 'Outdoor ride' }: { world?: object; start?: number; name?: string } = {}) {
  const t = Array.from({ length: n }, (_, i) => i + 1), each = (f: (i: number) => number | null) => t.map(f), indoor = !!world;
  return { ride: { indoor, start, s: { t, dist: each((s) => s * 7), lat: each((s) => indoor ? null : 51 + s * 6e-5), lon: each(() => indoor ? null : -.1), ele: each((s) => 40 + s * .05), spd: each(() => 7), cad: each((s) => 82 + s % 5), pwr: each((s) => 180 + s % 9), hr: each(() => 141) }, laps: [{ start: 0, secs: 300, dist: 2100 }], distance: n * 7, ...(world ? { world, astraRoute: 'coastlands' } : {}) }, workout: '', steps: [], scale: 100, ftp: 240, wheelMM: 2105, name };
}
export const WORLD = { route: 'coastlands', ascent: 212, at: 8123.5 };
/** Everything else it keeps there: a copy of each one's account and files, and things of Astra's. */
export const others = (id: string): [IDBValidKey, unknown][] => [[`${id}:s1`, new ArrayBuffer(8)], [['alpine-kit', id], { frame: 'blue' }], [['tt-race', id, 'bike', 'x'], { name: 'x' }], [['sensors', id], {}]];
