// A service that rings when it has something new, that things can be sent straight to, and that's let go of with a DELETE: Wahoo's ways, as
// live keeps them for any that has them. (connectors/test/wahoo.test.ts has what's said to Wahoo itself)
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Refused, SignedOut, connector, oauth, type Actor, type Api, type Given } from '@inflite/contract';
import { tokens, world } from './stand.ts';

const MIN = 60e3, HOUR = 60 * MIN, NUMBERS = { entries: [{ what: 'ftp', day: '2026-11-01', value: 240, how: 'seen' }, { what: 'ftp', day: '2026-12-01', value: 250, how: 'you' }, { what: 'ftp', day: '2026-12-30', value: 300, how: 'you' }, { what: 'run', day: '2026-01-01', value: 270, how: 'you' }], zones: { power: null, heart: null, run: null }, suggest: null };
const code = (r: { ok: boolean; error?: { code: string } } | { ok: true }) => 'error' in r && r.error ? r.error.code : 'ok', W = { id: 'ses_1', sport: 'ride' as const, kind: 'threshold', name: 'Two by ten', about: '', steps: [{ kind: 'work' as const, secs: 600, from: 1 }] }, FIT = Buffer.concat([Buffer.alloc(8), Buffer.from('.FIT'), Buffer.alloc(8)]).toString('base64');
const route = { kind: 'route' as const, id: 'itm_r', title: 'Over the hill', start: { lat: 54, lon: -2 }, distance: 40000, file: FIT };
async function bike(word: string | null = 'a long word') {
  const w = await world({ core: { 'fitness.numbers': () => NUMBERS as never } }), given: Given[] = [], pulls: string[] = [], is = { there: 7, scope: 'read write' as string | undefined, give: null as null | ((api: Api) => Promise<void>) };
  w.deps.connectors.push(connector({ id: 'bike', name: 'Bike', kind: 'rides', gives: 'Rides', reads: ['activity'], hosts: ['api.bike.example', 'files.bike.example'], unsigned: ['files.bike.example'], signIn: oauth({ authorize: 'https://bike.example/agree', token: 'https://token.cloud.example/token', revoke: 'https://api.bike.example/v1/permissions', letsGo: 'delete', pkce: false, scopes: ['read', 'write'], id: 'CLOUD_ID', secret: 'CLOUD_SECRET' }),
    async who() { return { name: 'Ada', there: String(is.there) }; }, rings: { word: 'BIKE_WORD', read(b) { const x = b as { word?: string; id?: number } | null; return x?.word && x.id ? { word: x.word, there: String(x.id) } : null; } },
    takes: (s) => s === undefined || s.includes('write') ? ['workout', 'route'] : [], async pull() { pulls.push(new Date(w.now()).toISOString()); return { items: [], cursor: null }; }, async give({ what, api }) { given.push(what); await is.give?.(api); } }));
  if (word) (w.env as unknown as Record<string, string>).BIKE_WORD = word; const t = tokens(); w.web.answer = async (u, i) => { if (u !== 'https://token.cloud.example/token' || !is.scope) return t(u, i); return Response.json({ ...await (await t(u, i)).json() as object, scope: is.scope }); };
  const on = (a: Actor = w.ada) => w.cloud(a, 'bike'), ring = (body: unknown) => w.t.raw(null, 'connections.send', { params: { id: 'bike' }, raw: JSON.stringify(body), headers: { 'content-type': 'application/json' } }), give = (what: object, a: Actor = w.ada) => w.t.call(a, 'connections.give', { params: { id: 'bike' }, body: { what } } as never);
  return { ...w, given, pulls, is, on, ring, give };
}
test('told there’s a ride, it’s read within seconds, and only for whoever it’s of', async () => {
  const w = await bike(); await w.on(); w.is.there = 8; await w.on(w.tom); await w.pass(MIN); const n = w.pulls.length; assert.equal(n, 2); await w.pass(2 * HOUR); assert.equal(w.pulls.length, n, 'not looked at every half hour when it rings');
  for (let i = 0; i < 3; i++) assert.equal((await w.ring({ word: 'a long word', id: 7 })).status, 200); await w.pass(10e3); assert.equal(w.pulls.length, n + 1, 'once, however often it rings'); await w.pass(8 * HOUR); assert.ok(w.pulls.length > n + 1, 'and now and then anyway, in case it was missed');
});
test('a ring with the wrong word, or none, does nothing, and one for nobody says nothing of it', async () => {
  const w = await bike(); await w.on(); await w.pass(MIN); const n = w.pulls.length; for (const b of [{ word: 'another', id: 7 }, { id: 7 }, {}, null]) assert.equal((await w.ring(b)).status, 401); assert.equal((await w.ring({ word: 'a long word', id: 999 })).status, 200);
  await w.t.ok(w.ada, 'connections.set', { params: { id: 'bike' }, body: { paused: true } }); assert.equal((await w.ring({ word: 'a long word', id: 7 })).status, 200); await w.pass(MIN); assert.equal(w.pulls.length, n);
  const none = await bike(null); await none.on(); await none.pass(MIN); const m = none.pulls.length; assert.equal((await none.ring({ word: 'undefined', id: 7 })).status, 401); await none.pass(HOUR); assert.ok(none.pulls.length > m, 'with no word set it’s looked at as often as before');
});
test('a workout goes there with the day, and the numbers of that day; a route with its file', async () => {
  const w = await bike(); assert.deepEqual((await w.state('bike')).takes, ['workout', 'route'], 'what it could take, before'); assert.equal(code(await w.give({ kind: 'workout', workout: W })), 'cannot'); await w.on(); assert.deepEqual((await w.state('bike')).takes, ['workout', 'route']);
  await w.t.ok(w.ada, 'connections.give', { params: { id: 'bike' }, body: { what: { kind: 'workout', workout: W, day: '2026-12-23' } } }); await w.give({ kind: 'workout', workout: W, day: '2026-12-01' }); await w.give({ kind: 'workout', workout: W, day: '2026-12-22', starts: '2026-12-22T18:00:00Z' }); await w.give(route);
  assert.deepEqual(w.given.map((g) => g.kind === 'workout' ? [g.day, Date.parse(g.starts), g.ftp, g.run] : [g.title, g.file.length]), [['2026-12-23', Date.parse('2026-12-23T12:00Z'), 250, 270], ['2026-12-21', w.now(), 250, 270], ['2026-12-22', Date.parse('2026-12-22T18:00Z'), 250, 270], ['Over the hill', 20]]);
  const s = await w.state('bike'); assert.equal(s.changed, 4); const { log } = await w.t.ok(w.ada, 'connections.log', { params: { id: 'bike' } }); assert.ok(log.some((l) => l.say === 'Sent “Over the hill”')); assert.equal(code(await w.give({ ...route, file: 'bm90IG9uZQ==' })), 'bad_request'); assert.equal(code(await w.give({ ...route, file: '***' })), 'bad_request'); assert.equal(code(await w.give(route, w.tom)), 'cannot', 'only from who’s connected it');
});
test('what stands in the way of sending is said, and a sign-in that’s ended is asked for again', async () => {
  const w = await bike(); w.is.scope = 'read'; await w.on(); assert.deepEqual((await w.state('bike')).takes, []); assert.equal(code(await w.give(route)), 'not_allowed'); w.is.scope = undefined; await w.on(); assert.equal(code(await w.give(route)), 'ok');
  await w.t.ok(w.ada, 'connections.set', { params: { id: 'bike' }, body: { paused: true } }); assert.equal(code(await w.give(route)), 'cannot'); await w.t.ok(w.ada, 'connections.set', { params: { id: 'bike' }, body: { paused: false } });
  w.is.give = async () => { throw new Refused('cannot', 'Bike couldn’t take it.'); }; assert.equal(code(await w.give(route)), 'cannot'); const old = console.error; console.error = () => {}; try { w.is.give = async () => { throw new Error('odd'); }; assert.equal(code(await w.give(route)), 'source_down'); } finally { console.error = old; } assert.equal((await w.state('bike')).state, 'on', 'which is no fault of the connection');
  w.is.give = async () => { throw new SignedOut(); }; assert.equal(code(await w.give(route)), 'source_signed_out'); assert.equal((await w.state('bike')).state, 'signed-out'); assert.equal(code(await w.give(route)), 'source_signed_out');
});
test('disconnecting lets go there with their own sign-in, a fresh one when the last has run out, and nothing’s rung for after', async () => {
  const w = await bike(), told = () => w.out.filter((o) => o.url.endsWith('/v1/permissions')); await w.on(); await w.pass(2 * HOUR); await w.t.ok(w.ada, 'connections.end', { params: { id: 'bike' }, query: {} }); await w.pass(1000); assert.equal(told().length, 1); assert.equal(told()[0]!.init.method, 'DELETE'); const said = new Headers(told()[0]!.init.headers).get('authorization')!; assert.match(said, /^Bearer a\d+$/); assert.equal(told()[0]!.init.body ?? null, null);
  assert.deepEqual({ ...await w.env.DB.prepare("SELECT there, takes, secret FROM connections WHERE id = 'bike'").first() }, { there: null, takes: null, secret: null }); const n = w.pulls.length; assert.equal((await w.ring({ word: 'a long word', id: 7 })).status, 200); await w.pass(MIN); assert.equal(w.pulls.length, n); assert.equal(said, 'Bearer a2');
});
test('somebody else’s sign-in there isn’t taken for the last one’s, whatever they’re both called', async () => {
  const w = await bike(); await w.on(); await w.pass(MIN); w.kept.set('ride', {}); await w.on(); assert.equal(w.kept.size, 1); w.is.there = 9; await w.on(); assert.equal(w.kept.size, 0);
});
test('its sign-in goes to the service, and not to where its files are handed out', async () => {
  const w = await bike(), then = w.web.answer, to: Record<string, string | null> = {}; await w.on(); w.web.answer = (u, i) => { if (!u.endsWith('/x')) return then(u, i); to[new URL(u).hostname] = new Headers(i.headers).get('authorization'); return new Response('{}'); }; w.is.give = async (api) => { await api.fetch('https://api.bike.example/x'); await api.fetch('https://files.bike.example/x'); };
  assert.equal(code(await w.give(route)), 'ok'); assert.match(to['api.bike.example']!, /^Bearer /); assert.equal(to['files.bike.example'], null);
});
