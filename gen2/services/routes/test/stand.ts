// What the tests here share: a router that holds every request to the real one's rules (its handler.js), and answers in its shape.
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { testActor, tester } from '@inflite/server/testing.ts';
import type { Env, Limiter } from '../src/env.ts'; import { handlers } from '../src/handlers.ts'; import { measured, type LonLat } from '../src/lonlat.ts'; import { Search } from '../src/turn.ts'; import type { Asker } from '../src/ask.ts';

export const NAMES = ['Longitude', 'Latitude', 'Elevation', 'Distance', 'CostPerKm', 'ElevCost', 'TurnCost', 'NodeCost', 'InitialCost', 'WayTags', 'NodeTags', 'Time', 'Energy'];
export type Rows = (readonly [metres: number, tags: string])[];
/** As the router gives a way: its line, and a row for each road, all in words. */
export const drawn = (coords: LonLat[], rows: Rows | null, voicehints?: unknown) => ({ type: 'Feature', properties: { ...(rows && { messages: [NAMES, ...rows.map(([m, tags]) => ['0', '0', '0', String(m), '1000', '0', '0', '0', '0', tags, '', '0', '0'])] }), ...(voicehints !== undefined && { voicehints }) }, geometry: { type: 'LineString', coordinates: coords } });
export const answer = (...features: unknown[]) => Response.json({ type: 'FeatureCollection', features });
export const nowhere = (pointIndex?: number) => Response.json({ error: 'no_route', ...(pointIndex === undefined ? {} : { pointIndex }) }, { status: 422 });
export const STREET = 'highway=residential surface=asphalt', TRACK = 'highway=track surface=compacted';
/** A public loop, made for 1.0's own tests. */
export const loop = JSON.parse(readFileSync(new URL('../../../packages/fit/test/loop.json', import.meta.url), 'utf8')) as { metres: number; ascent: number; coords: LonLat[] };
export const home: LonLat = [loop.coords[0]![0], loop.coords[0]![1]];
export const round = (tags = STREET, coords = loop.coords, metres = loop.metres) => answer(drawn(coords, [[metres, tags]]));

const PROFILES = ['road', 'road-quiet', 'road-paved', 'road-quiet-paved', 'gravel', 'gravel-rural', 'mtb', 'mtb-rural'];
export interface Sent { path: string; pins: boolean; profile: string; points: LonLat[]; form: { [k: string]: string } }
/** Refuses, by failing the test, anything the real one would. */
export async function sent(r: Request): Promise<Sent> {
  const u = new URL(r.url), text = await r.text(), f = new URLSearchParams(text), form = Object.fromEntries(f); assert.equal(u.origin, 'https://routing.internal'); assert.equal(u.search, ''); assert.equal(r.method, 'POST'); assert.match(r.headers.get('content-type')!, /^application\/x-www-form-urlencoded/);
  if (u.pathname === '/corridors') { assert.deepEqual(Object.keys(form), ['start', 'metres', 'surface']); assert.match(form.start!, /^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/); assert.ok(Number(form.metres) >= 5000 && Number(form.metres) <= 120000); assert.ok(['road', 'gravel', 'mtb'].includes(form.surface!)); return { path: u.pathname, pins: false, profile: '', points: [], form }; }
  assert.equal(u.pathname, '/route'); assert.ok(text.length <= 4096); const pins = form.mode === 'pins', raw = form.lonlats!.split('|'); assert.equal([...f].length, pins ? 3 : 2); assert.ok(PROFILES.includes(form.profile!), form.profile); assert.ok(raw.length >= (pins ? 2 : 5) && raw.length <= 10, `${raw.length} points`);
  for (const p of raw) assert.match(p, /^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/); const points = raw.map((p): LonLat => p.split(',').map(Number) as [number, number]);
  if (pins) for (let i = 1; i < points.length; i++) assert.notDeepEqual(points[i], points[i - 1]); else { assert.deepEqual(points[0], points.at(-1)); for (const [lon, lat] of points) assert.ok(lon >= -16 && lon <= 4 && lat >= 48 && lat <= 63, 'a loop’s points are all near here'); } return { path: u.pathname, pins, profile: form.profile!, points, form };
}
/** Roads between them that are `wander` times as long as a straight line: a zigzag to one side and the other. */
export function zigzag(points: LonLat[], wander = 1.3): LonLat[] {
  const side = Math.sqrt(wander * wander - 1) / 2, out: LonLat[] = [[points[0]![0], points[0]![1], 20]];
  for (let i = 1; i < points.length; i++) { const a = points[i - 1]!, b = points[i]!, k = Math.cos(a[1] * Math.PI / 180), dx = (b[0] - a[0]) * k, dy = b[1] - a[1], n = Math.max(8, 2 * Math.ceil(Math.hypot(dx, dy) * 111.32 * wander / 4)); for (let j = 1; j <= n; j++) { const t = j / n, s = j % 2 ? side / n * 2 : 0; out.push([a[0] + (dx * t - dy * s) / k, a[1] + dy * t + dx * s, 20 + (j % 4) * 10]); } }
  return out;
}
export interface Stand { wander?: number; tags?: string; hints?: unknown; outside?: (lon: number, lat: number) => boolean; /** for some of them, another answer */ answer?: (s: Sent, n: number) => Response | undefined | Promise<Response | undefined>; lanes?: unknown[]; env?: Partial<Env> }
export function router(o: Stand = {}) {
  const asked: Sent[] = [];
  const fetch = async (r: Request) => {
    const s = await sent(r); if (s.path === '/corridors') return o.lanes ? Response.json({ corridors: o.lanes }) : new Response(null, { status: 404 }); asked.push(s); const other = await o.answer?.(s, asked.length); if (other) return other;
    const bad = (s.pins ? s.points : s.points.slice(0, 1)).findIndex(([lon, lat]) => o.outside?.(lon, lat)); if (bad >= 0) return Response.json({ error: 'outside_coverage', pointIndex: bad }, { status: 422 });
    const coords = zigzag(s.points, o.wander); return answer(drawn(coords, [[measured(coords).metres, o.tags ?? STREET]], o.hints));
  };
  const env = { ROUTER: { fetch }, ...o.env } satisfies Env; return { asked, ...tester('routes', handlers, env) };
}
export const ada = testActor(), tom = testActor({ account: 'acc_test2', name: 'Tom', access: 'ses_2' }), bath = { lat: 51.3811, lon: -2.359 }, frome = { lat: 51.2308, lon: -2.3203 }, wells = { lat: 51.2094, lon: -2.6474 };
let made = 0;
/** A search of nobody's, straight to what plans, with a router that's only a function. */
export function asker(fetch: (s: Sent) => Response | Promise<Response>, o: { env?: Partial<Env>; last?: number } = {}): Asker { return { env: { ROUTER: { fetch: async (r) => fetch(await sent(r)) }, ...o.env }, search: new Search(`acc_search${++made}`, (p) => { p.catch(() => {}); }), end: Date.now() + (o.last ?? 80e3) }; }
/** A limit that lets so many through in all. */
export function limit(most: number): Limiter & { keys: string[] } { const keys: string[] = []; return { keys, async limit({ key }) { keys.push(key); return { success: keys.length <= most }; } }; }
/** What it's refused with, for `assert.rejects`. */
export const no = (code: string, field?: string, message?: RegExp) => (e: Error & { code?: string; extra?: { field?: string; retry?: number } }) => { assert.equal(e.code, code, e.message); if (field !== undefined) assert.equal(e.extra?.field, field, e.message); if (message) assert.match(e.message, message); return true; };
