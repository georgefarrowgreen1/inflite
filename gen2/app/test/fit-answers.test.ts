// The stand-in answers are ones the contract would let a service give, there's one for every question, and they agree.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { gunzipSync } from 'node:zlib';
import { FitSettings, Streams, Turns, routes, type RouteName } from '@inflite/contract';
import { TODAY, activity, answers, brief, fresh, older, packed, session, settings } from './fit-answers.ts';

test('each is an answer its route may give, whole: nothing left out, and nothing it doesn’t know of', () => {
  for (const [n, a] of Object.entries(answers)) { const r = (routes[n as RouteName].output as { safeParse(x: unknown): { success: boolean; data?: unknown; error?: unknown } }).safeParse(JSON.parse(JSON.stringify(a))); assert.ok(r.success, `${n}: ${String(r.error)}`); assert.deepEqual(r.data, JSON.parse(JSON.stringify(a)), n); }
  for (const f of [older, fresh]) assert.ok(routes['fitness.get'].output.safeParse(f).success); assert.ok(FitSettings.safeParse(settings).success);
});
test('there’s one for every question the app can ask of Fitness and Astra', () => {
  const asked = Object.entries(routes).filter(([n, r]) => /^\/v2\/(fitness|astra)|^\/v2\/spaces\/\{id\}\/(outings|board)/.test(r.path) && !('raw' in r && r.raw === 'out') || n === 'left.look' || n === 'routes.find' || n === 'routes.along').map(([n]) => n); assert.deepEqual(asked.filter((n) => !(n in answers)), []); assert.deepEqual(Object.keys(answers).filter((n) => !asked.includes(n)), []);
});
test('they’re one person’s week: the session done is the ride that did it, and today’s is today’s', () => {
  assert.equal(session.day, TODAY); assert.equal(activity.id, brief.id); assert.equal(activity.session!.id, 'ses_done'); assert.equal(answers['fitness.week'].days[0]!.sessions[0]!.activity, brief.id); assert.equal(answers['fitness.week'].days[0]!.done[0]!.id, brief.id);
});
test('the samples unpack to what the contract says', () => { const s = Streams.parse(JSON.parse(gunzipSync(packed()).toString())); for (const k of ['t', 'lat', 'lon', 'alt', 'dist', 'power', 'heart', 'cadence'] as const) assert.equal(s[k]!.length, s.n, k); });
test('a roundabout is said without its exit, since the router’s count of them can be short', () => { assert.ok(Turns.safeParse([[2900, 'roundabout']]).success); assert.ok(!Turns.safeParse([[2900, 'roundabout', 2]]).success); });
