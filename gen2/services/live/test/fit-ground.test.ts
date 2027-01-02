// What 2.4 stands on in live, before any of it is built: Fitness's timers run only while it's here, nights go where they
// should, a connection can be lent and taken back, a notice may lapse, and what's new goes with whoever it was for.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Refused, SignedOut, type Actor, type LiveNote } from '@inflite/contract';
import { movers } from '../src/moving.ts'; import type { Lent } from '../src/rides.ts'; import { bytes } from '../src/runtime.ts'; import { sendTo } from '../src/push.ts'; import { sendApple } from '../src/apns.ts';
import { browser, event, stub, world, type Answers } from './stand.ts';
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR, iso = (t: number) => new Date(t).toISOString();
type World = Awaited<ReturnType<typeof world>>; type Inside = { timer(n: string, at: number | null): void; due(n: string): number | undefined; plan(): Promise<void>; lend<T>(id: string, work: (o: Lent) => Promise<T>): Promise<T | null>; tell(n: LiveNote[]): void };
const inside = (w: World, who = 'acc_ada') => w.object(who).me as unknown as Inside, look = (w: World) => w.t.ok({ ...w.ada, via: 'system' } as Actor, 'live.sync'), night = { day: '2026-12-21', source: 'cloud', minutes: 432 };

/* ---- the timers ---- */
test('while their Fitness is elsewhere it’s asked once when they look, and not again', async () => {
  const w = await world({ core: { 'fitness.tick': () => { throw new Refused('cannot', 'Your training is still in the older InFlite.'); } } }); await look(w); await w.pass(2 * DAY); assert.equal(w.asked('fitness.tick').length, 1); assert.deepEqual(['fitness', 'rides'].map((n) => inside(w).due(n)), [undefined, undefined]);
  await look(w); await w.pass(1000); assert.equal(w.asked('fitness.tick').length, 2, 'the next time they’re here, it may be');
});
test('once it’s here it’s asked when it said, never more than once a minute nor less than four times a day', async () => {
  let next: string | null = null; const w = await world({ core: { 'fitness.tick': () => ({ next }) } }); next = iso(w.now() + 2 * HOUR); await look(w); await w.pass(1000); assert.equal(w.asked('fitness.tick').length, 1); assert.equal(inside(w).due('fitness'), Date.parse(next)); next = iso(w.now()); await w.pass(2 * HOUR); assert.equal(w.asked('fitness.tick').length, 2); next = null; await w.pass(MIN); assert.equal(w.asked('fitness.tick').length, 3); await w.pass(DAY); assert.equal(w.asked('fitness.tick').length, 7);
});
test('core being away for a moment stops nothing', async () => {
  let up = false; const log = console.error, w = await world({ core: { 'fitness.tick': () => { if (!up) throw new Refused('source_down'); return { next: null }; } } }); console.error = () => {}; try { await look(w); await w.pass(1000); up = true; await w.pass(6 * MIN); } finally { console.error = log; } assert.equal(w.asked('fitness.tick').length, 2); assert.ok(inside(w).due('fitness')! > w.now() + HOUR);
});
test('what it changed is told to everyone it’s for, and a change to Fitness brings its next turn forward', async () => {
  const w = await world({ core: { 'fitness.tick': () => ({ ok: true, body: { next: null }, touched: [{ space: 'acc_ada', kind: 'fitness' }], tell: [{ account: 'acc_ada', title: 'Tempo today', url: '/fitness', kind: 'fitness' }] }) } }), s = w.socket('acc_ada', 'ses_1'), heard = () => s.said.filter((n) => n.t === 'changed' && n.kind === 'fitness').length; await look(w); await w.pass(1000);
  assert.equal(heard(), 1); assert.equal(w.asked('fitness.tick').length, 1, 'its own change doesn’t set it off again'); await w.pass(MIN); assert.equal(w.asked('fitness.tick').length, 1);
  await w.t.ok({ ...w.ada, via: 'system' } as Actor, 'live.tell', { body: { touched: [{ space: 'acc_ada', kind: 'fitness' }, { space: 'acc_ada', kind: 'astra' }], tell: [] } }); assert.equal(heard(), 2); assert.ok(s.said.some((n) => n.t === 'changed' && n.kind === 'astra')); await w.pass(6000); assert.equal(w.asked('fitness.tick').length, 2);
});
test('a read from a service that has recordings brings the fetching of them forward, and any other’s doesn’t', async () => {
  for (const record of [true, false]) { const w = await world(); w.does.pull = async () => ({ items: [event('a')], cursor: '1' }); if (record) w.deps.connectors.find((c) => c.id === 'cloud')!.record = async () => null; await w.cloud(); let soonest = Infinity; const me = inside(w), was = me.timer.bind(me); me.timer = (n, at) => { if (n === 'rides' && at !== null) soonest = Math.min(soonest, at - w.now()); was(n, at); }; await w.pass(1000); assert.equal(soonest, record ? 1000 : Infinity); }
});

/* ---- lending a connection ---- */
test('a connection can be lent: signed in, one thing at a time, and taken back when it’s paused', async () => {
  const w = await world(); await w.cloud(); await w.pass(1000); const me = inside(w); assert.equal(await me.lend('cloud', async (o) => `${o.connector.id} ${o.actor.account} ${o.actor.via}`), 'cloud acc_ada connector'); for (const id of ['later', 'post', 'nothing']) assert.equal(await me.lend(id, async () => 1), null, id);
  let began!: () => void; const started = new Promise<void>((f) => { began = f; }), out = me.lend('cloud', async ({ signal }) => { began(); await new Promise((_, no) => { signal.addEventListener('abort', () => { no(new Error('stopped')); }); }); }); await started; assert.equal(await me.lend('cloud', async () => 1), null, 'someone has it');
  await w.t.ok(w.ada, 'connections.set', { params: { id: 'cloud' }, body: { paused: true } }); assert.equal(await out, null); assert.equal(await me.lend('cloud', async () => 1), null, 'and it’s paused'); assert.equal((await w.state('cloud')).state, 'paused');
});
test('one that needs signing in again says so to them, not to whoever borrowed it; any other fault is the borrower’s', async () => {
  const w = await world(); await w.cloud(); await w.pass(1000); const me = inside(w); await assert.rejects(me.lend('cloud', async () => { throw new Error('mine'); }), /mine/); assert.equal((await w.state('cloud')).state, 'on'); assert.equal(await me.lend('cloud', async () => { throw new SignedOut(); }), null); assert.equal((await w.state('cloud')).state, 'signed-out');
});

/* ---- nights, and recordings ---- */
const diary = (title = 'Slept 7 h 12 min') => ({ type: 'activity' as const, ref: 'night:2026-12-21', title, readonly: true, allDay: '2026-12-21', data: { sport: 'other' as const, planned: false, done: true, notes: '' } }), ride = { type: 'activity' as const, ref: 'r1', title: 'r1', data: { sport: 'ride' as const, planned: false } };
/** Something that sends its nights and can't be asked for them again. */
const sending = async (core: Answers) => { const w = await world({ core }), { key } = await w.t.ok(w.ada, 'connections.start', { params: { id: 'watch' }, body: {} }), send = async () => (await w.t.raw(null, 'connections.send', { params: { id: 'watch' }, raw: '{}', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' } })).status; w.does.receive = async () => ({ items: [ride], nights: [{ ...night, source: 'watch' }], diary: [diary()], cursor: null }); return { w, send }; };
test('a night that’s sent before Fitness is here goes in the diary, once however often, and to Fitness from when it is', async () => {
  let here = false; const { w, send } = await sending({ 'fitness.nights.apply': () => { if (!here) throw new Refused('cannot'); return { added: 1, changed: 0 }; } }), at = () => w.kept.get('night:2026-12-21') as { title: string } | undefined;
  assert.equal(await send(), 200); assert.equal(await send(), 200); assert.deepEqual([...w.kept.keys()].sort(), ['night:2026-12-21', 'r1']); assert.equal(at()!.title, 'Slept 7 h 12 min'); const { batch: _, ...was } = at() as unknown as Record<string, unknown>; assert.deepEqual(was, diary(), 'word for word'); w.does.receive = async () => ({ items: [], nights: [night], diary: [diary('Slept 8 h 0 min')], cursor: null }); assert.equal(await send(), 200); assert.equal(at()!.title, 'Slept 8 h 0 min'); assert.ok((await w.state('watch')).lastSync);
  here = true; w.kept.clear(); assert.equal(await send(), 200); assert.equal(at(), undefined, 'and not in both');
});
test('a night that can’t be kept anywhere is never said to have been', async () => {
  const no = () => { throw new Refused('cannot'); }, busy = () => { throw new Refused('busy'); };
  const a = await sending({ 'fitness.nights.apply': busy }); assert.notEqual(await a.send(), 200); assert.equal(a.w.kept.has('night:2026-12-21'), false, 'Fitness is here, or may be: it’s for that to have'); const b = await sending({ 'fitness.nights.apply': no }); b.w.does.receive = async () => ({ items: [ride], nights: [night], cursor: null }); assert.notEqual(await b.send(), 200);
  const c = await sending({ 'fitness.nights.apply': no, 'item.apply': (x) => { const { items } = x.body as unknown as { items: { ref: string }[] }; if (items.some((i) => i.ref.startsWith('night:'))) throw new Refused('cannot'); return { added: items.length, changed: 0, removed: 0 }; } }); assert.notEqual(await c.send(), 200);
});
const read = async (core: Answers) => { const w = await world({ core }); w.does.pull = async () => ({ items: [event('a')], cursor: '1', nights: [night, { day: 'yesterday' }, { ...night, source: 7 }] as never }); await w.cloud(); await w.pass(1000); return w; };
test('nights a service gives go to Fitness, the sound ones; before it’s here they aren’t asked for, nothing’s the matter, and any that come aren’t said to have been taken', async () => {
  const w = await read({ 'fitness.nights.apply': () => ({ added: 1, changed: 0 }) }); assert.deepEqual(w.asked('fitness.nights.apply').map((c) => c.body), [{ connector: 'cloud', nights: [night] }]); assert.equal(w.kept.size, 1);
  let here = false; const seen: boolean[] = [], o = await world({ core: { 'fitness.nights.apply': () => { if (!here) throw new Refused('cannot', 'Your training is still in the older InFlite.'); return { added: 1, changed: 0 }; } } }), cursor = () => o.env.DB.prepare("SELECT cursor FROM connections WHERE id = 'cloud'").first<string | null>('cursor');
  o.deps.connectors.find((c) => c.id === 'cloud')!.asks = true; o.does.pull = async ({ api }) => { seen.push(api.fitness); return { items: [event('a')], cursor: api.fitness ? 'slept' : 'not yet', ...(api.fitness ? { nights: [night] } : {}) }; }; await o.cloud(); await o.pass(1000);
  assert.equal(o.kept.size, 1); assert.deepEqual([(await o.state('cloud')).state, (await o.state('cloud')).note ?? null, await cursor()], ['on', null, 'not yet']); here = true; await o.pass(HOUR); assert.deepEqual([seen[0], seen.at(-1), await cursor()], [false, true, 'slept']); assert.deepEqual(o.asked('fitness.nights.apply').at(-1)!.body, { connector: 'cloud', nights: [night] });
  // (it went as they were being read: where they'd got to isn't kept, so they're read again)
  o.does.pull = async () => { here = false; return { items: [], cursor: 'lost', nights: [night] }; }; await o.pass(35 * MIN); assert.equal(await cursor(), 'slept');
});
test('a recording goes to core as bytes, and mail still says what it is', async () => {
  const got: string[] = [], to = stub({ 'fitness.ingest': (c) => ({ id: 'itm_1', fresh: (c as unknown as { bytes: Uint8Array }).bytes.length === 3 }), 'mail.ingest': () => ({ id: 'm', fresh: true }) }), real = to.fetch.bind(to); to.fetch = async (r) => { got.push(r.headers.get('content-type')!); return real(r); }; const w = await world(), b = new Uint8Array([1, 2, 3]);
  const { r } = await bytes(to, w.ada, 'fitness.ingest', { query: { connector: 'strava', ref: '7', kind: 'fit' } }, b); assert.deepEqual(await r.json(), { id: 'itm_1', fresh: true }); await bytes(to, w.ada, 'mail.ingest', {}, b); assert.deepEqual(got, ['application/octet-stream', 'message/rfc822']);
});

/* ---- notices, ways in, and leaving ---- */
test('a notice that says how long it’s any use isn’t waited for longer than that, and the device never hears of it', async () => {
  const w = await world(), b = await browser(), sub = { endpoint: b.sub.endpoint, ...b.sub.keys }, n = { title: 'Left in 200 m', url: '/astra/phone', kind: 'fitness' as const }, ttl = async (more: object) => { await sendTo(w.env, w.deps, sub, { ...n, ...more }, w.now()); return new Headers(w.out.at(-1)!.init.headers).get('ttl'); };
  assert.deepEqual([await ttl({ ttl: 60 }), await ttl({}), await ttl({ ttl: 9e9 })], ['60', '86400', '86400']); await ttl({ ttl: 60 }); assert.deepEqual(await b.read(w.out.at(-1)!.init.body as Uint8Array<ArrayBuffer>), { title: n.title, body: '', url: n.url, k: 'fitness' });
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair, env = { ...w.env, APPLE_APP: 'TEAM.example.inflite', APNS_KEY_ID: 'K', APNS_KEY: Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey) as ArrayBuffer).toString('base64') };
  await sendApple(env, w.deps, { ...sub, endpoint: `https://api.push.apple.com/3/device/${'a'.repeat(64)}` }, { ...n, ttl: 60 }, w.now()); assert.equal(new Headers(w.out.at(-1)!.init.headers).get('apns-expiration'), String(Math.round(w.now() / 1000) + 60));
});
test('Fitness and Astra are among what can move, and until they’re built they say they can’t', async () => {
  const w = await world(); for (const [a, names] of [['fitness', ['Activities', 'Files', 'Plan and numbers', 'Planned route', 'Outings']], ['astra', ['Garage', 'Your road', 'Best times']]] as const) { assert.deepEqual(movers[a]!.parts.map((p) => p.name), names); await assert.rejects(movers[a]!.go({} as never, w.ada, {} as never)); } for (const [n, a] of [['astra.riding', {}], ['astra.pair', { query: { as: 'phone' } }]] as const) { const r = await w.t.call(w.ada, n, a as never); assert.ok(!r.ok && r.error.code === 'cannot', `${n}: ${JSON.stringify(r)}`); }
});
test('what a device found is in their copy, and goes with them. The counts for everyone stay', async () => {
  const w = await world(), put = (who: string) => w.env.DB.prepare('INSERT INTO left_devices (account, device, found, sent, kept, waiting, at) VALUES (?1, ?2, 3, 2, 1, 0, 1)').bind(who, 'a'.repeat(26)).run(); await put('acc_ada'); await put('acc_tom'); await w.env.DB.prepare("INSERT INTO older_seen (part, n, say, at) VALUES ('files', 2, 'x', 1)").run();
  assert.deepEqual((await w.t.ok({ ...w.ada, via: 'system' } as Actor, 'live.export') as { left: unknown }).left, [{ found: 3, sent: 2, kept: 1, waiting: 0, at: iso(1) }]); await w.t.ok({ ...w.ada, via: 'system' } as Actor, 'live.remove'); assert.deepEqual((await w.env.DB.prepare('SELECT account FROM left_devices').all<{ account: string }>()).results.map((r) => r.account), ['acc_tom']); assert.equal((await w.env.DB.prepare('SELECT 1 FROM older_seen').all()).results.length, 1);
});
