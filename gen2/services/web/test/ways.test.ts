// Planning a ride for an assistant, all the way through: the places and the ways are pretend, and everything after them is core as it is.
import test from 'node:test'; import assert from 'node:assert/strict';
import { type Actor, type Call } from '@inflite/contract'; import { handle } from '@inflite/server'; import { testActor, tester } from '@inflite/server/testing.ts';
import { encode, lengthOf } from '@inflite/fit/route/line.ts'; import { routeFrom, saidOf } from '../../routes/src/said.ts';
import { handlers } from '../../core/src/handlers.ts'; import { envWith } from '../../core/test/scene.ts';
import { RouteCard } from '../src/cards.ts'; import { OWN, stage } from './fake.ts';

const maya = testActor({ account: 'acc_maya', name: 'Maya' }), claude: Actor = { ...maya, via: 'app', access: 'app_claude', app: 'Claude', acts: 'own', scopes: ['day:read', 'items:read', 'rides:read', 'plans:write'], fresh: false };
const PLACES: Record<string, [string, number, number][]> = { edingthorpe: [['Norfolk', 52.85, 1.44]], holt: [['Dorset', 50.8, -1.98], ['Norfolk', 52.91, 1.09], ['Texas', 32, -98]], blakeney: [['Gloucestershire', 51.76, -2.48], ['Norfolk', 52.95, 1.02]] };
const LINE = Array.from({ length: 40 }, (_, i): [number, number] => [52.85 + Math.sin(i / 6.2) * .05, 1.44 - i * .002]);
async function talk(o: Partial<Actor> = {}, sky: { on?: boolean; pace?: object } = {}, can?: object) {
  const env = envWith(), core = tester('core', handlers, env), found: any[] = [], s = stage({ env: {
    CORE: { call: async (c: Call) => { s.asked.push({ service: 'core', name: c.route, call: c });
      if (c.route === 'weather.find') return { ok: true, body: { places: (PLACES[(c.query as unknown as { q: string }).q.toLowerCase()] ?? []).map(([area, lat, lon]) => ({ label: (c.query as unknown as { q: string }).q, detail: 'England, United Kingdom', area, lat, lon })) } } as never;
      if (c.route === 'weather.places') return { ok: true, body: { places: [{ label: 'Home', home: true, lat: 52.8, lon: 1.4, now: null }] } } as never;
      if (c.route === 'routes.along' && sky.on) { const day = (c.body as unknown as { day: string }).day; return { ok: true, body: { day, zone: 'Europe/London', until: day, updated: null, credit: 'x', warnings: [], spots: (c.body as unknown as { spots: unknown[] }).spots.map(() => ({ hours: Array.from({ length: 24 }, (_, h) => ({ time: `${h}:00`, at: new Date(Date.parse(`${day}T00:00:00Z`) + h * 36e5).toISOString(), temp: 8 + h / 4, rain: h === 11, mm: 0, wind: 20, gust: 33, dir: 270, sky: 'cloud', label: 'x' })) })) } } as never; }
      if (c.route === 'fitness.get' && sky.pace) return { ok: true, body: { pace: sky.pace } } as never;
      return handle('core', handlers, env, c); }, fetch: () => { throw new Error('no bytes here'); } } } });
  s.answers['routes.said'] = (c) => { const b = c.body as any; found.push(b); const ways = (b.loop ? ['Quieter roads', 'Flatter loop'] : [undefined]).map((name, i) => ({ ...(name ? { name } : {}), distance: 90000 + i * 1000, climb: 600 - i * 100, line: encode(LINE), heights: [10, 40, 20, 60, 10], through: b.points.map((_: unknown, n: number) => n * 30000), off: b.points.map(() => 0), ground: [[0, 'paved'], [80000, 'gravel']], busy: [[1000, 3000]] })) as Parameters<typeof saidOf>[0][], way = b.keep && ways[b.keep.pick];
    return { credit: '© OpenStreetMap contributors', ways: ways.map((w) => saidOf(w, b.by, { pace: b.pace, line: b.line })), route: way ? routeFrom(way, b.points, b, b.keep.title) : null }; };
  const be = (more: Partial<Actor>) => { s.people.if2_tok12345 = { ...claude, ...more }; }; be(o);
  const send = async (method: string, params: unknown) => (await s.go(new Request(`${OWN}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer if2_tok12345', ...(can ? { 'mcp-protocol-version': '2026-07-28', 'mcp-method': method, 'mcp-name': (params as { name: string }).name } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: can ? { ...params as object, _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': can } } : params }) }))).json() as Promise<any>;
  return { s, core, env, be, found, tools: async () => ((await send('tools/list', {})).result.tools as { name: string }[]).map((t) => t.name), use: async (name: string, args: unknown) => { const { result: r } = await send('tools/call', { name, arguments: args }); return { out: r.structuredContent as any, text: r.content[0].text as string, isError: !!r.isError }; } };
}
const RIDE = { start: 'Edingthorpe', through: ['Holt', 'Blakeney'], km: 80 };

test('a ride through places, each taken to be the one that’s by the others', async () => {
  const t = await talk(), { out, text } = await t.use('plan_route', RIDE); assert.deepEqual(out.places, [['Edingthorpe', 'Edingthorpe, Norfolk'], ['Holt', 'Holt, Norfolk'], ['Blakeney', 'Blakeney, Norfolk']].map(([asked, found]) => ({ asked, found })));
  assert.deepEqual(t.found[0].points.map((p: any) => p.lat), [52.85, 52.91, 52.95, 52.85], 'and back again'); assert.deepEqual([t.found[0].by, t.found[0].loop], ['quiet', undefined]);
  const [way] = out.ways; assert.deepEqual([way.choice, way.km, way.climb, way.unpaved, way.main_roads], [1, 90, 600, 10, 2]); assert.deepEqual(way.at.map((x: any) => x.km), [30, 60, 90]); assert.match(out.say, /10 km more than they wanted/);
  assert.ok(!text.includes(encode(LINE)) && !/"lat"|"line"/.test(text), 'never where it goes'); assert.deepEqual((await t.core.ok(maya, 'plans.list')).plans, []);
  const other = await t.use('plan_route', { start: 'Holt, Dorset', km: 40 }); assert.deepEqual([other.out.places[0].found, t.found[1].points.length, t.found[1].loop], ['Holt, Dorset', 1, 40000]); assert.deepEqual(other.out.ways.map((w: any) => w.like), ['Quieter roads', 'Flatter loop']);
});
test('how long it takes goes by how fast they ride, and is said to', async () => {
  const slow = await (await talk({}, { pace: { road: 18 } })).use('plan_route', RIDE), usual = await (await talk()).use('plan_route', RIDE); assert.deepEqual([slow.out.ways[0].minutes, usual.out.ways[0].minutes], [325, 270]); assert.match(slow.out.say, /at their own usual speed/); assert.match(usual.out.say, /at an ordinary speed/);
});
test('with a time to set off, it says how the wind and the rain would be on it, and still never where it goes', async () => {
  const t = await talk({ scopes: [...claude.scopes as string[], 'weather:read'] as Actor['scopes'] }, { on: true }), day = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10), starts = `${day}T09:00:00Z`, { out, text } = await t.use('plan_route', { ...RIDE, starts }), w = out.ways[0].weather;
  assert.deepEqual([w.wind, w.gust, w.rain], [20, 33, true]); assert.ok(Math.abs(w.against_km + w.across_km + w.behind_km - lengthOf(LINE) / 1000) < 1); assert.ok(w.against_km > w.behind_km, 'it goes west, into it'); assert.match(w.say, /^Some rain, \d+ to \d+°\. Wind of about 20 km\/h: against them for /);
  assert.ok(!text.includes(encode(LINE)) && !/"lat"|"line"|"heights"/.test(text)); const [asked] = t.s.asked.filter((x) => x.name === 'routes.along'); assert.ok((asked!.call.body as any).spots.every((s: any) => s.lat === Number(s.lat.toFixed(2))));
  assert.match((await t.use('plan_route', { ...RIDE, starts: '2020-01-01T09:00:00Z' })).text, /has gone/); const no = await (await talk({}, { on: true })).use('plan_route', { ...RIDE, starts }); assert.match(no.out.say, /can’t see the weather/); assert.equal(no.out.ways[0].weather, undefined);
  assert.match((await (await talk({ scopes: [...claude.scopes as string[], 'weather:read'] as Actor['scopes'] })).use('plan_route', { ...RIDE, starts: '2099-01-01T09:00:00Z' })).out.say, /no forecast for then/);
});
test('one that shows cards has each way drawn, by how high it goes and how the wind blows', async () => {
  const t = await talk({ scopes: [...claude.scopes as string[], 'weather:read'] as Actor['scopes'] }, { on: true }, { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } }), starts = `${new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10)}T09:00:00Z`, { out, text } = await t.use('plan_route', { start: 'Holt, Norfolk', km: 40, starts });
  assert.deepEqual([out.card, out.open, out.starts, out.ways.length], ['route', `${OWN}/fitness/routes`, starts, 2]); assert.deepEqual(out.ways[0].heights, [10, 40, 20, 60, 10]); assert.ok(out.ways[0].wind.length); assert.ok(RouteCard.safeParse(out).success); assert.doesNotMatch(JSON.stringify(out), /Holt|Norfolk|"lat"|"line"/); assert.match(text, /"choice":1/);
});
test('what can’t be planned says which part of it', async () => {
  const t = await talk(); assert.match((await t.use('plan_route', { start: 'Holt' })).text, /Say how far.*Check “km”/); const nowhere = await t.use('plan_route', { start: 'Holt', through: ['Nowhereton'] }); assert.match(nowhere.text, /no place called “Nowhereton”.*“through\.0”/); assert.ok(nowhere.isError);
  assert.match((await t.use('plan_route', { start: 'home', km: 30 })).text, /can’t see where home is/); t.be({ scopes: [...claude.scopes as string[], 'weather:read'] as Actor['scopes'] }); const home = await t.use('plan_route', { start: 'home', km: 30 }); assert.equal(home.out.places[0].found, 'Home'); assert.ok(!home.text.includes('52.8'));
  t.s.answers['routes.said'] = () => { throw Object.assign(new Error(), {}); }; assert.ok((await t.use('plan_route', RIDE)).isError);
});
test('one that’s kept waits for a yes, and is then in their routes with a ride on it', async () => {
  const t = await talk(), starts = new Date(Date.now() + 3 * 864e5).toISOString(), { out } = await t.use('add_route', { ...RIDE, title: 'North Norfolk', starts }); assert.deepEqual([out.state, out.open], ['waiting', `${OWN}/ask/plan/${out.change}`]);
  const [plan] = (await t.core.ok(maya, 'plans.list')).plans; assert.equal(plan!.steps[0]!.say, 'Add the route “North Norfolk” to your own things, where only you can see it. It’s 90 km, with 600 m of climbing. It goes from “Edingthorpe” by “Holt” and “Blakeney”.');
  assert.match(plan!.steps[1]!.say, /It’s 90 km, with 600 m of climbing\. With: route “North Norfolk”/); assert.ok(!/not shown|links to/.test(plan!.steps[1]!.say), plan!.steps[1]!.say);
  await t.core.ok(maya, 'plans.approve', { params: { id: out.change } }); const { items } = await t.core.ok(maya, 'items.list', { query: { limit: 10 } }), way = items.find((i) => i.type === 'document')!, ride = items.find((i) => i.type === 'activity')!; assert.deepEqual([(way.data as any).kind, (way.data as any).made, (way.data as any).through.length], ['route', 'planned', 4]); assert.deepEqual([(ride.data as any).route, ride.links, ride.starts], [way.id, [way.id], starts]);
  const did = await t.use('check_change', { change: out.change }); assert.deepEqual([did.out.state, did.out.page], ['done', `${OWN}/fitness/routes/${way.id}`]);
  const { out: all, text } = await t.use('list_routes', {}); assert.deepEqual(all.kept, [{ id: way.id, title: 'North Norfolk', distance: 90000, climb: 600, by: 'quiet', through: ['Edingthorpe', 'Holt', 'Blakeney'], open: `${OWN}/fitness/routes/${way.id}` }]); assert.ok(!/"line"|"lat"/.test(text)); assert.ok(all.astra.length > 40); assert.ok(all.astra.every((r: any) => r.title && r.distance > 0 && r.climb >= 0));
  const some = (await t.use('list_routes', { q: 'riviera' })).out; assert.equal(some.kept.length, 0); assert.ok(some.astra.length && some.astra.length < 6); assert.match(some.astra[0].open, /\/astra\/ride\?route=/);
  assert.match((await t.use('add_route', { ...RIDE, choice: 2 })).text, /only one way/); assert.match((await t.use('add_route', { ...RIDE, starts: '2020-01-01T09:00:00Z' })).text, /has gone/);
});
test('a route goes on a ride that’s planned already: a new one, or one they have, in place of any it had', async () => {
  const t = await talk(), make = async (i: object) => (await t.core.ok(maya, 'items.make', { body: i as never })).item, read = async (id: string) => (await t.core.ok(maya, 'items.get', { params: { id } })).item, yes = async (id: string) => t.core.ok(maya, 'plans.approve', { params: { id } }), lines = async (id: string) => (await t.core.ok(maya, 'plans.list')).plans.find((p) => p.id === id)!.steps.map((x) => x.say);
  const day = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10), note = await make({ type: 'document', title: 'Kit', data: { kind: 'note', body: '<p>x</p>' } }), ride = await make({ type: 'activity', title: 'Long ride', allDay: day, links: [note.id], data: { sport: 'ride', planned: true, minutes: 180 } });
  const a = await t.use('add_route', { ...RIDE, title: 'North Norfolk', session: ride.id }); assert.ok(!a.isError, a.text); assert.equal(a.out.state, 'waiting', a.text); assert.equal((await lines(a.out.change))[1], 'Change “Long ride”: set its route to “North Norfolk”.'); await yes(a.out.change);
  const one = await read(ride.id), first = (one.data as any).route; assert.deepEqual(one.links, [note.id, first]); assert.equal(one.allDay, day);
  await t.core.ok(maya, 'plans.approve', { params: { id: (await t.use('add_route', { ...RIDE, title: 'The coast' })).out.change } }); const other = (await t.use('list_routes', { q: 'coast' })).out.kept[0].id;
  const b = await t.use('change_item', { id: ride.id, version: one.version, route: other, starts: `${day}T09:00:00.000Z` }); assert.ok(!b.isError, b.text); assert.equal(b.out.state, 'waiting', b.text); assert.match((await lines(b.out.change))[0]!, /change its route to “The coast”\.$/); assert.ok(!/linked|not shown/.test((await lines(b.out.change))[0]!)); await yes(b.out.change);
  const two = await read(ride.id); assert.deepEqual([(two.data as any).route, two.links, two.starts, two.ends], [other, [note.id, other], `${day}T09:00:00.000Z`, `${day}T12:00:00.000Z`]);
  const task = await make({ type: 'task', title: 'Pump', data: {} }), run = await make({ type: 'activity', title: 'Run', allDay: day, data: { sport: 'run', planned: true } }), change = (i: object) => t.use('change_item', { version: 1, ...i });
  for (const [r, why] of [[await change({ id: run.id, route: other }), /Only a ride that’s planned/], [await change({ id: ride.id, version: two.version, route: note.id }), /isn’t one of their routes/], [await change({ id: task.id, route: other }), /isn’t something it has/], [await t.use('add_route', { ...RIDE, session: run.id }), /Only a ride that’s planned/], [await t.use('add_route', { ...RIDE, session: ride.id, starts: `${day}T09:00:00Z` }), /not both/]] as const) { assert.ok(r.isError); assert.match(r.text, why); }
  // (one it can't see isn't there, and its name is never said)
  const hid = await make({ type: 'document', title: 'ZEBRA lanes', data: { kind: 'folder' } }); const h = await change({ id: ride.id, version: two.version, route: hid.id }); assert.ok(h.isError); assert.ok(!h.text.includes('ZEBRA'), h.text);
});
test('only one that’s let see training plans a route, and only one that may put things forward keeps it', async () => {
  const t = await talk({ scopes: ['rides:read'] }); assert.deepEqual((await t.tools()).filter((n) => /route/.test(n)).sort(), ['list_routes', 'plan_route']); assert.ok(!(await t.use('plan_route', RIDE)).isError); assert.ok((await t.use('add_route', RIDE)).isError);
  t.be({ scopes: ['items:read', 'plans:write'] }); assert.deepEqual((await t.tools()).filter((n) => /route/.test(n)), []); for (const n of ['plan_route', 'add_route', 'list_routes']) assert.ok((await t.use(n, n === 'list_routes' ? {} : RIDE)).isError, n);
  // (a route that's in a space it wasn't let into isn't there for it)
  t.be({ held: 'person' }); assert.match((await t.use('plan_route', RIDE)).text, /paused/);
});
