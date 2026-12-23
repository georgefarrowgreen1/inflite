// The practice router: what staging's route planner is bound to, in place of InFlite's own (workers/routing in the accounts repository),
// which is live and staging may not ask. It holds every request to the real one's rules, answers in its shape, and works on two at a
// time, each on one of two machines. Its roads are made up: a net of lanes over the whole country, the same ones every time, with main
// roads, tracks and hills in it. So a way has real junctions, a loop can be chosen between, and nothing here is anywhere.
//
//   practice({ slow: 6 })             in a test: its fetch answers as the real one's binding does, six seconds after it's asked
//   npx wrangler deploy --config wrangler-router.jsonc --var SLOW:6 --var WAKE:45 --var TURNS:0      on staging, from this folder:
//     SLOW    seconds for each calculation     WAKE    seconds to start again, after ten minutes with nothing to do
//     TURNS   0 is the real one as it was before it was asked for turns, whose answers have none
//
// There's no road in Lough Neagh, Morecambe Bay or the Wash, and no way between Northern Ireland and the rest.
import { inUK } from '../../services/routes/src/coverage.ts';

const PROFILES = new Set(['road', 'road-quiet', 'road-paved', 'road-quiet-paved', 'gravel', 'gravel-rural', 'mtb', 'mtb-rural', 'mixed']), POINT = /^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/, NEAT = /^-?\d{1,3}(?:\.\d{1,6})?,-?\d{1,2}(?:\.\d{1,6})?$/;
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

/* ---- the net ---- */
// A lane every 350 m or so each way, each a little crooked. A crossing is `x` along and `y` up, and an edge is named by the crossing it goes east (0) or north (1) from.
const LON = .005, LAT = .0032, rad = Math.PI / 180, R = 6371008.8, six = (n) => Math.round(n * 1e6) / 1e6;
const metres = (a, b) => { const s = Math.sin((b[1] - a[1]) * rad / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin((b[0] - a[0]) * rad / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(s)); };
/** From 0 to 1, and always the same for the same three. */
const chance = (a, b, c) => { let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1) ^ Math.imul(c, 0x9e3779b1); h = Math.imul(h ^ h >>> 15, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35); return ((h ^ h >>> 16) >>> 0) / 2 ** 32; };
const crossing = (x, y) => [(x + (chance(x, y, 1) - .5) * .3) * LON, (y + (chance(x, y, 2) - .5) * .3) * LAT], ends = ([x, y, up]) => [[x, y], up ? [x, y + 1] : [x + 1, y]], same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
/** A place on an edge, `t` of the way along it, from 0 to 1. */
function along(e, t) { const [a, b] = ends(e).map((n) => crossing(...n)), bend = (chance(e[0], e[1], 3 + e[2]) - .5) * .24 * Math.sin(Math.PI * t); return [a[0] + (b[0] - a[0]) * t - (b[1] - a[1]) * bend * LON / LAT, a[1] + (b[1] - a[1]) * t + (b[0] - a[0]) * bend * LAT / LON]; }
const height = ([lon, lat]) => { const n = lat * 111.2, e = lon * 69; return Math.round(4 * (150 + 95 * Math.sin(n / 1.9 + 1.3 * Math.sin(e / 7)) * Math.sin(e / 2.3 + 1) + 25 * Math.sin(n / .8 + e / 1.1))) / 4; };

const MAIN = 'highway=primary surface=asphalt estimated_traffic_class=6', SECOND = 'highway=secondary surface=asphalt estimated_traffic_class=4', THIRD = 'highway=tertiary surface=asphalt estimated_traffic_class=2';
const TRACK = 'highway=track surface=gravel tracktype=grade2 bicycle=yes', TRAIL = 'highway=bridleway surface=ground smoothness=bad mtb:scale=1', LANE = 'highway=unclassified surface=asphalt', STREET = 'highway=residential surface=asphalt', NOBODY_SAID = 'highway=unclassified';
/** What the map would say of it. A lane's the same thing for a mile or so at a time. Only one going north is ever unpaved, so there's a real road near everywhere. */
function tagsOf([x, y, up]) {
  const line = up ? x : y, n = up ? y : x, k = (line % 24 + 24) % 24; if (!k) return MAIN; if (k === 12) return SECOND; if (k % 6 === 0) return THIRD;
  const is = chance(line, Math.floor(n / 5), 5 + up); return up && is < .3 ? TRACK : up && is < .6 ? TRAIL : up && is < .66 ? NOBODY_SAID : is < .75 ? LANE : STREET;
}
const UNPAVED = new Set([TRACK, TRAIL]), FOR = {
  road: { [MAIN]: .9, [SECOND]: .9, [TRACK]: 2.5, [TRAIL]: 6 }, 'road-quiet': { [MAIN]: 4, [SECOND]: 2.4, [THIRD]: 1.2, [TRACK]: 2, [TRAIL]: 5 }, mixed: { [MAIN]: 3, [SECOND]: 2 },
  gravel: { [MAIN]: 3, [SECOND]: 2, [TRACK]: .55, [TRAIL]: 1.2 }, mtb: { [MAIN]: 4, [SECOND]: 3, [THIRD]: 1.4, [TRACK]: .9, [TRAIL]: .5 },
};
/** Places nobody can ride: [lon, lat], and how many metres round it. Kept to water, so that what's said of them is true. */
const WATER = [[-6.4, 54.62, 8000], [-2.95, 54.13, 6500], [.32, 52.95, 7500]];
const dry = (e) => { const p = along(e, .5); return WATER.every(([lon, lat, r]) => Math.abs(p[1] - lat) > .1 || metres(p, [lon, lat]) > r); }, over = ([lon, lat]) => lon < -5.35 && lat > 53.9 && lat < 55.4;

/** The nearest place on a road: its edge, how far along it, and how far off that is. `cross`: only a crossing will do. `rides`: which roads count. Null when there's none within a kilometre, which is as far as the real one looks. */
function nearest(p, cross, rides) {
  const x = Math.round(p[0] / LON), y = Math.round(p[1] / LAT); let best = null;
  for (let i = -5; i <= 5; i++) for (let j = -4; j <= 4; j++) for (const up of [0, 1]) { const e = [x + i, y + j, up]; if (!dry(e) || !rides(e)) continue; for (let t = 0; t <= 1; t += cross ? 1 : .1) { const off = metres(p, along(e, t)); if (off <= 1000 && (!best || off < best.off)) best = { e, t: Math.round(t * 10) / 10, off }; } }
  // (and to within a few metres of it)
  if (best && !cross) { const near = best.t; for (let i = -9; i <= 9; i++) { const t = Math.round(near * 100 + i) / 100, off = t < 0 || t > 1 ? Infinity : metres(p, along(best.e, t)); if (off < best.off) best = { e: best.e, t, off }; } }
  return best;
}
const long = (e, from = 0, to = 1) => { const n = Math.max(1, Math.round(Math.abs(to - from) * 4)); let sum = 0; for (let i = 0; i < n; i++) sum += metres(along(e, from + (to - from) * i / n), along(e, from + (to - from) * (i + 1) / n)); return sum; };

/** The best way from one place on the net to another, as steps of [edge, from, to]. Null when there's none. It's shortest first, by how much further each has to go. */
function way(from, to, cost) {
  if (same(from.e, to.e)) return from.t === to.t ? [] : [[from.e, from.t, to.t]];
  const goal = along(to.e, to.t), left = (n) => { const p = crossing(...n); return (Math.abs(p[0] - goal[0]) * Math.cos(goal[1] * rad) + Math.abs(p[1] - goal[1])) * rad * R; }, id = ([x, y]) => (x + 5000) * 40000 + y, seen = new Map(), heap = [], last = new Map(ends(to.e).map((n, i) => [id(n), i]));
  const push = (n, sum, step, before) => { const k = id(n), had = seen.get(k); if (had && had.sum <= sum) return; const one = { n, k, sum, step, before, rank: sum + left(n) * 1.1 }; seen.set(k, one); let i = heap.push(one) - 1; while (i) { const up = i - 1 >> 1; if (heap[up].rank <= one.rank) break; heap[i] = heap[up]; i = up; } heap[i] = one; };
  const pop = () => { const top = heap[0], end = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1].rank < heap[c].rank) c++; if (heap[c].rank >= end.rank) break; heap[i] = heap[c]; i = c; } heap[i] = end; } return top; };
  ends(from.e).forEach((n, i) => push(n, long(from.e, from.t, i) * cost(from.e), from.t === i ? null : [from.e, from.t, i], null));
  while (heap.length) {
    const now = pop(); if (seen.get(now.k) !== now) continue;
    if (last.has(now.k)) { const i = last.get(now.k), out = i === to.t ? [] : [[to.e, i, to.t]]; for (let s = now; s; s = s.before) if (s.step) out.unshift(s.step); return out; }
    const [x, y] = now.n; for (const [e, a, n] of [[[x, y, 0], 0, [x + 1, y]], [[x - 1, y, 0], 1, [x - 1, y]], [[x, y, 1], 0, [x, y + 1]], [[x, y - 1, 1], 1, [x, y - 1]]]) if (dry(e)) push(n, now.sum + long(e) * cost(e), [e, a, 1 - a], now);
  }
  return null;
}

/* ---- the answer ---- */
const NAMES = ['Longitude', 'Latitude', 'Elevation', 'Distance', 'CostPerKm', 'ElevCost', 'TurnCost', 'NodeCost', 'InitialCost', 'WayTags', 'NodeTags', 'Time', 'Energy'], bearing = (a, b) => Math.atan2((b[0] - a[0]) * Math.cos(a[1] * rad), b[1] - a[1]) / rad, round = (d) => ((d + 540) % 360 + 360) % 360 - 180;
const busy = (e) => ((e[2] ? e[0] : e[1]) % 6 + 6) % 6 === 0;
/** The router's number for a turn of so many degrees, or 0 for straight on. */
const command = (d) => { const n = Math.abs(d), side = d < 0 ? 2 : 5; return n < 21 ? 0 : n > 170 ? 10 : n < 45 ? side + 1 : n > 110 ? side + 2 : side; };
function drawn(steps, { profile, turns, cost }) {
  const line = [], hints = [], rows = []; let far = 0, was = null, last = [];
  for (const [e, from, to] of steps) {
    const n = Math.max(1, Math.ceil(Math.abs(to - from) * 4)), pts = Array.from({ length: n + 1 }, (_, i) => { const p = along(e, from + (to - from) * i / n); return [six(p[0]), six(p[1])]; }).map((p) => [...p, height(p)]);
    // (a turn is where one road's left for another, and a roundabout where two busy ones cross. Its exits are counted from the left, as traffic goes round, and come below zero)
    if (was) {
      const angle = Math.round(round(bearing(pts[0], pts[1]) - bearing(last.at(-2), last.at(-1)))), ring = to !== from && !same(was, e) && [0, 1].includes(from) && busy(e) && (busy(was) && was[2] !== e[2] || was[2] === e[2] && busy([...ends(e)[from], 1 - e[2]])), c = ring && Math.abs(angle) < 150 ? 14 : was[2] === e[2] && !same(was, e) && Math.abs(angle) < 150 ? 0 : command(angle);
      if (c) hints.push([line.length - 1, c, c === 14 ? angle < -45 ? -1 : angle > 45 ? -3 : -2 : 0, far, angle]);
    } else line.push(pts[0]);
    line.push(...pts.slice(1)); last = pts; was = e; const m = pts.slice(1).reduce((s, p, i) => s + metres(pts[i], p), 0), tags = tagsOf(e), end = pts.at(-1); far += m;
    if (rows.at(-1)?.tags === tags) { rows.at(-1).m += m; rows.at(-1).end = end; } else rows.push({ tags, m, end, cost: cost(e) });
  }
  const spent = rows.reduce((s, r) => s + r.m * r.cost, 0); let up = 0, low = line[0][2], at = 0; for (const [, , h] of line) if (Math.abs(h - low) >= 3) { up += Math.max(0, h - low); low = h; }
  const said = hints.map(([i, c, exit, m, angle], k) => [i, c, exit, Math.round((hints[k + 1]?.[3] ?? far) - m), angle]);
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {
    creator: 'Made-up roads, for practice', name: `practice_${profile}_0`, 'track-length': String(Math.round(far)), 'filtered ascend': String(Math.round(up)), 'plain-ascend': String(Math.round(line.at(-1)[2] - line[0][2])), 'total-time': String(Math.round(far / 5.6)), 'total-energy': String(Math.round(far * 17)), cost: String(Math.round(spent)),
    // (with none, the real one leaves the whole field out)
    ...(turns && said.length && { voicehints: said }),
    messages: [NAMES, ...rows.map((r) => { at += r.m; return [String(Math.round(r.end[0] * 1e6)), String(Math.round(r.end[1] * 1e6)), String(Math.round(r.end[2])), String(Math.round(r.m)), String(Math.round(r.cost * 1000)), '0', '0', '0', '0', r.tags, '', String(Math.round(at / 5.6)), String(Math.round(at * 17))]; })],
  }, geometry: { type: 'LineString', coordinates: line } }] };
}
/** Out along a lane and straight back by it, which a loop's points can ask for by accident and the real one takes out. */
function unspurred(steps) { const out = []; for (const s of steps) { const b = out.at(-1); if (b && same(b[0], s[0]) && b[1] === s[2] && b[2] === s[1]) out.pop(); else out.push(s); } return out; }

/** One calculation: what's said, and the status it's said with. */
export function plan({ points, profile, pins }, { turns = true } = {}) {
  const paved = profile.endsWith('-paved'), kind = FOR[profile.replace(/-(paved|rural)$/, '')], soft = (e) => { const t = tagsOf(e); return UNPAVED.has(t) || t === NOBODY_SAID; }, rides = (e) => !paved || !soft(e), cost = (e) => (kind[tagsOf(e)] ?? 1) * (rides(e) ? 1 : 40) * (.92 + .16 * chance(e[2] ? e[0] : e[1], e[2], 7));
  const on = points.map((p, i) => nearest(p, !pins && i > 0 && i < points.length - 1, rides)), lost = on.findIndex((x) => !x); if (lost >= 0) return [{ error: 'no_route', ...(pins && { pointIndex: lost }) }, 422];
  let steps = []; for (let i = 1; i < on.length; i++) { const some = over(points[i - 1]) === over(points[i]) ? way(on[i - 1], on[i], cost) : null; if (!some) return [{ error: 'no_route' }, 422]; steps.push(...some); }
  if (!pins) steps = unspurred(steps); return steps.length ? [drawn(steps, { profile, turns, cost }), 200] : [{ error: 'no_route' }, 422];
}
/** Lanes, tracks or trails near a start that a loop could go along: one in each of eight directions, where there is one. */
function lanes(start, far, surface) {
  const wanted = (t) => surface === 'road' ? t === LANE : t === (surface === 'gravel' ? TRACK : TRAIL), out = [];
  for (let k = 0; k < 8; k++) {
    const a = k * 45 * rad, reach = far * .28 / R / rad, x = Math.round((start[0] + Math.sin(a) * reach / Math.cos(start[1] * rad)) / LON), y = Math.round((start[1] + Math.cos(a) * reach) / LAT); let got = null;
    for (let i = -6; i <= 6 && !got; i++) for (const up of [0, 1]) { const line = (up ? x : y) + i, n = Math.floor((up ? y : x) / 5) * 5, run = [0, 1, 2, 3, 4].map((d) => up ? [line, n + d, 1] : [n + d, line, 0]); if (run.every((e) => wanted(tagsOf(e)) && dry(e))) { got = run; break; } }
    if (got) out.push({ points: [along(got[0], 0), along(got[2], .5), along(got[4], 1)].map((p) => p.map(six)), metres: Math.round(got.reduce((s, e) => s + long(e), 0)), directions: 3 });
  }
  return out.filter((l) => l.metres >= Math.max(surface === 'road' ? 400 : 180, far * .011) && l.metres <= far * .26);
}

/* ---- the way in ---- */
const typed = (r) => r.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded'), pair = (s) => s.split(',').map(Number);
/** What was asked for, or null when the real one would say it isn't a question. */
async function asked(r) {
  const u = new URL(r.url); if (r.method !== 'POST' || u.pathname !== '/route' || u.search || !typed(r)) return null; const text = await r.text(); if (text.length > 4096) return null;
  const f = new URLSearchParams(text), profile = f.get('profile'), pins = f.get('mode') === 'pins', raw = f.get('lonlats')?.split('|'); if (!PROFILES.has(profile) || [...f].length !== (pins ? 3 : 2) || !raw || raw.length < (pins ? 2 : 5) || raw.length > 10 || !raw.every((p) => POINT.test(p))) return null;
  const points = raw.map(pair), equal = (a, b) => a[0] === b[0] && a[1] === b[1]; if (points.some(([lon, lat], i) => Math.abs(lon) > 180 || Math.abs(lat) > 90 || (pins ? i > 0 && equal(points[i - 1], [lon, lat]) : lon < -16 || lon > 4 || lat < 48 || lat > 63))) return null;
  return pins || equal(points[0], points.at(-1)) ? { points, profile, pins } : null;
}
async function corridors(r) {
  const bad = json({ error: 'invalid_corridor_query' }, 400); if (r.method !== 'POST' || new URL(r.url).search || !typed(r)) return bad; const raw = await r.text(); if (raw.length > 256) return bad;
  const f = new URLSearchParams(raw), start = f.get('start') ?? '', far = Number(f.get('metres')), surface = f.get('surface'); if (!NEAT.test(start) || f.size !== 3 || !Number.isInteger(far) || far < 5000 || far > 120000 || !['road', 'gravel', 'mtb'].includes(surface)) return bad;
  return inUK(pair(start)) ? json({ corridors: lanes(pair(start), far, surface) }) : json({ error: 'outside_coverage' }, 422);
}
/** Checks it, as the real one's gateway does, before a machine's asked. `machine`: one by its name. */
async function front(r, machine) {
  if (new URL(r.url).pathname === '/corridors') return corridors(r);
  if (new URL(r.url).pathname === '/health' && r.method === 'GET') return json({ ready: true, pinRouting: true, engine: 'Made-up roads, for practice' });
  const q = await asked(r).catch(() => null); if (!q) return json({ error: 'invalid_route' }, 400);
  // (a loop's points are only for its shape, so only where it starts has to be somewhere)
  const outside = (q.pins ? q.points : q.points.slice(0, 1)).findIndex((p) => !inUK(p)); if (outside >= 0) return json({ error: 'outside_coverage', message: 'Cycling routes currently cover the United Kingdom.', pointIndex: outside }, 422);
  for (const name of ['uk-primary', 'uk-standby']) {
    // (one that breaks is left for the other, as one that's busy is)
    const got = await machine(name).fetch(new Request('https://router/route', { method: 'POST', body: JSON.stringify(q) })).catch(() => null); if (got && got.status < 500) return got; await got?.body?.cancel();
  }
  return json({ error: 'route_unavailable' }, 503);
}

const IDLE = 10 * 60e3, wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
/** One of the two. It does one thing at a time, says it's busy to anything else, and goes to sleep after ten minutes with nothing to do. */
export class Machine {
  #kv; #o; #busy = false; #waking = null;
  constructor(state, env, o) { this.#kv = state.storage.kv; this.#o = { slow: Number(env?.SLOW) || 0, wake: Number(env?.WAKE) || 0, turns: env?.TURNS !== '0', wait, now: Date.now, ...o }; }
  async fetch(r) {
    const { slow, wake, turns, wait: pause, now } = this.#o, q = await r.json();
    if (wake && now() >= (this.#kv.get('until') ?? 0)) { await (this.#waking ??= pause(wake * 1000)); this.#waking = null; } this.#kv.put('until', now() + IDLE);
    if (this.#busy) return json({ error: 'busy' }, 503); this.#busy = true;
    // (it goes on to the end whether or not anyone's still waiting, as the real one does)
    try { if (slow) await pause(slow * 1000); return json(...plan(q, { turns })); } finally { this.#busy = false; this.#kv.put('until', now() + IDLE); }
  }
}
/** The whole of it in memory. `wait` and `now` are a test's own clock, if it has one. */
export function practice(o = {}) { const all = new Map(), machine = (name) => { if (!all.has(name)) { const kept = new Map(); all.set(name, new Machine({ storage: { kv: { get: (k) => kept.get(k), put: (k, v) => { kept.set(k, v); } } } }, {}, o)); } return all.get(name); }; return { fetch: (r) => front(r, machine) }; }
export default { fetch: (r, env) => front(r, (name) => env.MACHINES.getByName(name)) };
