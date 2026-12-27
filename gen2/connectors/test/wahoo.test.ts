// Wahoo's own ways: what's asked for and what's spared, being told there's a ride, and putting a workout or a route on someone's computer.
import test from 'node:test'; import assert from 'node:assert/strict';
import { TryLater, type Given, type Workout } from '@inflite/contract';
import wahoo from '../wahoo.ts'; import { minutesFor, planOf, stepsOf } from '../lib/wahoo-plan.ts';
import { fake, later, refuses, signedOut, sync, type Asked, type World } from './fake.ts';

const NOW = Date.parse('2026-12-21T09:00:00Z'), DAY = 864e5, at = (days: number) => new Date(NOW - days * DAY).toISOString(), form = (a: Asked) => Object.fromEntries(new URLSearchParams(a.body)), unpack = (s: string) => Buffer.from(s.split(',')[1]!, 'base64');
const W: Workout = { id: 'ses_1', sport: 'ride', kind: 'threshold', name: 'Two by ten', about: 'At threshold.', steps: [{ kind: 'warmup', secs: 600, from: .5, to: .75 }, { repeat: 2, steps: [{ kind: 'work', secs: 600, from: 1, cad: [85, 95] }, { kind: 'rest', secs: 300, from: .5 }] }, { kind: 'free', secs: 300, from: 0 }, { kind: 'cooldown', secs: 300, from: .6, to: .4 }] };
const workout = (o: Partial<Workout> = {}, more = {}): Given => ({ kind: 'workout', workout: { ...W, ...o }, starts: '2026-12-23T18:00:00.000Z', day: '2026-12-23', ftp: 250, ...more }), route: Given = { kind: 'route', id: 'itm_r', title: 'Over the hill', start: { lat: 54.1, lon: -2.2 }, distance: 40000.4, climb: 512.3, file: new Uint8Array(20000).fill(65) };

test('it signs in with a secret and no PKCE, asks for no more than it uses, and lets go with the person’s own sign-in', () => {
  const s = wahoo.signIn; assert.ok(s.how === 'oauth'); assert.equal(s.pkce, false); assert.equal(s.letsGo, 'delete'); assert.equal(s.revoke, 'https://api.wahooligan.com/v1/permissions'); assert.deepEqual(wahoo.unsigned, ['cdn.wahooligan.com']); assert.ok(!s.scopes.some((x) => /user_write|power_zones/.test(x)));
  assert.deepEqual(wahoo.takes!(undefined), ['workout', 'route']); assert.deepEqual(wahoo.takes!(s.scopes.join(' ')), ['workout', 'route']); assert.deepEqual(wahoo.takes!('user_read workouts_read offline_data routes_read routes_write'), ['route']); assert.deepEqual(wahoo.takes!('user_read'), []);
});
test('it’s told whose there’s something of, and believes only what has both', async () => {
  assert.deepEqual(await wahoo.who!({ api: fake({ web: () => ({ id: 60462, first: 'Ada', last: 'L' }) }) }), { name: 'Ada L', there: '60462' });
  const read = wahoo.rings!.read; assert.deepEqual(read({ event_type: 'workout_summary', webhook_token: 'w', user: { id: 60462 }, workout_summary: {} }), { word: 'w', there: '60462' }); for (const no of [null, 'x', {}, { webhook_token: 'w' }, { user: { id: 1 } }, { webhook_token: 1, user: { id: 1 } }, { webhook_token: 'w', user: { id: '1 OR 1' } }]) assert.equal(read(no), null);
});
test('a plan nobody did isn’t asked about again and again, and one only just done is', async () => {
  const all = [{ id: 1, starts: at(.1), workout_type_id: 0, workout_summary: null }, { id: 2, starts: at(5), workout_type_id: 0, workout_summary: null }, { id: 3, starts: at(6), workout_type_id: 0 }], api = fake({ web: (a) => /workouts\/\d+$/.test(a.url) ? { ...all[Number(a.url.at(-1)) - 1], workout_summary: null } : { workouts: all, total: 3 } });
  assert.equal((await sync(wahoo, api)).items.size, 0); assert.deepEqual(api.asked.filter((a) => /\/\d+$/.test(a.path)).map((a) => a.path), ['/v1/workouts/1', '/v1/workouts/3']);
});
test('all of it is read when Wahoo gives fewer at once than were asked for', async () => {
  const all = Array.from({ length: 70 }, (_, i) => ({ id: i + 1, starts: at(i + 1), workout_type_id: 0, workout_summary: { duration_active_accum: '60' } })), api = fake({ web: (a) => { const p = Number(new URL(a.url).searchParams.get('page')); return { workouts: all.slice((p - 1) * 30, p * 30), total: 70, page: p, per_page: 30 }; } }); assert.equal((await sync(wahoo, api)).items.size, 70);
});
test('recordings wait while there’s little left to ask, so that what’s new and what’s sent has room', async () => {
  const with_ = (left: string) => fake({ web: (a) => a.url.includes('cdn.') ? new Response(new Uint8Array(20)) : new Response(JSON.stringify({ id: 7, starts: at(1), workout_summary: null }), { headers: { 'x-ratelimit-limit': '250, 100, 25', 'x-ratelimit-remaining': left, 'x-ratelimit-reset': '43200, 1800, 120' } }) }), get = (api: ReturnType<typeof fake>) => wahoo.record!({ ref: '7', api });
  const fine = with_('249, 99, 24'); await get(fine); await get(fine); assert.equal(fine.asked.length, 2);
  for (const [left, wait] of [['200, 80, 5', 120], ['200, 30, 5', 1800], ['90, 90, 20', 43200]] as const) { const api = with_(left); await get(api); await assert.rejects(get(api), (e) => later(e) && (e as TryLater).seconds === wait, left); assert.equal(api.asked.length, 1); }
  const none = fake({ web: () => ({ id: 7, starts: at(1), workout_summary: null }) }); await get(none); await get(none); assert.equal(none.asked.length, 2);
});

test('a workout as its computers follow it: every step in full, as shares of what they can hold', () => {
  const p = planOf(W as never, { ftp: 250.4 }) as { header: Record<string, unknown>; intervals: Record<string, unknown>[] }; assert.deepEqual(p.header, { name: 'Two by ten', version: '1.0.0', description: 'At threshold.', workout_type_family: 0, workout_type_location: 1, ftp: 250 }); assert.equal(p.intervals.length, 7);
  assert.deepEqual(p.intervals[0], { name: 'Warm up', exit_trigger_type: 'time', exit_trigger_value: 600, intensity_type: 'wu', targets: [{ type: 'ftp', low: .5, high: .75 }] }); assert.deepEqual(p.intervals[1], { name: 'Interval', exit_trigger_type: 'time', exit_trigger_value: 600, intensity_type: 'active', targets: [{ type: 'ftp', low: .98, high: 1.03 }, { type: 'rpm', low: 85, high: 95 }] }); assert.deepEqual(p.intervals.map((x) => x.intensity_type), ['wu', 'active', 'recover', 'active', 'recover', 'active', 'cd']);
  assert.ok(!('targets' in p.intervals[5]!), 'nothing to hold when it’s as they like'); assert.deepEqual(p.intervals[6]!.targets, [{ type: 'ftp', low: .4, high: .6 }]); assert.equal(stepsOf(W).length, 7); assert.equal(minutesFor(W as never), 50);
  const run = { ...W, sport: 'run' as const, steps: [{ kind: 'work' as const, metres: 1000, from: 1 }] }, r = planOf(run, { run: 250 }) as typeof p; assert.deepEqual([r.header.workout_type_family, r.header.threshold_speed, 'ftp' in r.header], [1, 4, false]); assert.deepEqual(r.intervals[0], { name: 'Interval', exit_trigger_type: 'distance', exit_trigger_value: 1000, intensity_type: 'active', targets: [{ type: 'threshold_speed', low: .98, high: 1.03 }] }); assert.equal(minutesFor(run, 250), 4);
});
/** Wahoo, holding what it's given. */
function holding() { const plans: Record<string, unknown>[] = [], routes: Record<string, unknown>[] = [], workouts: Record<string, unknown>[] = []; let n = 100;
  const web: World = (a) => { const u = new URL(a.url), [, , what, id] = u.pathname.split('/'), all = { plans, routes, workouts }[what as 'plans']!, one = what!.slice(0, -1), f = Object.fromEntries(Object.entries(form(a)).map(([k, v]) => [k.slice(one.length + 1, -1), v]));
    if (a.method === 'GET') return what === 'workouts' ? { workouts, total: workouts.length } : all.filter((x) => x.external_id === u.searchParams.get('external_id')); if (a.method === 'POST') { const x = { id: ++n, ...f }; all.push(x); return Response.json(x, { status: 201 }); } const x = all.find((y) => y.id === Number(id))!; assert.ok(x, 'one that’s there'); return Object.assign(x, f); };
  return { plans, routes, workouts, web }; }
test('a workout sent is a plan on its day, and sent again is the same one', async () => {
  const w = holding(), api = fake({ web: w.web }); await wahoo.give!({ what: workout(), api }); assert.deepEqual([w.plans.length, w.workouts.length], [1, 1]); const [p] = w.plans, [d] = w.workouts; assert.equal(p!.external_id, 'inflite-ses_1'); assert.match(String(p!.file), /^data:application\/json;base64,/); assert.equal(JSON.parse(unpack(String(p!.file)).toString()).intervals.length, 7);
  assert.deepEqual({ ...d, id: 0 }, { id: 0, name: 'Two by ten', workout_token: 'inflite-ses_1-2026-12-23', workout_type_id: '0', starts: '2026-12-23T18:00:00.000Z', minutes: '50', plan_id: String(p!.id) }); assert.ok(api.asked.every((a) => a.url.startsWith('https://api.wahooligan.com/v1/')));
  await wahoo.give!({ what: workout({ name: 'Two by twelve' }), api }); assert.deepEqual([w.plans.length, w.workouts.length, w.workouts[0]!.name], [1, 1, 'Two by twelve']); await wahoo.give!({ what: workout({}, { day: '2026-12-24', starts: '2026-12-24T18:00:00.000Z' }), api }); assert.deepEqual([w.plans.length, w.workouts.length], [1, 2]);
  await assert.rejects(wahoo.give!({ what: workout({ sport: 'swim' }), api }), refuses(/only follows rides and runs/));
});
test('a route sent has its file, where it starts and how far it is, and is kept once', async () => {
  const w = holding(), api = fake({ web: w.web }); await wahoo.give!({ what: route, api }); await wahoo.give!({ what: { ...route, title: 'Over it again' }, api }); assert.equal(w.routes.length, 1); const [r] = w.routes; assert.equal(unpack(String(r!.file)).length, 20000); assert.match(String(r!.file), /^data:application\/vnd\.fit;base64,/);
  assert.deepEqual([r!.external_id, r!.name, r!.start_lat, r!.start_lng, r!.distance, r!.ascent, r!.workout_type_family_id], ['inflite-itm_r', 'Over it again', '54.1', '-2.2', '40000', '512', '0']);
});
test('what goes wrong as it’s sent says what to do', async () => {
  const go = (web: World) => wahoo.give!({ what: route, api: fake({ web }) }); await assert.rejects(go(() => 401), signedOut); await assert.rejects(go(() => 403), refuses(/Disconnect Wahoo, then connect it again/)); await assert.rejects(go(() => 502), later); await assert.rejects(go(() => 429), later); await assert.rejects(go(() => 'hello'), later);
  await assert.rejects(go((a) => a.method === 'GET' ? [] : Response.json({ error: 'File is <b>invalid</b>' }, { status: 422 })), refuses(/^Wahoo couldn’t take it: File is invalid$/)); await assert.rejects(go((a) => a.method === 'GET' ? [] : 422), refuses(/^Wahoo couldn’t take it\.$/));
});
