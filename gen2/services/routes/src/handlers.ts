// The route planner's front: a ride through places in order, or a loop of about a length, on InFlite's own router.
import { Refused, type BodyOf, type OutputOf } from '@inflite/contract';
import { notYet, type Handlers } from '@inflite/server';
import type { Env } from './env.ts';
import { healthViews } from './health.ts';

type Point = { lat: number; lon: number }; type Plan = OutputOf<'routes.plan'>;
interface Way { line: [number, number][]; heights: number[] }
const PROFILE: Record<BodyOf<'routes.plan'>['by'], string> = { road: 'road-paved', quiet: 'road-quiet-paved', gravel: 'gravel' };
const CREDIT = '© OpenStreetMap contributors. Routes by BRouter.', MOST = 10, WAIT = 80e3, R = 6371e3, rad = Math.PI / 180;
const where = (p: Point) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)}`;
export const metres = (a: readonly [number, number], b: readonly [number, number]) => { const s = Math.sin((b[0] - a[0]) * rad / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin((b[1] - a[1]) * rad / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(s))); };
export const lengthOf = (l: [number, number][]) => { let n = 0; for (let i = 1; i < l.length; i++) n += metres(l[i - 1]!, l[i]!); return n; };
/** Up only counts once it's more than the ground data's own noise. */
export function climbOf(h: number[]) { let up = 0, low = h[0] ?? 0, high = low; for (const x of h) { if (x > high) high = x; else if (high - x > 5 || x < low) { if (high - low > 5) up += high - low; low = high = x; } } return up + (high - low > 5 ? high - low : 0); }
/** Where you'd be after going `d` metres from `p`, `turn` degrees from north. */
export function away(p: Point, d: number, turn: number): Point {
  const a = p.lat * rad, t = turn * rad, q = d / R, lat = Math.asin(Math.sin(a) * Math.cos(q) + Math.cos(a) * Math.sin(q) * Math.cos(t));
  return { lat: lat / rad, lon: ((p.lon * rad + Math.atan2(Math.sin(t) * Math.sin(q) * Math.cos(a), Math.cos(q) - Math.sin(a) * Math.sin(lat))) / rad + 540) % 360 - 180 };
}
/** How much of a loop is ridden twice, 0 to 1. */
export function twice(l: [number, number][]) {
  const been = new Map<string, number>(); let at = 0, back = 0;
  for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1]!, l[i]!], d = metres(a, b), n = Math.max(1, Math.round(d / 40)); for (let j = 0; j < n; j++) { const f = (j + .5) / n, k = `${((a[0] + (b[0] - a[0]) * f) * 2000).toFixed(0)},${((a[1] + (b[1] - a[1]) * f) * 1300).toFixed(0)}`, was = been.get(k); at += d / n; if (was === undefined) been.set(k, at); else if (at - was > 300) back += d / n; } }
  return at ? back / at : 0;
}

/** Asks the router. `sent`: where each point was in what someone sent, to name the one that's wrong. */
async function ask(env: Env, by: string, points: Point[], pins: boolean, end: number, sent: number[] = [0]): Promise<Way> {
  if (!env.ROUTER) throw new Refused('source_down', 'Routes can’t be planned here yet.');
  let r: Response; const left = end - Date.now(); if (left <= 0) throw new Refused('source_down', 'That took too long to work out. Try a shorter ride, or again in a minute.', { retry: 30 });
  try { r = await env.ROUTER.fetch(new Request('https://routing.internal/route', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/geo+json, application/json' }, body: new URLSearchParams({ ...(pins ? { mode: 'pins' } : {}), profile: by, lonlats: points.map(where).join('|') }).toString(), signal: AbortSignal.timeout(left) })); }
  catch { throw new Refused('source_down', 'The route planner isn’t answering. Try again in a minute.', { retry: 30 }); }
  const got = await r.json().catch(() => null) as { error?: string; pointIndex?: number; features?: { geometry?: { type?: string; coordinates?: unknown } }[] } | null;
  if (r.status === 422) {
    if (got?.error === 'outside_coverage') throw new Refused('cannot', 'Routes can only be planned in the United Kingdom so far.', { field: `points.${sent[got.pointIndex ?? 0] ?? 0}` });
    throw new Refused('cannot', 'There’s no way through by bike that goes there. Move a point nearer a road.', { field: 'points' });
  }
  if (r.status === 400) throw new Refused('cannot', 'A route can’t be planned from there. Move a point and try again.', { field: 'points' });
  const c = got?.features?.[0]?.geometry; if (!r.ok || c?.type !== 'LineString' || !Array.isArray(c.coordinates)) throw new Refused('source_down', 'The route planner isn’t answering. Try again in a minute.', { retry: 30 });
  const line: Way['line'] = [], heights: number[] = [];
  for (const p of c.coordinates as unknown[]) { const [lon, lat, h] = Array.isArray(p) ? p.map(Number) : []; if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue; line.push([lat!, lon!]); heights.push(Number.isFinite(h) ? h! : heights.at(-1) ?? 0); }
  if (line.length < 2) throw new Refused('cannot', 'There’s no way through by bike that goes there. Move a point nearer a road.', { field: 'points' }); return { line, heights };
}
async function through(env: Env, by: string, points: Point[], end: number): Promise<Way> {
  // (the same place twice running is one place, but which one someone meant is still counted from theirs)
  const some = points.map((p, i) => ({ p, i })).filter(({ p }, i) => !i || where(p) !== where(points[i - 1]!)); if (some.length < 2) throw new Refused('bad_request', 'Add another place to ride to, or say how long a loop should be.', { field: 'points' });
  const all: Way = { line: [], heights: [] };
  for (let i = 0; i < some.length - 1; i += MOST - 1) { const leg = some.slice(i, i + MOST), w = await ask(env, by, leg.map((x) => x.p), true, end, leg.map((x) => x.i)), skip = all.line.length ? 1 : 0; all.line.push(...w.line.slice(skip)); all.heights.push(...w.heights.slice(skip)); }
  return all;
}
/** Rounds of about the right size in a few directions, each made longer or shorter until it fits; the best of them. */
async function round(env: Env, by: string, from: Point, length: number, end: number): Promise<Way> {
  let best: { way: Way; off: number; bad: number } | null = null, no: Refused | null = null, asked = 0;
  for (const turn of [40, 160, 280, 100]) {
    // (roads wander: a circle of this size comes to about the right length by them)
    for (let r = length / (2 * Math.PI * 1.25), tries = 0; tries < 3 && asked < 9; tries++) {
      const middle = away(from, r, turn), ring = [90, 180, 270].map((x) => away(middle, r, turn + 180 + x)); let way: Way;
      try { asked++; way = await ask(env, by, [from, ...ring, from], false, end); }
      catch (e) { const f = e as Refused; if (f.code !== 'cannot') { if (best) return best.way; throw f; } if (f.extra.field?.startsWith('points.')) throw f; no = f; break; }
      const got = lengthOf(way.line), off = Math.abs(got - length) / length, bad = off * 2 + twice(way.line); if (!best || bad < best.bad) best = { way, off, bad }; if (off < .06) break;
      r *= Math.min(2.5, Math.max(.3, length / got));
    }
    if (best && best.off < .08 && best.bad < .3 || asked >= 9) break;
  }
  if (!best) throw no ?? new Refused('cannot', 'A loop couldn’t be found from there.', { field: 'points' });
  if (best.off > .25) throw new Refused('cannot', 'There isn’t a good loop of that length from there. Try another length, or another place to start.', { field: 'loop' }); return best.way;
}
export const handlers: Handlers<'routes', Env> = {
  ...healthViews,
  'routes.find': notYet,
  async 'routes.plan'({ env, body: b }): Promise<Plan> {
    for (const [i, p] of b.points.entries()) if (Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) throw new Refused('bad_request', 'That isn’t a place on the map.', { field: `points.${i}` });
    const end = Date.now() + WAIT, by = PROFILE[b.by], way = b.loop ? await round(env, by, b.points[0]!, b.loop, end) : await through(env, by, b.points, end);
    const distance = Math.round(lengthOf(way.line)), climb = Math.round(climbOf(way.heights));
    // (the first generation's own estimate: 22 km/h, and two minutes for every sixty metres up)
    return { distance, climb, minutes: Math.round(distance / 1000 / 22 * 60 + climb / 30), line: way.line.map(([a, o]) => [Number(a.toFixed(6)), Number(o.toFixed(6))]), heights: way.heights.map((h) => Math.round(h * 10) / 10), credit: CREDIT };
  },
};
