// While the older InFlite still plans rides itself: the same questions to the same made-up router, asked in the same order, end in the same loops and the same ways.
// This goes when its own planner does.
import test from 'node:test'; import assert from 'node:assert/strict'; import { existsSync } from 'node:fs';
import { loops } from '../src/loops.ts'; import { six, type LonLat } from '../src/lonlat.ts'; import { placesOf, through } from '../src/through.ts'; import { wayOf } from '../src/way.ts'; import type { By } from '../src/roads.ts';
import { answer, asker, drawn, nowhere, sent, zigzag, type Rows, type Sent } from './stand.ts';
const beside = new URL('../../../../../georgefarrowgreen/functions/', import.meta.url), skip = existsSync(new URL('_fitloops.js', beside)) ? false : 'the first generation isn’t beside this';
interface Older { routes: { name: string; coords: LonLat[]; metres: number; ascent: number; pinIndices?: number[] }[] }
type Plan = (body: object, o: { fetcher: (u: URL, init: RequestInit) => Promise<Response>; useCorridors?: boolean }) => Promise<Older>;
const random = (text: string) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return () => (h = Math.imul(h ^ h >>> 15, 2246822507) + 0x9e3779b9 >>> 0) / 2 ** 32; };
const TAGS = ['highway=residential surface=asphalt', 'highway=track surface=compacted tracktype=grade2', 'highway=path surface=ground bicycle=yes mtb:scale=1', 'highway=primary surface=asphalt', 'highway=secondary', 'highway=unclassified surface=asphalt estimated_traffic_class=5'];
/** Roads that are always the same for the same question, and are anything at all from one question to the next: longer, shorter, rougher, with a dead end in them, or not there. */
function world(s: Sent, wild: number): Response {
  if (s.path === '/corridors') { const [lon, lat] = s.form.start!.split(',').map(Number) as [number, number], d = Number(s.form.metres) / 111320 / 5; return Response.json({ corridors: [{ points: [[six(lon + d), six(lat + d / 3)], [six(lon + d * 1.1), six(lat + d / 2)], [six(lon + d * 1.2), six(lat + d * .7)]], metres: Math.round(Number(s.form.metres) * .08), directions: 3 }] }); }
  const next = random(s.form.lonlats! + s.profile); if (next() < .08) return nowhere(); const coords = zigzag(s.points, 1.05 + next() * wild); if (!s.pins && next() < .15) { const i = Math.floor(coords.length / 2), [x, y] = coords[i]!; coords.splice(i, 0, [x, y, 20], [x + .004, y, 30], [x, y, 20]); }
  const rows: Rows = Array.from({ length: 12 }, () => [200 + next() * 2500, TAGS[Math.floor(next() * (s.profile.includes('paved') ? 1 : 1.4) * (s.profile.startsWith('road') ? 1 : 3)) % TAGS.length]!] as const); return answer(drawn(coords, rows));
}
const places: LonLat[] = [[-.3, 51.45], [.847, 52.682], [-2.359, 51.3811], [-3.6, 55.2]], kinds: { by: By; surface: string; roadPreference?: string }[] = [{ by: 'road', surface: 'road' }, { by: 'quiet', surface: 'road', roadPreference: 'quiet' }, { by: 'gravel', surface: 'gravel' }, { by: 'mtb', surface: 'mtb' }];
const asked = ({ form: f }: Sent) => [f.mode, f.profile, f.lonlats, f.start, f.metres, f.surface].join(' ');
/** Theirs and ours, each with what it asked. */
async function both(old: Promise<unknown>, ours: Promise<unknown>, a: string[], b: string[], what: string) { const [x, y] = await Promise.allSettled([old, ours]); assert.deepEqual(b, a, `${what}: asked for the same`); assert.equal(y.status, x.status, `${what}: ${String((y as PromiseRejectedResult).reason ?? (x as PromiseRejectedResult).reason)}`); return x.status === 'fulfilled' && y.status === 'fulfilled'; }

test('loops', { skip }, async () => {
  const { generateRoutes } = await import(new URL('_fitloops.js', beside).href) as { generateRoutes: Plan }; let found = 0, none = 0, long = 0;
  for (const start of places) for (const k of kinds) for (const [seed, metres] of [[1, 20000], [2, 33000], [77, 60000]] as const) for (const [rough, wild] of [[false, .7], [true, .35]] as const) {
    const a: string[] = [], b: string[] = [], what = `${k.by} ${start.join()} ${metres} ${seed} ${rough}`; let was: Older, now: Awaited<ReturnType<typeof loops>>;
    const old = generateRoutes({ start, metres, seed, surface: k.surface, roadPreference: k.roadPreference ?? 'main', avoidUnpaved: !rough }, { useCorridors: true, fetcher: async (u, init) => { const s = await sent(new Request(u, init)); a.push(asked(s)); return world(s, wild); } }).then((r) => { was = r; });
    const search = asker((s) => { b.push(asked(s)); return world(s, wild); }), ours = loops(search, { start, metres, seed, by: k.by, rough }).then((r) => { now = r; });
    if (await both(old, ours, a, b, what)) { assert.deepEqual(now!.loops.map((l) => [l.name, l.metres, l.ascent, l.coords]), was!.routes.map((r) => [r.name.replace('Recommended loop', 'Recommended'), r.metres, r.ascent, r.coords]), what); found += now!.loops.length; } else none++; long = Math.max(long, a.length);
  }
  assert.ok(found > 60, `${found} found`); assert.ok(none > 5, `${none} with none`); assert.ok(long >= 9, 'and some of them asked for all they could');
});
test('through places', { skip }, async () => {
  const { generatePinnedRoute } = await import(new URL('_fitpinroutes.js', beside).href) as { generatePinnedRoute: Plan }; let found = 0, none = 0;
  for (let n = 0; n < 60; n++) {
    const next = random(`places ${n}`), k = kinds[n % 4]!, start = places[n % 3]!, pins = Array.from({ length: 1 + Math.floor(next() * 8) }, (): LonLat => [six(start[0] + (next() - .5) * .2), six(start[1] + (next() - .5) * .12)]), a: string[] = [], b: string[] = []; let was: Older, now: Awaited<ReturnType<typeof through>>;
    const gone = Math.ceil(next() * 14), roads = (s: Sent) => s.points.length > gone ? nowhere(n % 5 ? undefined : gone) : world(s, .7), old = generatePinnedRoute({ mode: 'pins', start, pins, surface: k.surface, roadPreference: k.roadPreference ?? 'main', avoidUnpaved: false }, { fetcher: async (u, init) => { const s = await sent(new Request(u, init)); a.push(asked(s)); return roads(s); } }).then((r) => { was = r; });
    const ours = through(asker((s) => { b.push(asked(s)); return roads(s); }), placesOf([start, ...pins].map(([lon, lat]) => ({ lat, lon }))), { by: k.by, rough: true }).then((r) => { wayOf(r); now = r; });
    if (await both(old, ours, a, b, `${n}`)) { assert.deepEqual(now!.legs[0]!.coords, was!.routes[0]!.coords); assert.deepEqual(now!.points.slice(1).map(([, i]) => i), was!.routes[0]!.pinIndices); found++; } else none++;
  }
  assert.ok(found > 10 && none > 10, `${found}, ${none}`);
});
