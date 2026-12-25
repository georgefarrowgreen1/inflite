// The one route someone had planned in the older InFlite: read, compared with what it would become, put in place with its ride, looked at
// again afterwards, and gone back from. Fitness's own copy calls these. Here a small stand-in for it does, keeping rows as it would.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { NewItem as Checked, type Actor, type NewItem } from '@inflite/contract'; import { alongs, apart, decode, encode, type Line } from '@inflite/fit/route/line.ts'; import { background } from '@inflite/server';
import { backRoute, bringRoute, checkRoute, compared, laterRoute, readRoute, rowOf } from '../src/carry/route.ts'; import type { Carried } from '../src/carry/run.ts'; import type { Env } from '../src/env.ts'; import { commit, findAll, dataOf, remove, type Row } from '../src/store.ts'; import { wayOf } from '../src/words.ts';
import { ada as someone, add, alter, ctx, envWith, maya, shared } from './scene.ts';

type Coords = [number, number, number | null][];
const ada: Actor = { ...someone, gen1: { id: 'g1', cookie: 'c' } }, live = background(ada, 'connector'), NOW = '2026-12-23T08:20:00Z', DAY = '2026-12-27';
/** Round in a circle, `km` long, from its southernmost point, with a hill in it. */
const loop = (km: number, n = 1200, tall: number | null = 60, lat = 51.2): Coords => { const r = km * 1000 / 2 / Math.PI, up = r / 111194.93, over = up / Math.cos((lat + up) * Math.PI / 180); return Array.from({ length: n + 1 }, (_, i) => { const a = 2 * Math.PI * (i % n) / n; return [-.4 + over * Math.sin(a), lat + up - up * Math.cos(a), tall === null ? null : 40 + tall * Math.sin(a) ** 2]; }); };
const LOOP = loop(48), start = (c: Coords): [number, number] => [c[0]?.[0] ?? 0, c[0]?.[1] ?? 0];
type Route = Record<string, unknown> & { id: string; name: string; coords: Coords }; interface Plan { route: Route; day: string; time: string; tz: string; version: string }
const plan = (o: Partial<Plan> = {}, r: Partial<Route> = {}): Plan => { const coords = r.coords ?? LOOP; return { route: { id: 'r-loop-0001', name: 'Cycling loop', surface: 'road', start: start(coords), generatedAt: 1, metres: 48000, ascent: 120, ...r, coords }, day: DAY, time: '09:30', tz: 'Europe/London', version: 'v-1', ...o }; };
const AT = [100, 220, 340, 480, 600, 760, 900, 1100], pins = (o: Partial<Route> = {}): Partial<Route> => ({ id: 'r-pins-0001', name: 'Café <b>ride</b>', source: 'map-pins', surface: 'gravel', roadPreference: 'main', pins: AT.map((i) => [LOOP[i]![0] + .0002, LOOP[i]![1]]), pinIndices: AT, returnToStart: true, ...o });

/** The older InFlite's one answer, whoever it's asked for. */
function older(answer: unknown) {
  const s = { answer, asked: [] as { path: string; owner: string | null; cookie: string | null }[] };
  const fetch = async (r: Request | string, init: RequestInit = {}) => { const h = new Headers(init.headers), a = s.answer; s.asked.push({ path: new URL(typeof r === 'string' ? r : r.url).pathname, owner: h.get('x-inflite-route-owner'), cookie: h.get('cookie') }); if (a instanceof Error) throw a; return a instanceof Response ? a.clone() : Response.json(a); };
  return { s, GEN1: { fetch } };
}
/** Someone, their diary, and Fitness's own copy: it keeps the rows, and puts what it's given in one commit. */
function stage(first: Plan | null = plan()) {
  const { s, GEN1 } = older({ plan: first, canTimeTrial: true }), env = envWith({ GEN1 } as Partial<Env>), rows = new Map<string, Carried>(), c = (now = NOW) => ctx(env, live, now), key = (r: Carried) => `${r.ref}/${r.part}`, keep = (r: Carried) => { rows.set(key(r), r); return r; };
  /** the rows as the database has them, which is where what's looked up of the others is found */
  const kept = async () => { await env.DB.prepare('DELETE FROM carried').run(); for (const r of rows.values()) { const cols = Object.keys(r); await env.DB.prepare(`INSERT INTO carried (${cols}) VALUES (${cols.map((_, i) => `?${i + 1}`)})`).bind(...Object.values(r)).run(); } };
  const put = async <T extends { writes: Parameters<typeof commit>[1]; row: Carried }>(x: T) => { await commit(env.DB, x.writes); keep(x.row); await kept(); return x; }, item = async (id: string | null | undefined): Promise<Row | null> => id ? (await findAll(env.DB, [id])).get(id) ?? null : null;
  const me = {
    env, rows, asked: s.asked, item, c, keep, kept, says: (p: Plan | null) => { s.answer = { plan: p }; },
    /** looked at, checked, and put in place */
    async across(now = NOW) { const row = await me.look(now); return put(await bringRoute(c(now), row)); },
    /** read again before the switch, as Fitness does: what's there now has a row that waits, and one that made something keeps its own */
    async look(now = NOW) { const read = await readRoute(c(now)); assert.ok(read); const row = keep({ ...rows.get(`${read.ref}/${read.version}`) ?? rowOf(c(now), read), state: 'copied' }); assert.ok('item' in checkRoute(row.raw)); await kept(); return row; },
    async back(now = '2026-12-24T09:00:00Z') { for (const r of [...rows.values()]) await put(await backRoute(c(now), r)); }, /** `backwards`: a version's name says nothing of when it was saved, so they may come in either order */
    again: async (now = '2026-12-25T09:00:00Z', backwards = false) => { await kept(); const all = [...rows.values()].filter((x) => x.state === 'copied'); for (const r of backwards ? all.reverse() : all) await put(await bringRoute(c(now), r)); },
    later: async (now = '2026-12-24T10:00:00Z') => { const x = await laterRoute(c(now), [...rows.values()]); return x && put(x); },
    live: async (type: string) => (await env.DB.prepare('SELECT * FROM items WHERE type = ?1 AND deleted IS NULL ORDER BY starts, title').bind(type).all<Row>()).results,
  };
  return me;
}
const ride = (o: Partial<NewItem> = {}, data: object = {}): NewItem => ({ type: 'activity', title: 'Endurance', starts: `${DAY}T10:00:00Z`, ends: `${DAY}T12:00:00Z`, data: { sport: 'ride', planned: true, minutes: 120, ...data }, ...o } as NewItem);
const good = (p: Plan) => { const r = checkRoute(JSON.stringify(p)); assert.ok('item' in r, 'say' in r ? r.say : ''); Checked.parse(r.item); return { ...r, data: r.item.data as ReturnType<typeof dataOf<'document'>> }; };
const why = (p: unknown) => { const r = checkRoute(typeof p === 'string' ? p : JSON.stringify(p)); assert.ok('say' in r, 'it was let through'); return r.say; };

/* ---- reading it ---- */
test('it’s asked for as the person, and given whole', async () => {
  const s = stage(); const r = await readRoute(s.c()); assert.deepEqual([r!.ref, r!.version, JSON.parse(r!.raw)], ['r-loop-0001', 'v-1', JSON.parse(JSON.stringify(plan()))]); assert.equal(s.asked[0]!.path, '/api/fitness/routes/plan'); assert.equal(s.asked[0]!.owner, 'g1', 'so that it’s refused if the sign-in is someone else’s'); assert.match(s.asked[0]!.cookie!, /=c$/);
});
test('one kept from before they had versions still comes', async () => { const s = stage(); s.says({ ...plan(), version: undefined } as never); const { row } = await s.across(); assert.deepEqual([row.part, row.state], ['', 'here']); assert.equal(await s.later(), null); s.says(plan({ version: 'v-2' })); assert.equal((await s.later())!.row.state, 'left'); });
test('nobody’s: no plan is no route, and no row', async () => { assert.equal(await readRoute(stage(null).c()), null); });
test('away, signed out, slow or cut short is never “no plan”', async (t) => {
  const code = async (a: unknown) => { const { GEN1 } = older(a); return readRoute(ctx(envWith({ GEN1 } as never), live, NOW)).then((r) => assert.fail(`it said ${JSON.stringify(r)}`), (e: { code?: string }) => e.code); }, html = new Response('<html>Back soon</html>', { headers: { 'content-type': 'text/html' } }), is = (status: number) => Response.json({ error: 'No' }, { status });
  assert.equal(await code(new Error('gone')), 'source_down'); assert.equal(await code(is(503)), 'source_down'); assert.equal(await code(is(401)), 'source_signed_out'); assert.equal(await code(is(429)), 'slow_down'); assert.ok(await code(is(404))); assert.equal(await code(html), 'source_down');
  assert.equal(await code(new Response('{"plan":{"route":{"id":"r-lo')), 'source_down', 'half an answer'); for (const a of [{}, [], 'x', { plan: 'x' }, { plan: {} }, { plan: { route: {}, version: 'v' } }, { plan: false }, { plan: { ...plan(), version: 7 } }, { plan: undefined }]) assert.equal(await code(a), 'source_down', JSON.stringify(a));
  assert.equal(await readRoute(ctx(envWith(), live, NOW)).catch((e: { code: string }) => e.code), 'source_down', 'not joined to it here'); assert.equal(await readRoute(ctx(stage().env, someone, NOW)).catch((e: { code: string }) => e.code), 'source_signed_out', 'no sign-in there to ask with');
  t.mock.method(AbortSignal, 'timeout', () => { const x = new AbortController(); setTimeout(() => x.abort(new DOMException('slow', 'TimeoutError')), 20); return x.signal; }); const slow = { fetch: (_: unknown, init: RequestInit) => new Promise((_y, no) => init.signal!.addEventListener('abort', () => no(init.signal!.reason))) };
  assert.equal(await readRoute(ctx(envWith({ GEN1: slow } as never), live, NOW)).catch((e: { code: string }) => e.code), 'source_down');
});

/* ---- what it becomes ---- */
test('a loop of 48 km with heights', () => {
  const r = good(plan()), d = r.data; assert.equal(r.item.title, 'Cycling loop, 48 km'); assert.deepEqual([r.day, r.time, r.tz], [DAY, '09:30', 'Europe/London']); assert.deepEqual([d.kind, d.by, d.made], ['route', 'road', 'older']); assert.ok(Math.abs(d.distance! - 48000) < 100); assert.ok(Math.abs(d.climb! - 120) <= 6);
  assert.equal(d.heights!.length, 500); assert.ok(Math.abs(Math.max(...d.heights!) - 100) < .5); const line = decode(d.line!); assert.equal(line.length, LOOP.length); for (const [i, p] of line.entries()) assert.ok(apart(p, [LOOP[i]![1], LOOP[i]![0]]) < 1);
  assert.deepEqual(d.through, [{ lat: LOOP[0]![1], lon: LOOP[0]![0], at: 0 }], 'a loop is planned from where it starts'); for (const k of ['ground', 'busy', 'turns', 'stops']) assert.ok(!(k in d), k);
});
test('one through eight places keeps them in order, with how far along each is, and its name is only ever words', () => {
  const p = plan({}, pins()), r = good(p), d = r.data, along = alongs(LOOP.map(([lon, lat]) => [lat, lon])); assert.equal(r.item.title, 'Café <b>ride</b>, 48 km'); assert.equal(d.by, 'gravel'); assert.equal(d.through!.length, 10);
  assert.deepEqual(d.through!.map((t) => t.at), [0, ...AT.map((i) => Math.round(along[i]!)), d.distance]); assert.deepEqual([d.through![1]!.lat, d.through![1]!.lon], [LOOP[AT[0]!]![1], LOOP[AT[0]!]![0] + .0002], 'where they put it, not where the road was'); assert.deepEqual([d.through![9]!.lat, d.through![9]!.lon], [LOOP[0]![1], LOOP[0]![0]]);
  const one = good(plan({}, pins({ returnToStart: false, pinIndices: [...AT.slice(0, 7), 1200] }))).data.through!; assert.equal(one.length, 9); assert.equal(one[8]!.at, d.distance, 'one way, it ends at the last');
});
test('what it was planned for', () => {
  const by = (r: Partial<Route>) => good(plan({}, r)).data.by; assert.equal(by({ surface: 'gravel' }), 'gravel'); assert.equal(by({ surface: 'mtb', roadPreference: 'quiet' }), 'mtb'); assert.equal(by({ roadPreference: 'quiet' }), 'quiet'); assert.equal(by({ roadPreference: 'main' }), 'road'); assert.equal(by({ surface: 'mixed' }), 'road');
});
test('one from a file has no places to plan it from again', () => { const d = good(plan({}, { source: 'imported-gpx', name: 'Coast path 40 km' })); assert.ok(!('through' in d.data)); assert.equal(d.item.title, 'Coast path 40 km', 'a name that says how long it is isn’t made to say it twice'); });
test('one without heights has none, and no climbing is made up', () => { const d = good(plan({}, { coords: loop(48, 1200, null), ascent: null })).data; assert.ok(!('heights' in d) && !('climb' in d)); assert.equal(d.distance! > 47900, true); });
test('one that can’t be ridden, or read, says why in words and never where', () => {
  const gap = [...LOOP.slice(0, 300), ...LOOP.slice(400)] as Coords; assert.equal(why(plan({}, { coords: gap })), 'There’s a gap of 4 km in the middle of this.'); assert.match(why(plan({}, { coords: LOOP.slice(0, 2) })), /at least 100 m/); assert.match(why(plan({}, { coords: [] })), /no line/); assert.match(why(plan({}, { coords: [[400, 0, 0], [400, 0, 1]] })), /isn’t anywhere on the map/);
  for (const x of ['', '{', 'null', '[]', '{}', '{"route":null}', { ...plan(), day: 'Sunday' }, { ...plan(), day: '2026-02-31' }, { ...plan(), time: '9.30' }, plan({}, { coords: 'x' as never }), plan({}, { coords: [null, 'x'] as never }), plan({}, { coords: [[null, null, null], [0, 51, 0]] as never }), plan({}, pins({ pins: [['a', 'b']] as never, pinIndices: [3] })), plan({}, pins({ pinIndices: [1, 2] })), plan({}, pins({ pinIndices: AT.map((i) => i + 5000) }))]) { const say = why(x); assert.match(say, /^[A-Z].*\.$/); assert.doesNotMatch(say, /\d\.\d{2}/); }
});
test('the comparison finds a line that’s been moved, cut, turned round, stretched or lost its heights or a place', () => {
  const p = plan({}, pins()), { item } = good(p), route = p.route, d = item.data as { heights: number[]; distance: number; through: unknown[] }; assert.equal(compared(route, item), null);
  const pts = LOOP.map(([lon, lat]) => [lat, lon] as [number, number]), swap = (line: Line) => ({ ...item, data: { ...d, line: encode(line) } }) as NewItem;
  assert.equal(compared(route, swap(pts)), null); assert.match(compared(route, swap(pts.map((x, i) => i === 600 ? [x[0] + .00005, x[1] + .00005] : x)))!, /line/, 'one point, six metres off'); assert.equal(compared(route, swap(pts.map((x, i) => i === 600 ? [x[0] + .00001, x[1]] : x))), null, 'or one');
  assert.match(compared(route, swap(pts.slice(0, -40)))!, /line/); assert.match(compared(route, swap(pts.filter((_, i) => i < 500 || i > 540)))!, /line/, 'a corner cut off'); assert.match(compared(route, swap(pts.toReversed()))!, /line/); assert.match(compared(route, swap([]))!, /line/);
  assert.match(compared(route, { ...item, data: { ...d, distance: d.distance * 1.02 } } as NewItem)!, /length/); assert.match(compared(route, { ...item, data: { ...d, heights: d.heights.map((h) => h + 3) } } as NewItem)!, /height/); assert.match(compared(route, { ...item, data: { ...d, heights: undefined } } as NewItem)!, /height/); assert.match(compared(route, { ...item, data: { ...d, through: d.through.slice(1) } } as NewItem)!, /place/);
});
test('the longest there can be is compared in a moment', () => { const coords = loop(200, 11_999), p = plan({}, { coords }), t = performance.now(); good(p); assert.ok(performance.now() - t < 1500); });

/* ---- at the switch ---- */
test('with no ride that day, the route comes with a ride at its day and time', async () => {
  const s = stage(), { row, hold, writes } = await s.across(); assert.equal(writes.length, 2); const route = (await s.item(row.item))!, more = JSON.parse(row.more) as { ride: string; rideHere: number; madeRide: boolean }, made = (await s.item(more.ride))!;
  assert.match(route.id, /^itm_rt1-[\w-]{20,}$/); assert.deepEqual([route.source, route.ref, route.owner, route.space, route.version, row.here, row.state, row.error], ['inflite', null, 'acc_ada', 'acc_ada', 1, 1, 'here', null]); assert.equal(hold, made.id); assert.deepEqual([more.rideHere, more.madeRide], [1, true]);
  assert.deepEqual([made.title, made.starts, made.source], ['Cycling loop', Date.parse(`${DAY}T09:30:00Z`), 'inflite']); const d = dataOf<'activity'>(made); assert.deepEqual([d.sport, d.planned, d.route], ['ride', true, route.id]); assert.equal(d.minutes, 140); assert.equal(made.ends! - made.starts!, 140 * 60e3); assert.equal(d.distance, dataOf<'document'>(route).distance);
  assert.doesNotMatch(route.id + made.id, /g1|loop-0001/, 'neither says whose it was, or its old name');
});
test('one ride planned that day is given it, and held where it is', async () => {
  const s = stage(), mine = await add(s.env, ada, ride({}, { notes: 'Easy' })); await add(s.env, ada, ride({ title: 'Turbo' }, { indoor: true })); await add(s.env, ada, ride({ title: 'Run' }, { sport: 'run' })); await add(s.env, ada, ride({ title: 'The day after', starts: '2026-12-28T00:00:00Z', ends: '2026-12-28T01:00:00Z' })); await add(s.env, ada, ride({ title: 'Been' }, { planned: false, done: true })); await add(s.env, ada, ride({ title: 'Ticked' }, { done: true })); await add(s.env, { ...someone, account: 'acc_tom' }, ride({ title: 'Tom’s' }));
  const { row, hold } = await s.across(), now = (await s.item(mine.id))!; assert.equal(hold, mine.id); assert.deepEqual(dataOf(now), { sport: 'ride', planned: true, minutes: 120, notes: 'Easy', route: row.item }); assert.deepEqual([now.version, now.title, now.starts], [mine.version + 1, 'Endurance', Date.parse(`${DAY}T10:00:00Z`)]); assert.deepEqual(JSON.parse(row.more), { ride: mine.id, rideHere: now.version, madeRide: false }); assert.equal((await s.live('activity')).length, 7, 'nothing made beside it');
});
test('one that’s only on the day, with no time, is that day’s ride too', async () => { const s = stage(), mine = await add(s.env, ada, ride({ starts: undefined, ends: undefined, allDay: DAY })); assert.equal((await s.across()).hold, mine.id); });
test('one in a space they may only look at is left as it is there, and none is made beside it; where they may change it, it’s given it', async () => {
  for (const [role, given] of [['view', false], ['edit', true]] as const) {
    const s = stage(); await shared(s.env, 'spc_club', 'Club', [[maya, 'owner'], [ada, 'edit']]); const club = await add(s.env, ada, ride({ title: 'Club ride', space: 'spc_club' } as never)); await s.env.DB.prepare('UPDATE members SET role = ?2 WHERE account = ?1').bind(ada.account, role).run();
    const { row } = await s.across(), now = (await s.item(club.id))!; assert.equal(dataOf<'activity'>(now).route, given ? row.item! : undefined); assert.equal(now.version, club.version + Number(given)); assert.equal((await s.live('activity')).length, 1); assert.ok(await s.item(row.item), 'the route itself is here');
    await s.env.DB.prepare("UPDATE members SET role = 'view' WHERE account = ?1").bind(ada.account).run(); await s.back(); assert.equal((await s.item(club.id))!.version, now.version, 'nor is it changed on the way back');
  }
});
test('with two rides that day it isn’t guessed which: one more is made', async () => { const s = stage(); await add(s.env, ada, ride()); await add(s.env, ada, ride({ title: 'Club', starts: `${DAY}T14:00:00Z`, ends: `${DAY}T15:00:00Z` })); const { row } = await s.across(); assert.equal(JSON.parse(row.more).madeRide, true); assert.equal((await s.live('activity')).filter((r) => dataOf<'activity'>(r).route).length, 1); });
test('a ride that has a route they chose here keeps it, and isn’t doubled', async () => { const s = stage(), other = await add(s.env, ada, checkRouteItem('Mine')), mine = await add(s.env, ada, ride({}, { route: other.id })), { row, hold } = await s.across(); assert.equal(hold, undefined); assert.equal(dataOf<'activity'>((await s.item(mine.id))!).route, other.id); assert.deepEqual([JSON.parse(row.more), (await s.live('activity')).length, row.state], [{}, 1, 'here']); });
const checkRouteItem = (name: string): NewItem => ({ ...good(plan({}, { name, coords: loop(20) })).item });
test('a day that’s gone brings only the route, and so does a time that’s gone today', async () => {
  for (const p of [plan({ day: '2026-12-20' }), plan({ day: '2026-12-23', time: '05:00' })]) { const s = stage(p), { row, hold } = await s.across(); assert.equal(hold, undefined); assert.deepEqual([(await s.live('document')).length, (await s.live('activity')).length, row.state], [1, 0, 'here']); }
  const s = stage(plan({ day: '2026-12-23', time: '10:00' })); assert.ok((await s.across()).hold, 'still to come today');
});
test('its day and time are by the clocks it was planned on', async () => {
  const s = stage(plan({ day: '2026-12-23', time: '20:00', tz: 'America/New_York' })), { hold } = await s.across('2026-12-24T00:30:00Z'); assert.equal((await s.item(hold!))!.starts, Date.parse('2026-12-24T01:00:00Z'), 'there it’s still the 23rd'); const u = stage(plan({ tz: 'Mars/Olympus' })); assert.equal((await u.item((await u.across()).hold!))!.starts, Date.parse(`${DAY}T09:30:00Z`));
});
test('twice is once', async () => {
  const s = stage(), first = await s.across(), before = JSON.stringify([await s.live('document'), await s.live('activity')]), again = await bringRoute(s.c('2026-12-23T09:00:00Z'), first.row); assert.deepEqual([again.writes, again.row, again.hold], [[], first.row, first.hold]);
  s.rows.clear(); await s.kept(); const lost = await bringRoute(s.c(), { ...rowOf(s.c(), (await readRoute(s.c()))!), state: 'copied' }); assert.deepEqual([lost.writes, lost.row.item, lost.row.here, lost.hold], [[], first.row.item, 1, first.hold], 'its row lost, and not what it made'); assert.equal(JSON.stringify([await s.live('document'), await s.live('activity')]), before);
});
test('one that can’t be brought is stuck, with why', async () => { const s = stage(plan({}, { coords: [...LOOP.slice(0, 300), ...LOOP.slice(400)] as Coords })), r = await bringRoute(s.c(), { ...rowOf(s.c(), (await readRoute(s.c()))!), state: 'copied' }); assert.deepEqual([r.writes, r.row.state, r.row.error, r.row.item], [[], 'stuck', 'There’s a gap of 4 km in the middle of this.', null]); });
test('changed there before the switch, the newer one comes and nothing of the first', async () => { const s = stage(); await readRoute(s.c()); s.says(plan({ version: 'v-2', time: '11:00' }, { name: 'Flatter loop' })); const { hold } = await s.across(); assert.deepEqual([(await s.live('document')).map((r) => r.title), (await s.item(hold!))!.starts], [['Flatter loop, 48 km'], Date.parse(`${DAY}T11:00:00Z`)]); });

/* ---- afterwards ---- */
test('nothing new there is nothing to do, and so is no plan', async () => { const s = stage(); await s.across(); assert.equal(await s.later(), null); s.says(null); assert.equal(await s.later(), null); assert.equal((await s.live('document')).length, 1); });
test('saved again there with only its time changed, it’s noted and nothing here moves', async () => {
  const s = stage(), { hold } = await s.across(); s.says(plan({ version: 'v-2', time: '15:00' })); const r = (await s.later())!; assert.deepEqual([r.writes, r.row.state, r.row.part, r.row.item], [[], 'left', 'v-2', null]); assert.equal((await s.item(hold!))!.starts, Date.parse(`${DAY}T09:30:00Z`)); assert.equal(await s.later(), null, 'and it’s not looked at again');
  s.says(plan({ version: 'v-3' }, { id: 'r-other-0009' })); assert.equal((await s.later())!.row.state, 'left', 'the same line under another name');
});
test('another line there is one more route, whether its id is new or not, and no ride', async () => {
  const s = stage(), first = await s.across(); s.says(plan({ version: 'v-2' }, { coords: loop(30), name: 'Shorter' })); const same = (await s.later())!; assert.equal(same.row.state, 'here'); assert.notEqual(same.row.item, first.row.item); s.says(plan({ version: 'v-3' }, { id: 'r-other-0009', coords: loop(20), name: 'Shortest' })); const other = (await s.later())!; assert.notEqual(other.row.item, same.row.item);
  assert.deepEqual((await s.live('document')).map((r) => r.title), ['Cycling loop, 48 km', 'Shorter, 30 km', 'Shortest, 20 km']); assert.equal((await s.live('activity')).length, 1); assert.equal((await s.item(first.row.item))!.version, 1); s.says(plan({ version: 'v-4' }, { coords: loop(30) })); assert.equal((await s.later())!.row.state, 'left', 'like the second');
  s.says(plan({ version: 'v-5' }, { coords: [...LOOP.slice(0, 300), ...LOOP.slice(400)] as Coords })); const bad = (await s.later())!; assert.deepEqual([bad.writes, bad.row.state], [[], 'stuck']); assert.match(bad.row.error!, /gap/); assert.equal(await s.later(), null);
});
test('a later one whose row was lost isn’t made twice, or brought back when it was removed', async () => {
  const s = stage(); await s.across(); s.says(plan({ version: 'v-2' }, { coords: loop(30) })); const { row } = (await s.later())!, lose = () => { s.rows.delete('r-loop-0001/v-2'); }; lose(); const again = (await s.later())!; assert.deepEqual([again.writes, again.row.item, again.row.here], [[], row.item, 1]); await remove(ctx(s.env, ada, '2026-12-24T12:00:00Z'), row.item!, 1); lose(); const gone = (await s.later())!; assert.deepEqual([gone.writes, gone.row.state, gone.row.here], [[], 'here', 0]);
});
test('one removed here stays removed, whatever’s done there or here', async () => {
  const s = stage(), { row } = await s.across(); await remove(ctx(s.env, ada, '2026-12-23T12:00:00Z'), row.item!, 1); s.says(plan({ version: 'v-2', time: '15:00' })); assert.equal((await s.later())!.row.state, 'left'); await s.back(); assert.equal(s.rows.get('r-loop-0001/v-1')!.out, null, 'it wasn’t going back that removed it'); await s.again(); assert.ok((await s.item(row.item))!.deleted);
  const u = stage(), first = await u.across(); await remove(ctx(u.env, ada, '2026-12-23T12:00:00Z'), first.row.item!, 1); u.rows.clear(); await u.kept(); const r = await bringRoute(u.c(), { ...rowOf(u.c(), (await readRoute(u.c()))!), state: 'copied' }); assert.deepEqual([r.writes, r.row.state, r.hold], [[], 'here', undefined], 'and no ride’s given one that’s gone');
});
test('away afterwards, it isn’t taken for no plan', async () => { const s = stage(); await s.across(); const { GEN1 } = older(new Error('gone')); await assert.rejects(laterRoute(ctx({ ...s.env, GEN1 } as Env, live, NOW), [...s.rows.values()])); });

/* ---- going back, and across again ---- */
test('back: the route and the ride that came with it go to the Bin, and across again they’re as they were', async () => {
  const s = stage(), { row, hold } = await s.across(), was = [(await s.item(row.item))!, (await s.item(hold!))!]; await s.back(); assert.deepEqual([await s.live('document'), await s.live('activity')], [[], []]); const gone = (await s.item(row.item))!, r = s.rows.get('r-loop-0001/v-1')!; assert.deepEqual([gone.version, r.out, r.state], [2, 2, 'copied']); assert.ok(gone.deleted && gone.gone === null, 'it can be put back from there');
  const twice = await backRoute(s.c('2026-12-24T09:30:00Z'), r); assert.deepEqual([twice.writes, twice.row], [[], r]);
  // (thirty days on, what's in the Bin is emptied: it comes back whole all the same)
  await s.env.DB.prepare("UPDATE items SET title = '', data = json_object('kind', 'note') WHERE id = ?1").bind(row.item).run(); await s.again(); const now = [(await s.item(row.item))!, (await s.item(hold!))!]; assert.deepEqual(now.map((x) => [x.title, x.data, x.starts, x.ends, x.deleted]), was.map((x) => [x.title, x.data, x.starts, x.ends, null])); const again = s.rows.get('r-loop-0001/v-1')!; assert.deepEqual([again.state, again.here, again.out], ['here', 3, null]); assert.equal(JSON.parse(again.more).rideHere, 3);
  await s.back('2026-12-26T09:00:00Z'); assert.deepEqual([await s.live('document'), await s.live('activity')], [[], []], 'and back once more');
});
test('back: what they’ve changed here since stays, and across again it’s still theirs', async () => {
  const s = stage(), { row, hold } = await s.across(); await alter(s.env, ada, row.item!, { version: 1, title: 'My loop' }); await alter(s.env, ada, hold!, { version: 1, title: 'With Maya' }); await s.back(); assert.deepEqual([(await s.live('document'))[0]!.title, (await s.live('activity'))[0]!.title, s.rows.get('r-loop-0001/v-1')!.out], ['My loop', 'With Maya', null]);
  await s.again(); assert.deepEqual([(await s.live('document')).map((r) => r.title), (await s.live('activity')).map((r) => r.title)], [['My loop'], ['With Maya']]); await s.back('2026-12-26T09:00:00Z'); assert.equal((await s.live('document')).length, 1, 'not taken for untouched the second time');
});
test('back: a ride that was only given it has it taken off, and given again across', async () => {
  const s = stage(), mine = await add(s.env, ada, ride()), { row } = await s.across(); await alter(s.env, ada, mine.id, { version: 2, title: 'With Tom' }); await s.back(); let now = (await s.item(mine.id))!; assert.deepEqual([now.title, dataOf<'activity'>(now).route, now.deleted], ['With Tom', undefined, null]); await s.again(); now = (await s.item(mine.id))!; assert.equal(dataOf<'activity'>(now).route, row.item); assert.equal((await s.live('activity')).length, 1);
});
test('back: a ride they’ve since given another route keeps that', async () => { const s = stage(), mine = await add(s.env, ada, ride()); await s.across(); const other = await add(s.env, ada, checkRouteItem('Mine')); await alter(s.env, ada, mine.id, { version: 2, data: { route: other.id } } as never); await s.back(); await s.again(); assert.equal(dataOf<'activity'>((await s.item(mine.id))!).route, other.id); });
test('put back by hand and removed again, it stays removed across', async () => {
  const s = stage(), { row } = await s.across(); await s.back(); const id = row.item!, bin = (await s.item(id))!; await commit(s.env.DB, [{ was: bin, now: { ...bin, version: bin.version + 1, deleted: null } }]); await remove(ctx(s.env, ada, '2026-12-24T12:00:00Z'), id, bin.version + 1); await s.again(); assert.ok((await s.item(id))!.deleted); assert.equal(s.rows.get('r-loop-0001/v-1')!.out, null);
});
test('the same for the ride that came with it', async () => {
  const s = stage(), { row, hold } = await s.across(); await s.back(); const bin = (await s.item(hold!))!; await commit(s.env.DB, [{ was: bin, now: { ...bin, version: bin.version + 1, deleted: null } }]); await remove(ctx(s.env, ada, '2026-12-24T12:00:00Z'), hold!, bin.version + 1); await s.again(); assert.ok((await s.item(hold!))!.deleted); assert.equal((await s.item(row.item))!.deleted, null);
});
test('more than one went back, and each comes again without a ride it never had', async () => {
  const s = stage(); await s.across(); s.says(plan({ version: 'v-2' }, { coords: loop(30), name: 'Shorter' })); await s.later(); await s.back(); assert.deepEqual(await s.live('document'), []); await s.again(); assert.equal((await s.live('document')).length, 2); assert.equal((await s.live('activity')).length, 1);
});
test('back, saved there at another time, and across: it’s the one route, with a ride at the new time', async () => {
  const s = stage(), { row, hold } = await s.across(); await s.back(); const had = s.rows.get('r-loop-0001/v-1')!; s.says(plan({ version: 'v-2', time: '13:00' })); s.rows.clear(); await s.kept(); const read = (await readRoute(s.c()))!; s.keep({ ...rowOf(s.c(), read), state: 'copied', item: had.item, out: had.out }); await s.again();
  assert.deepEqual((await s.live('document')).map((r) => r.id), [row.item]); const rides = await s.live('activity'); assert.deepEqual(rides.map((r) => r.starts), [Date.parse(`${DAY}T13:00:00Z`)]); assert.notEqual(rides[0]!.id, hold);
});
const both = async (t: (backwards: boolean) => Promise<void>) => { await t(false); await t(true); };
test('back, saved there on another day, and across with both rows: the one route and one ride, on the new day', () => both(async (backwards) => {
  const s = stage(), { row, hold } = await s.across(); await s.back(); s.says(plan({ version: 'v-2', day: '2026-12-29', time: '13:00' })); await s.look(); await s.again(undefined, backwards);
  assert.deepEqual((await s.live('document')).map((r) => r.id), [row.item]); assert.deepEqual((await s.live('activity')).map((r) => r.starts), [Date.parse('2026-12-29T13:00:00Z')]); assert.ok((await s.item(hold))!.deleted);
  await s.back('2026-12-26T09:00:00Z'); assert.deepEqual([await s.live('document'), await s.live('activity')], [[], []], 'and none of it’s left behind'); await s.again('2026-12-26T10:00:00Z', backwards); assert.deepEqual([(await s.live('document')).length, (await s.live('activity')).map((r) => r.starts)], [1, [Date.parse('2026-12-29T13:00:00Z')]], 'and whole again');
}));
test('back, and another line saved there under the same id: it comes too, and what was here is as it was', () => both(async (backwards) => {
  const s = stage(), { row } = await s.across(); await s.back(); s.says(plan({ version: 'v-2', time: '13:00' }, { coords: loop(30), name: 'Shorter' })); await s.look(); await s.again(undefined, backwards);
  const all = await s.live('document'), shorter = all.find((r) => r.id !== row.item)!; assert.deepEqual(all.map((r) => r.title).sort(), ['Cycling loop, 48 km', 'Shorter, 30 km']); assert.deepEqual((await s.live('activity')).map((r) => [r.title, r.starts, dataOf<'activity'>(r).route]), [['Shorter', Date.parse(`${DAY}T13:00:00Z`), shorter.id]], 'one plan there, one ride here');
}));
test('a route they’d renamed, whose time was changed there while they were back, has one ride', () => both(async (backwards) => {
  const s = stage(), { row } = await s.across(); await alter(s.env, ada, row.item!, { version: 1, title: 'My loop' }); s.says(plan({ version: 'v-2', time: '13:00' })); assert.equal((await s.later())!.row.state, 'left'); await s.back(); await s.look(); await s.again(undefined, backwards);
  assert.deepEqual([(await s.live('document')).map((r) => r.title), (await s.live('activity')).map((r) => r.starts)], [['My loop'], [Date.parse(`${DAY}T13:00:00Z`)]]);
}));
test('a route removed here takes no ride with it: that comes back across', async () => {
  const s = stage(), { row, hold } = await s.across(); await remove(ctx(s.env, ada, '2026-12-23T12:00:00Z'), row.item!, 1); await s.back(); assert.deepEqual(await s.live('activity'), []); await s.again(); assert.deepEqual([(await s.live('activity')).map((r) => r.id), await s.live('document')], [[hold], []]);
  const u = stage(), mine = await add(u.env, ada, ride()), first = await u.across(); await remove(ctx(u.env, ada, '2026-12-23T12:00:00Z'), first.row.item!, 1); await u.back(); await u.again(); assert.equal(dataOf<'activity'>((await u.item(mine.id))!).route, undefined, 'and none is given one that’s gone');
});
test('asked twice with the row it had before, across again, it still goes back whole', async () => {
  const s = stage(); await s.across(); await s.back(); const before = [...s.rows.values()][0]!; await s.again(); const twice = await bringRoute(s.c('2026-12-25T09:00:00Z'), before); assert.deepEqual([twice.writes, twice.row], [[], s.rows.get('r-loop-0001/v-1')]); s.keep(twice.row); await s.back('2026-12-26T09:00:00Z'); assert.deepEqual([await s.live('document'), await s.live('activity')], [[], []]);
});
test('a name nobody can see, and a ride longer than two days, don’t hold it all up', async () => {
  const s = stage(plan({}, { name: '\ud800', coords: loop(48) })), { hold } = await s.across(); assert.equal((await s.item(hold))!.title, 'Planned route');
  const steep = LOOP.map(([a, b], i): [number, number, number] => [a, b, i % 2 ? 300 : 0]), u = stage(plan({}, { coords: steep })); assert.equal(dataOf<'activity'>((await u.item((await u.across()).hold))!).minutes, 2880);
});
test('a row that made nothing has nothing to go back from', async () => { const s = stage(); await s.across(); s.says(plan({ version: 'v-2', time: '15:00' })); const { row } = (await s.later())!, r = await backRoute(s.c(), row); assert.deepEqual([r.writes, r.row], [[], row]); });
test('someone changing it at that very moment is refused whole, and tried again', async () => {
  const s = stage(), { row } = await s.across(), x = await backRoute(s.c(), row); await alter(s.env, ada, row.item!, { version: 1, title: 'My loop' }); await assert.rejects(commit(s.env.DB, x.writes)); assert.equal((await s.live('activity')).length, 1); await s.back(); assert.equal((await s.live('document'))[0]!.title, 'My loop');
});

test('a route says what it was planned for, in a list', () => {
  const d = { distance: 48000, climb: 610 }; assert.equal(wayOf(d), '48 km, 610 m climbing'); assert.equal(wayOf({ ...d, by: 'quiet' }), '48 km, 610 m climbing, mostly quiet lanes'); assert.equal(wayOf({ ...d, by: 'gravel' }), '48 km, 610 m climbing, gravel'); for (const by of ['road', 'mtb'] as const) assert.equal(wayOf({ ...d, by }), '48 km, 610 m climbing'); assert.equal(wayOf({ by: 'gravel' }), 'gravel');
});
