// Time that's free: what's left of the days once what's on is taken out, and what counts as being on.
import test, { mock } from 'node:test'; import assert from 'node:assert/strict';
import type { Actor, NewItem } from '@inflite/contract'; import { tester } from '@inflite/server/testing.ts';
import { gaps } from '../src/gaps.ts'; import { handlers } from '../src/handlers.ts';
import { ada, add, at, envWith, maya, shared, tom } from './scene.ts';

const H = 36e5, h = (n: number) => n * H, on = (a: number, b: number) => ({ at: h(a), until: h(b) }), day = [{ from: h(9), to: h(17) }];
const free = (busy: { at: number; until: number }[], ms = H, w = day) => gaps(busy, w, ms).map((g) => [g.start / H, g.end / H]);
test('gaps: what’s left, long enough, in order', () => {
  assert.deepEqual(free([]), [[9, 17]]); assert.deepEqual(free([on(10, 11), on(11, 12)]), [[9, 10], [12, 17]], 'back to back'); assert.deepEqual(free([on(11, 14), on(10, 12), on(11.5, 12)]), [[9, 10], [14, 17]], 'overlapping, in any order');
  assert.deepEqual(free([on(9.5, 16.5)]), []); assert.deepEqual(free([on(10, 16)], H), [[9, 10], [16, 17]], 'just long enough'); assert.deepEqual(free([on(0, 30)]), []); assert.deepEqual(free([on(7, 9), on(17, 18)]), [[9, 17]]); assert.deepEqual(free([on(16, 34)], H, [...day, { from: h(33), to: h(41) }]), [[9, 16], [34, 41]], 'over midnight, it’s in both days');
  assert.deepEqual(gaps([], [], H), []); assert.deepEqual(gaps([], [{ from: h(5), to: h(4) }], H), []);
});
const app: Actor = { ...maya, via: 'app', access: 'app_1', scopes: ['day:read'], fresh: false };
/** With no room round anything, but where a test says what she likes. */
const stage = async (run: (s: { likes(body: object): Promise<void>; put(item: object, who?: Actor, ref?: string): Promise<unknown>; ask(q: object, who?: Actor): Promise<string[][]>; code(q: object): Promise<string> }) => Promise<void>, now = '2026-12-01T06:00:00Z') => {
  const env = envWith(), core = tester('core', handlers, env); mock.timers.enable({ apis: ['Date'], now: Date.parse(now) });
  try { await shared(env, 'spc_home', 'Home', [[maya, 'owner'], [tom, 'edit']]); for (const as of [maya, tom]) await core.ok(as, 'likes.set', { body: { room: 0 } }); await run({ likes: async (body) => { await core.ok(maya, 'likes.set', { body: body as never }); }, put: (item, who = maya, ref) => add(env, who, { type: 'event', title: 'Busy', data: {}, ...item } as NewItem, ref ? { source: 'mail', ref } : {}), ask: async (q, who = app) => (await core.ok(who, 'day.gaps', { query: { from: '2026-12-21', to: '2026-12-21', minutes: 60, ...q } })).gaps.map((g) => [g.start.slice(5, 16), g.end.slice(5, 16)]), code: async (q) => { try { const r = await core.call(app, 'day.gaps', { query: { from: '2026-12-21', to: '2026-12-21', minutes: 60, ...q } }); return r.ok ? 'ok' : r.error.code; } catch { return 'bad_request'; } } }); } finally { mock.timers.reset(); }
};
test('a day’s free time: events, repeats and bookings are in the way, and what’s on all day isn’t', () => stage(async ({ put, ask }) => {
  await put({ starts: at('2026-12-21', '09:00'), ends: at('2026-12-21', '10:00') }); await put({ starts: at('2026-12-14', '12:00'), ends: at('2026-12-14', '13:00'), data: { repeat: { every: 'week' } } }); await put({ allDay: '2026-12-21' }); await put({ type: 'task', data: { due: at('2026-12-21', '15:00') } }); await put({ starts: at('2026-12-21', '18:00') });
  await put({ type: 'trip', title: 'York', data: { parts: [{ id: 'a', kind: 'train', title: 'To York', starts: at('2026-12-21', '14:00'), ends: at('2026-12-21', '16:00') }, { id: 'b', kind: 'stay', title: 'The inn', starts: at('2026-12-21', '16:00'), ends: at('2026-12-22', '10:00') }] } });
  assert.deepEqual(await ask({}), [['12-21T08:00', '12-21T09:00'], ['12-21T10:00', '12-21T12:00'], ['12-21T13:00', '12-21T14:00'], ['12-21T16:00', '12-21T18:00'], ['12-21T18:30', '12-21T20:00']]); assert.deepEqual(await ask({ minutes: 120, after: '10:30', before: '19:00' }), [['12-21T16:00', '12-21T18:00']]);
}));
test('over midnight, and over more than one day, whose last is counted', () => stage(async ({ put, ask }) => {
  await put({ starts: at('2026-12-21', '19:00'), ends: at('2026-12-22', '09:30') }); assert.deepEqual(await ask({ to: '2026-12-22' }), [['12-21T08:00', '12-21T19:00'], ['12-22T09:30', '12-22T20:00']]);
}));
test('something with a time that lasts a day or more is in the way for all of it, and somewhere to sleep, a hired car or a parcel isn’t', () => stage(async ({ put, ask }) => {
  await put({ starts: at('2026-12-21', '09:00'), ends: at('2026-12-22', '12:00') }); assert.deepEqual(await ask({ to: '2026-12-22' }), [['12-21T08:00', '12-21T09:00'], ['12-22T12:00', '12-22T20:00']]); const part = (id: string, kind: string, from: string, to: string) => ({ id, kind, title: kind, starts: at('2026-12-23', from), ends: to.length > 5 ? to : at('2026-12-23', to) });
  await put({ type: 'trip', title: 'York', data: { parts: [part('a', 'stay', '09:00', '17:00'), part('b', 'car', '10:00', '16:00'), part('c', 'train', '18:00', '19:00')] } }); await put({ starts: at('2026-12-23', '11:00'), ends: at('2026-12-23', '13:00') }, maya, 'parcel:1'); assert.deepEqual(await ask({ from: '2026-12-23', to: '2026-12-23' }), [['12-23T08:00', '12-23T18:00'], ['12-23T19:00', '12-23T20:00']]);
  await put({ type: 'trip', title: 'Sydney', data: { parts: [part('a', 'flight', '14:00', at('2026-12-24', '12:00'))] } }); assert.deepEqual(await ask({ from: '2026-12-23', to: '2026-12-24' }), [['12-23T08:00', '12-23T14:00'], ['12-24T12:00', '12-24T20:00']]);
}));
test('the night the clocks go forward has an hour less in it', () => stage(async ({ ask }) => {
  assert.deepEqual(await ask({ from: '2027-03-28', to: '2027-03-28', after: '00:30', before: '02:30' }), [['03-28T00:30', '03-28T01:30']]); assert.deepEqual(await ask({ from: '2027-03-28', to: '2027-03-28', after: '00:30', before: '02:30', minutes: 90 }), []);
}));
test('none of it’s in the past, and what can’t be is refused', () => stage(async ({ ask, code }) => {
  assert.deepEqual(await ask({}), [['12-21T12:20', '12-21T20:00']]); assert.deepEqual(await ask({ from: '2026-12-01', to: '2026-12-02' }), []); for (const q of [{ from: '2026-12-23' }, { to: '2027-12-21' }, { after: '20:00', before: '08:00' }, { minutes: 10 }, { minutes: 721 }, { after: '25:00' }]) assert.equal(await code(q), 'bad_request', JSON.stringify(q));
}, '2026-12-21T12:20:00Z'));
test('it’s worked out from what whoever’s asking may see, and nobody else’s', () => stage(async ({ put, ask }) => {
  await put({ starts: at('2026-12-21', '09:00'), ends: at('2026-12-21', '10:00'), space: 'spc_home' }, tom); await put({ starts: at('2026-12-21', '12:00'), ends: at('2026-12-21', '13:00') }, ada); await put({ type: 'activity', title: 'Ride', starts: at('2026-12-21', '14:00'), data: { sport: 'ride', planned: true, minutes: 60 } });
  assert.deepEqual(await ask({}, maya), [['12-21T08:00', '12-21T09:00'], ['12-21T10:00', '12-21T14:00'], ['12-21T15:00', '12-21T20:00']]); assert.deepEqual(await ask({}), [['12-21T08:00', '12-21T09:00'], ['12-21T10:00', '12-21T20:00']]); assert.deepEqual(await ask({}, { ...app, spaces: [] }), [['12-21T08:00', '12-21T20:00']]);
}));
test('it goes by what they like: how early, what’s kept clear, and room round what’s on', () => stage(async ({ put, ask, likes }) => {
  await put({ starts: at('2026-12-21', '12:00'), ends: at('2026-12-21', '13:00') }); await likes({ before: '09:30' }); assert.deepEqual(await ask({}), [['12-21T09:30', '12-21T12:00'], ['12-21T13:00', '12-21T20:00']]); assert.deepEqual(await ask({ after: '10:00' }), [['12-21T10:00', '12-21T12:00'], ['12-21T13:00', '12-21T20:00']], 'later is asked for'); assert.deepEqual(await ask({ after: '06:00', before: '09:00' }), []);
  await likes({ before: null, room: 60 }); assert.deepEqual(await ask({}), [['12-21T08:00', '12-21T11:00'], ['12-21T14:00', '12-21T20:00']]);
  await likes({ clear: [{ days: [1], from: '17:00', to: '22:00' }, { days: [7], from: '22:00', to: '09:00' }] }); assert.deepEqual(await ask({}), [['12-21T09:00', '12-21T11:00'], ['12-21T14:00', '12-21T17:00']], 'right up to it, and from the night before'); assert.deepEqual(await ask({}, maya), await ask({})); assert.deepEqual((await ask({}, { ...app, account: tom.account }))[0], ['12-21T08:00', '12-21T20:00'], 'Tom’s are his own');
  // (Ada has never said, so it's a quarter of an hour, as it is for everyone)
  await put({ starts: at('2026-12-21', '12:00'), ends: at('2026-12-21', '13:00') }, ada); assert.deepEqual(await ask({}, { ...app, account: ada.account }), [['12-21T08:00', '12-21T11:45'], ['12-21T13:15', '12-21T20:00']]);
}));
