// Riding together: who sees whom, from the front door's call to each frame, with core and the clock standing in.
import test from 'node:test'; import assert from 'node:assert/strict'; import { DatabaseSync } from 'node:sqlite';
import { Refused, type Actor, type BodyOf } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts';
import { courseCode } from '@inflite/astra/rules/progress.js'; import { venues } from '@inflite/astra/rules/race-rules.js';
import { FREE, World, openRoom } from '../src/world.ts'; import { world as inflite } from './stand.ts';

type Said = Record<string, unknown> & { t: string; riders?: Row[] }; type Row = Record<string, unknown> & { id: string; name: string; s: number; updated: number };
type Entry = { account: string; name: string; team: number; joined: string; metres: number; stamp: string | null; finish: number | null }; type Event = { id: string; kind: 'race'; course: string; starts: string; series?: string; round?: number; entries: Entry[] };
// (Node has neither half of a socket's beginning, and won't make an answer that says 101)
class End { said: string[] = []; closed: number | null = null; why = ''; seat: unknown; other!: End; heard: ((d: string) => void) | null = null; send(s: string) { if (this.closed !== null) throw new Error('closed'); this.other.said.push(s); } close(code = 1005, why = '') { if (this.closed !== null) return; this.closed = this.other.closed = code; this.why = this.other.why = why; } serializeAttachment(x: unknown) { this.seat = structuredClone(x); } deserializeAttachment() { return this.seat; } }
Object.assign(globalThis, { WebSocketPair: class { 0 = new End(); 1 = new End(); constructor() { this[0].other = this[1]; this[1].other = this[0]; } }, Response: new Proxy(Response, { construct(R, [body, init]: [BodyInit | null, (ResponseInit & { webSocket?: unknown }) | undefined]) { if (init?.status !== 101) return Reflect.construct(R, [body, init]) as Response; const r = new R(null); return Object.defineProperties(r, { status: { value: 101 }, webSocket: { value: init.webSocket } }); } }) });

const HERE = { paths: 4, volcano: true, edge: 7, s: 1000, dir: 1, speed: 9, pick: 0 }, pose = (seq: number, more = {}) => ({ t: 'p', seq, edge: 7, s: 1010, dir: 1, speed: 9, pick: 0, lane: 1, standing: false, sampleMs: 30, ...more });
const T0 = '2026-12-21T09:00:00Z', iso = (ms: number) => new Date(ms).toISOString(), settle = async () => { for (let i = 0; i < 40; i++) await new Promise((f) => setImmediate(f)); };

async function scene(o: { friends?: [string, string][] } = {}) {
  const w = await inflite({ at: T0 }), pairs = new Set<string>(), key = (a: string, b: string) => [a, b].sort().join(' '), events = new Map<string, Event>(), away = new Set<string>(), sent: BodyOf<'astra.progress'>[] = [], up = { core: true, slow: null as Promise<void> | null };
  const meet = (a: string, b: string) => { pairs.add(key(a, b)); }, part = (a: string, b: string) => { pairs.delete(key(a, b)); }; for (const [a, b] of o.friends ?? [['acc_ada', 'acc_tom']]) meet(a, b);
  const near = (a: string) => [...pairs].flatMap((k) => { const [x, y] = k.split(' ') as [string, string]; return x === a ? [y] : y === a ? [x] : []; });
  w.core['astra.company'] = async (c) => {
    const said = (() => { if (!up.core) throw new Error('core is down'); const me = c.actor!.account, { event } = c.query as { event?: string }; if (away.has(me)) throw new Refused('cannot', 'Astra hasn’t moved here yet.'); if (!event) return { name: c.actor!.name, with: near(me) }; const e = events.get(event); if (!e || Date.parse(e.starts) <= w.now() - 12 * 36e5) throw new Refused('not_found'); return structuredClone({ name: c.actor!.name, with: near(me), race: { ...e, team: e.entries.find((x) => x.account === me)?.team ?? 0 } }); })();
    if (up.slow) await up.slow; return said;
  };
  w.core['astra.progress'] = (c) => { if (!up.core) throw new Error('core is down'); const b = c.body as unknown as BodyOf<'astra.progress'>; sent.push(b); const e = events.get(b.event)!; const news = b.rows.some((r) => r.finish !== null); for (const r of b.rows) { const x = e.entries.find((y) => y.account === r.account)!; x.metres = Math.max(x.metres, r.metres); x.stamp = r.stamp; x.finish ??= r.finish; } return { ok: true, body: { ok: true }, touched: news ? e.entries.map((x) => ({ space: x.account, kind: 'astra' as const })) : [] }; };
  interface Room { me: World; alarm: number | null; sockets: End[]; rows(sql: string): Record<string, unknown>[]; tables(): string[]; sleep(): void }
  const rooms = new Map<string, Room>(); const room = (name: string): Room => {
    const had = rooms.get(name); if (had) return had; const sql = new DatabaseSync(':memory:'), sockets: End[] = [], tables = () => (sql.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((t) => t.name), r = { alarm: null, sockets, rows: (q: string) => sql.prepare(q).all().map((x) => ({ ...x })), tables } as unknown as Room;
    const ctx = { getWebSockets: () => sockets.filter((s) => s.closed === null), acceptWebSocket: (s: End) => { sockets.push(s); }, storage: { sql: { exec: (q: string, ...v: never[]) => { const s = sql.prepare(q), rows = s.columns().length ? s.all(...v) : (s.run(...v), []); return { toArray: () => rows.map((x) => ({ ...x })) }; } }, setAlarm: async (t: number) => { r.alarm = t; }, deleteAlarm: async () => { r.alarm = null; }, deleteAll: async () => { for (const t of tables()) sql.exec(`DROP TABLE ${t}`); } } };
    r.sleep = () => { r.me = new World(ctx as unknown as ConstructorParameters<typeof World>[0], w.env, w.deps); }; r.sleep(); rooms.set(name, r); return r;
  };
  w.env.WORLD = { idFromName: (n) => n as unknown as DurableObjectId, get: (id) => ({ fetch: (r: Request) => room(id as unknown as string).me.fetch(r) }) };
  const actor = (account: string, more: Partial<Actor> = {}) => testActor({ account, access: `ses_${account.slice(4)}`, name: account[4]!.toUpperCase() + account.slice(5), ...more });
  const open = async (a: Actor, event?: string) => {
    const name = event ? `event:${event}` : 'free', r = await w.t.raw(a, 'astra.world', { query: event ? { event } : {}, headers: { upgrade: 'websocket' } }); if (r.status !== 101) throw new Refused((await r.json() as { error: { code: Refused['code'] } }).error.code);
    const far = (r as unknown as { webSocket: End }).webSocket, all = () => far.said.filter((x) => x !== 'pong').map((x) => JSON.parse(x) as Said); let n = 0;
    return {
      far, get closed() { return far.closed; }, all, of: (t: string) => all().filter((x) => x.t === t), last: () => JSON.parse(far.said.at(-1)!) as Said,
      send: (m: unknown) => room(name).me.webSocketMessage(far.other as unknown as WebSocket, typeof m === 'string' ? m : JSON.stringify(m)),
      /** asks as the ride does, and gives what it's answered */
      async at(op: string, more: object = {}) { const k = ++n; await this.send({ ...HERE, ...more, t: 'at', n: k, op }); return all().find((x) => (x.t === 'at' || x.t === 'no') && x.n === k)!; },
      drop() { far.close(1006); room(name).me.webSocketClose(far.other as unknown as WebSocket); },
    };
  };
  const go = async (ms: number) => { const until = w.now() + ms; for (;;) { const next = [...rooms.values()].filter((r) => r.alarm !== null && r.alarm <= until).sort((a, b) => a.alarm! - b.alarm!)[0]; if (!next) break; await w.pass(Math.max(0, next.alarm! - w.now())); next.alarm = null; await next.me.alarm(); } await w.pass(until - w.now()); };
  const tell = async (...who: string[]) => { await w.t.ok({ ...w.ada, via: 'system' }, 'live.tell', { body: { touched: who.map((space) => ({ space, kind: 'astra' as const })), tell: [] } }); await settle(); };
  const race = (id: string, who: string[], more: Partial<Event> & { kind?: string; startsIn?: number } = {}) => { const { startsIn = 0, ...rest } = more, e = { id, kind: 'race', course: 'lake', starts: iso(w.now() + startsIn), entries: who.map((account, i) => ({ account, name: account, team: 1 + i % 2, joined: iso(w.now() - 60_000 + i), metres: 0, stamp: null, finish: null })), ...rest } as Event; events.set(id, e); return e; };
  return { w, meet, part, events, away, sent, up, room, rooms, actor, ada: actor('acc_ada'), tom: actor('acc_tom'), maya: actor('acc_maya'), open, go, tell, race, asks: () => w.asked('astra.company').length };
}
const ids = (r: Said) => (r.riders ?? []).map((x) => x.id), refused = (code: string) => (e: unknown) => e instanceof Refused && e.code === code;
/** Two friends out together, each of whom has seen the other. */
async function two(o: Parameters<typeof scene>[0] = {}) { const s = await scene(o), a = await s.open(s.ada), t = await s.open(s.tom), A = await a.at('join'), T = await t.at('join', { s: 900 }); await a.at('move', { session: A.session }); return { ...s, a, t, A: { session: A.session }, T: { session: T.session } }; }

test('no app or key of theirs is let onto the road, whatever it may do', async () => {
  const s = await scene(); for (const via of ['app', 'token'] as const) { const a = s.actor('acc_ada', { via, scopes: ['rides:read', 'rides:write'] }); await assert.rejects(s.open(a), { code: 'not_allowed' }); await assert.rejects(async () => openRoom(s.w.env, FREE, { ...a, scopes: '*' }), { code: 'not_allowed' }); }
  assert.equal((await (await s.open(s.actor('acc_ada'))).at('join')).t, 'at');
});
test('friends see each other’s place and look, and nobody else does', async () => {
  const s = await scene(), a = await s.open(s.ada), t = await s.open(s.tom), m = await s.open(s.maya), first = await a.at('join', { style: { build: 1, ftp: 300 }, kit: [1, 2, 3, 4, 5, 5, 1, 1], lane: 1, standing: true, sampleMs: 80, progress: 50, sensor: true, gesture: 'wave', meet: -7 });
  assert.equal(first.t, 'at'); assert.deepEqual(first.riders, []); assert.equal(typeof first.session, 'string'); assert.equal(first.now, s.w.now());
  const seen = await t.at('join', { s: 900 }); assert.deepEqual(seen.riders, [{ id: 'acc_ada', name: 'Ada', updated: s.w.now(), edge: 7, s: 1000, dir: 1, speed: 9, pick: 0, outfit: [1, 2, 3, 4, 5, 5, 1, 1], lane: 1, standing: true, style: { build: 1 }, meet: -7, sampleMs: 80, gesture: 'wave', sent: s.w.now() }]);
  assert.deepEqual(ids(await m.at('join')), []); assert.deepEqual(ids(await a.at('move', { session: first.session })), ['acc_tom']); assert.equal((await a.at('move', { session: first.session })).session, first.session);
  const listed = (await t.at('list')).riders![0]!; assert.ok(!('sampleMs' in listed) && !('meet' in listed) && !('session' in await t.at('list'))); await s.go(6600); assert.ok(!('gesture' in (await t.at('list')).riders![0]!), 'a wave is soon over');
});
test('the clock it’s told always goes forward, even twice in the same moment', async () => { const s = await scene(), a = await s.open(s.ada), one = await a.at('join'), more = await a.at('move', { session: one.session }), third = await a.at('list'); assert.ok((more.now as number) > (one.now as number) && (third.now as number) > (more.now as number)); });
test('both have to have each other: one of them saying no is enough', async () => {
  const s = await scene(), core = s.w.core['astra.company']!; s.w.core['astra.company'] = async (c) => { const r = await core(c) as { with: string[] }; return c.actor!.account === 'acc_ada' ? { ...r, with: [] } : r; };
  const a = await s.open(s.ada), t = await s.open(s.tom), A = await a.at('join'); assert.deepEqual(ids(await t.at('join')), []); assert.deepEqual(ids(await a.at('move', { session: A.session })), []);
});
test('poses go straight to friends beside them, and are answered', async () => {
  const s = await two(); await s.a.send(pose(1, { coasting: true, watts: 300 })); assert.deepEqual(s.t.of('p'), [{ t: 'p', id: 'acc_ada', updated: s.w.now(), edge: 7, s: 1010, dir: 1, speed: 9, pick: 0, lane: 1, standing: false, coasting: true, sampleMs: 30 }]);
  assert.deepEqual(s.a.last(), { t: 'ack', ack: 1, now: s.w.now() }); await s.t.send(pose(1)); assert.equal(s.a.of('p').length, 1); assert.equal(s.a.of('p')[0]!.id, 'acc_tom'); const m = await s.open(s.maya); await m.at('join'); await s.a.send(pose(2)); assert.equal(m.of('p').length, 0);
});
test('a block in the middle of a ride ends it at once: no pose, no voice, no name; and it’s still so after coming back', async () => {
  const s = await two(); await s.a.send({ t: 'mic', on: true }); await s.t.send({ t: 'mic', on: true }); await s.a.send({ t: 'mic', on: true }); assert.deepEqual(s.a.last().peers, ['acc_tom']);
  s.part('acc_ada', 'acc_tom'); await s.tell('acc_ada', 'acc_tom'); assert.deepEqual(s.a.last(), { t: 'mic', peers: [] }); assert.deepEqual(s.t.last(), { t: 'mic', peers: [] }); const before = s.t.far.said.length;
  await s.a.send(pose(1)); await s.a.send({ t: 'sig', to: 'acc_tom', type: 'offer', sdp: 'v=0' }); assert.equal(s.t.far.said.length, before, 'nothing more went to him'); const mine = await s.a.at('move', s.A); assert.equal(mine.t, 'at'); assert.deepEqual(mine.riders, [], 'their own ride goes on, on an empty road'); assert.deepEqual(ids(await s.t.at('move', s.T)), []);
  s.a.drop(); const back = await s.open(s.ada), again = await back.at('move', s.A); assert.equal(again.t, 'at'); assert.deepEqual(again.riders, []); assert.deepEqual(ids(await back.at('join')), []); assert.deepEqual((await s.w.t.ok(s.ada, 'astra.riding')).riders, []); assert.ok(!s.t.far.said.slice(before).some((x) => x.includes('Ada') || x.includes('acc_ada')));
});
test('a change that reaches only one of them is enough, and one core can’t speak for hides them till it can', async () => {
  const s = await two(); s.part('acc_ada', 'acc_tom'); await s.tell('acc_ada'); assert.deepEqual(ids(await s.t.at('move', s.T)), []); s.meet('acc_ada', 'acc_tom'); await s.tell('acc_ada'); assert.deepEqual(ids(await s.t.at('move', s.T)), ['acc_ada']);
  s.up.core = false; await s.tell('acc_ada'); assert.deepEqual(ids(await s.t.at('move', s.T)), []); assert.deepEqual(ids(await s.a.at('move', s.A)), []); s.up.core = true; assert.deepEqual(ids(await s.a.at('move', s.A)), ['acc_tom']);
});
test('an answer from before a change is never taken for one after it', async () => {
  const s = await two(); let on!: () => void; s.up.slow = new Promise((f) => { on = f; }); await s.go(31_000); const J = await Promise.race([s.a.at('join'), settle().then(() => null)]); assert.ok(J, 'it isn’t waited for while there’s one that’ll do'); s.part('acc_ada', 'acc_tom'); await s.tell('acc_ada'); await new Promise((f) => setTimeout(f, 300)); s.up.slow = null; const now = s.t.at('join'); on(); await settle(); assert.deepEqual(ids(await now), []); assert.deepEqual(ids(await s.a.at('move', { session: J!.session })), []);
});
test('someone who’s left the space is gone within one asking, told or not', async () => {
  const s = await two(); s.part('acc_ada', 'acc_tom'); assert.deepEqual(ids(await s.t.at('move', s.T)), ['acc_ada']); for (let i = 0; i < 20; i++) { await s.go(1600); await s.a.at('move', s.A); await s.t.at('move', s.T); } await settle(); assert.deepEqual(ids(await s.t.at('move', s.T)), []); await s.a.send(pose(1)); assert.equal(s.t.of('p').length, 0);
});
test('core being away doesn’t part friends at once, but it does in the end', async () => {
  const s = await two(); s.up.core = false; for (let i = 0; i < 40; i++) { await s.go(1600); assert.deepEqual(ids(await s.a.at('move', s.A)), ['acc_tom']); await s.t.at('move', s.T); } for (let i = 0; i < 45; i++) { await s.go(1600); await s.a.at('move', s.A); await s.t.at('move', s.T); } assert.deepEqual(ids(await s.a.at('move', s.A)), []); await assert.rejects(s.open(s.maya), refused('busy'));
});
test('a sign-in that ends takes its ride with it, and can’t come back', async () => {
  const s = await two(), other = await s.open({ ...s.ada, access: 'ses_phone' }); await s.w.t.ok({ ...s.w.ada, via: 'system' }, 'live.end', { body: { access: ['ses_ada'] } });
  assert.equal(s.a.closed, 4001); assert.deepEqual(s.a.last(), { t: 'bye', why: 'signed-out' }); assert.equal(other.closed, null); assert.equal(s.t.closed, null); assert.deepEqual(ids(await s.t.at('move', s.T)), []); await assert.rejects(s.open(s.ada), refused('signed_out')); await assert.rejects(s.open(s.ada, 'ast_1'), refused('signed_out')); await s.open({ ...s.ada, access: 'ses_phone' });
  const last = await s.open({ ...s.ada, access: 'ses_new' }); await s.w.t.ok({ ...s.w.ada, via: 'system' }, 'live.end', { body: { keep: 'ses_new' } }); assert.equal(other.closed, 4001); assert.equal(last.closed, null); await s.w.t.ok({ ...s.w.ada, via: 'system' }, 'live.remove'); assert.equal(last.closed, 4001, 'and when the account goes');
});
test('signing out everywhere else reaches one still on its way in, and whichever sign-in the ride is on by now', async () => {
  const s = await scene(); let on!: () => void; s.up.slow = new Promise((f) => { on = f; }); const coming = s.open(s.ada), said = assert.rejects(coming, refused('signed_out')); await settle(); await s.w.t.ok({ ...s.w.ada, via: 'system' }, 'live.end', { body: { keep: 'ses_new' } }); s.up.slow = null; on(); await said;
  const two_ = await two(); two_.a.drop(); const b = await two_.open({ ...two_.ada, access: 'ses_new' }); await b.at('move', two_.A); await two_.w.t.ok({ ...two_.w.ada, via: 'system' }, 'live.end', { body: { access: ['ses_ada'] } }); assert.deepEqual(ids(await two_.t.at('move', two_.T)), ['acc_ada']); await two_.w.t.ok({ ...two_.w.ada, via: 'system' }, 'live.end', { body: { access: ['ses_new'] } }); assert.equal(b.closed, 4001); assert.deepEqual(ids(await two_.t.at('move', two_.T)), []);
});
test('it reaches a race they’ve opened as well', async () => {
  const s = await scene(); s.race('ast_1', ['acc_ada', 'acc_tom']); const a = await s.open(s.ada, 'ast_1'), t = await s.open(s.tom, 'ast_1'), A = await a.at('join', { progress: 0 }), T = await t.at('join', { progress: 0 }); assert.deepEqual(ids(T), ['acc_ada']); await a.at('move', A); await t.send(pose(1)); assert.equal(a.of('p').length, 1);
  s.part('acc_ada', 'acc_tom'); await s.tell('acc_ada', 'acc_tom'); await t.send(pose(2)); assert.equal(a.of('p').length, 1); assert.deepEqual(ids(await t.at('move', { session: T.session, progress: 10 })), []); assert.ok(!t.far.said.at(-1)!.includes('acc_ada'), 'not even as somebody'); await s.w.t.ok({ ...s.w.ada, via: 'system' }, 'live.end', { body: { access: ['ses_ada'] } }); assert.equal(a.closed, 4001); assert.equal(t.closed, null);
});
test('a broken pose closes the socket, and no other rider hears of it', async () => {
  const bad: [string, (s: Awaited<ReturnType<typeof two>>) => Promise<unknown>][] = [['too big', (s) => s.a.send(pose(1, { x: 'y'.repeat(200) }))], ['the same number', async (s) => { await s.a.send(pose(5)); await s.a.send(pose(5)); }], ['an older one', async (s) => { await s.a.send(pose(5)); await s.a.send(pose(4)); }], ['off the road', (s) => s.a.send(pose(1, { edge: 40 }))], ['off its side', (s) => s.a.send(pose(1, { lane: 9 }))], ['not JSON', (s) => s.a.send('{"t":"p"')], ['nothing', (s) => s.a.send('null')]];
  for (const [why, f] of bad) { const s = await two(), n = why === 'the same number' || why === 'an older one' ? 1 : 0; await f(s); assert.equal(s.a.closed, 1008, why); assert.equal(s.t.of('p').length, n, why); assert.equal((await (await s.open(s.ada)).at('move', s.A)).t, 'at', 'and it’s opened again, on the same ride'); }
  const s = await two(); for (let i = 1; i <= 4; i++) await s.a.send(pose(i)); assert.equal(s.a.closed, null); await s.a.send(pose(5)); assert.equal(s.a.closed, 1008, 'five at once'); assert.equal(s.t.of('p').length, 4);
  const steady = await two(); for (let i = 1; i <= 25; i++) { await steady.go(100); await steady.a.send(pose(i)); } assert.equal(steady.a.closed, null); assert.equal(steady.t.of('p').length, 25);
  const huge = await two(); await huge.a.send(`{"t":"sig","sdp":"${'v'.repeat(41_000)}"}`); assert.equal(huge.a.closed, 1009);
});
test('poses stop when either hasn’t been heard of for 3.4 seconds, and they’re gone after twelve', async () => {
  const s = await two(); await s.go(3399); await s.a.send(pose(1)); assert.equal(s.t.of('p').length, 1); await s.go(1); await s.a.send(pose(2)); assert.equal(s.t.of('p').length, 1); assert.equal(s.a.closed, null, 'it isn’t wrong, only late'); assert.equal(s.a.of('ack').length, 1);
  await s.a.at('move', s.A); await s.a.send(pose(3)); assert.equal(s.t.of('p').length, 1, 'he hasn’t been heard of'); await s.t.at('move', s.T); await s.a.at('move', s.A); await s.a.send(pose(4)); assert.equal(s.t.of('p').length, 2);
  await s.go(12_000); assert.deepEqual(ids(await s.t.at('move', s.T)), ['acc_ada']); await s.go(1); assert.deepEqual(ids(await s.t.at('list')), []); const late = await s.a.at('move', s.A); assert.equal(late.code, 'changed_elsewhere'); assert.deepEqual(ids(await s.t.at('move', s.T)), []);
  const again = await s.a.at('join', { s: 1150 }); assert.notEqual(again.session, s.A.session); assert.deepEqual(ids(again), ['acc_tom']); assert.equal((await s.t.at('move', s.T)).riders![0]!.s, 1150); assert.equal((await s.a.at('move', { ...s.A, s: 5 })).code, 'changed_elsewhere'); assert.equal((await s.t.at('move', s.T)).riders![0]!.s, 1150); await s.a.send(pose(1)); assert.equal(s.a.closed, null, 'a new ride counts its poses from one');
});
test('leaving is the end of it: nothing late puts them back', async () => {
  const s = await two(); assert.deepEqual((await s.a.at('leave', { session: 'somebody else’s' })).riders, []); assert.deepEqual(ids(await s.t.at('move', s.T)), ['acc_ada']); const left = await s.a.at('leave', s.A); assert.equal(left.t, 'at'); assert.deepEqual(ids(await s.t.at('move', s.T)), []); assert.equal((await s.a.at('move', s.A)).code, 'changed_elsewhere'); s.room('free').sleep(); assert.equal((await s.a.at('move', s.A)).code, 'changed_elsewhere');
});
test('riding on another screen takes the ride over', async () => {
  const s = await two(), b = await s.open(s.ada), B = await b.at('join', { s: 4000 }); assert.equal((await s.a.at('move', s.A)).code, 'changed_elsewhere'); await s.a.send(pose(1)); assert.equal(s.a.closed, null); assert.equal(s.t.of('p').length, 0); assert.deepEqual((await s.t.at('move', s.T)).riders!.map((r) => r.s), [4000]); await b.at('move', B); await b.send(pose(1)); assert.equal(s.t.of('p').length, 1); s.a.drop(); assert.equal((await b.at('move', B)).t, 'at', 'the old one closing changes nothing');
});
test('a socket that breaks and comes back goes on with the same ride', async () => { const s = await two(); s.a.drop(); assert.deepEqual(ids(await s.t.at('move', s.T)), ['acc_ada']); await s.go(3000); const b = await s.open(s.ada); assert.deepEqual(ids(await b.at('move', s.A)), ['acc_tom']); await s.t.at('move', s.T); await b.send(pose(9)); assert.equal(s.t.of('p').length, 1); });
test('the island is only for those whose app has it, and a road of their own only for those on it', async () => {
  const s = await scene(), a = await s.open(s.ada), t = await s.open(s.tom), A = await a.at('join', { edge: 32, meet: 32 }), T = await t.at('join', { volcano: false }); assert.deepEqual(ids(T), []); assert.deepEqual((await t.at('move', { session: T.session, edge: 32 })).riders![0]!.meet, 32); assert.deepEqual(ids(await t.at('move', { session: T.session, volcano: false })), []);
  await a.at('move', { session: A.session, edge: 7 }); await t.at('move', { session: T.session, volcano: false }); await a.at('move', { session: A.session, edge: 7 }); await a.send(pose(1, { edge: 32 })); assert.equal(t.of('p').length, 0, 'onto it between two askings'); await a.send(pose(2, { pick: 3 })); assert.equal(t.of('p').length, 0); await a.send(pose(3)); assert.equal(t.of('p').length, 1);
  const own = { edge: 24, course: 'c'.repeat(32) }; await a.at('move', { session: A.session, ...own }); assert.deepEqual(ids(await t.at('move', T)), []); await a.send(pose(4, { edge: 24 })); assert.equal(t.of('p').length, 1); assert.deepEqual(ids(await t.at('move', { session: T.session, ...own })), ['acc_ada']); assert.equal((await t.at('move', { session: T.session, ...own, course: 'my road' })).code, 'bad_request');
});
test('at most thirty-two are around you, and those you’re with stay', async () => {
  const names = Array.from({ length: 40 }, (_, i) => `acc_r${i}`), s = await scene({ friends: names.map((n) => ['acc_ada', n]) }), a = await s.open(s.ada), all = await Promise.all(names.slice(0, 32).map((n) => s.open(s.actor(n)))), rides: Said[] = []; for (const r of all) rides.push(await r.at('join')); const A = await a.at('join'); assert.equal(A.riders!.length, 32);
  await s.go(1000); const more = await s.open(s.actor('acc_r33')); await more.at('join'); const M = await a.at('move', A); assert.equal(M.riders!.length, 32); assert.ok(!ids(M).includes('acc_r33')); await more.send(pose(1)); assert.equal(a.of('p').length, 0, 'and there’s nothing of the thirty-third'); await all[0]!.at('leave', rides[0]); assert.ok(ids(await a.at('move', A)).includes('acc_r33'));
});
test('watching shows only those who’ve said they may be, and says nothing of who’s watching', async () => {
  const s = await scene(), a = await s.open(s.ada), t = await s.open(s.tom), A = await a.at('join'); assert.deepEqual(ids(await t.at('watch')), []); await a.at('move', { ...A, broadcast: { metres: 1200, seconds: 90 }, scene: { light: 'gold', weather: 'rain' }, sampleMs: 5 }); const seen = await t.at('watch'); assert.deepEqual([seen.riders![0]!.broadcast, seen.riders![0]!.scene, seen.riders![0]!.sampleMs, seen.session], [{ metres: 1200, seconds: 90 }, { light: 'gold', weather: 'rain' }, 5, undefined]); assert.deepEqual(ids(await a.at('move', A)), []); assert.deepEqual(ids(await t.at('watch')), [], 'and it ends when they say so');
});
test('who’s riding now says where, and whether they can be watched', async () => {
  const s = await scene({ friends: [['acc_ada', 'acc_tom'], ['acc_ada', 'acc_maya']] }); assert.deepEqual(await s.w.t.ok(s.ada, 'astra.riding'), { riders: [], mine: null }); const t = await s.open(s.tom), m = await s.open(s.maya), T = await t.at('join', { broadcast: { metres: 5, seconds: 1 } }); await s.go(10); await m.at('join', { edge: 24, course: 'd'.repeat(32), broadcast: { metres: 5, seconds: 1 } });
  assert.deepEqual(await s.w.t.ok(s.ada, 'astra.riding'), { riders: [{ account: 'acc_maya', name: 'Maya', place: 'A road of their own', watch: false }, { account: 'acc_tom', name: 'Tom', place: 'Old harbour', watch: true }], mine: null }); assert.equal((await s.w.t.ok(s.tom, 'astra.riding')).mine, 'riding'); await t.at('leave', T); assert.equal((await s.w.t.ok(s.tom, 'astra.riding')).mine, null); assert.equal((await s.w.t.ok(s.ada, 'astra.riding')).riders.length, 1);
  s.race('ast_9', ['acc_tom']); const e = await s.open(s.tom, 'ast_9'); await e.at('join'); assert.equal((await s.w.t.ok(s.tom, 'astra.riding')).mine, 'riding', 'in a race too'); s.away.add('acc_ada'); await s.go(31_000); assert.equal((await s.w.t.call(s.ada, 'astra.riding') as { error: { code: string } }).error.code, 'cannot'); await assert.rejects(s.open(s.ada), refused('cannot'));
});
test('when core can’t say who they ride with, it’s said, and never that nobody’s out', async () => { const s = await two(); s.up.core = false; await assert.rejects(s.w.t.ok(s.maya, 'astra.riding'), /busy|couldn’t say/i); s.up.core = true; assert.deepEqual((await s.w.t.ok(s.ada, 'astra.riding')).riders.map((r) => r.name), ['Tom']); });
test('talk is only between two who both have theirs on, riding, on the same road', async () => {
  const s = await two(), sdp = 'v=0\r\no=- 1 1 IN IP4 127.0.0.1', offer = { t: 'sig', to: 'acc_tom', type: 'offer', sdp }; await s.a.send({ t: 'mic', on: true, n: 71 }); assert.deepEqual(s.a.last(), { t: 'mic', n: 71, peers: [] }); await s.a.send(offer); assert.equal(s.a.last().code, 'not_found'); assert.equal(s.t.of('sig').length, 0);
  await s.t.send({ t: 'mic', on: true }); assert.deepEqual(s.t.last(), { t: 'mic', peers: ['acc_ada'] }); await s.a.send(offer); assert.deepEqual(s.t.last(), { t: 'sig', from: 'acc_ada', type: 'offer', sdp }); await s.t.send({ ...offer, to: 'acc_ada', type: 'answer' }); assert.equal(s.a.last().type, 'answer');
  for (const bad of [{ type: 'candidate' }, { sdp: 'hello' }, { sdp: `v=0${'x'.repeat(18_000)}` }, { sdp: 5 }, { to: 5 }, { to: 'acc_maya' }]) { const n = s.t.far.said.length; await s.a.send({ ...offer, ...bad }); assert.equal(s.a.last().t, 'no'); assert.equal(s.t.far.said.length, n); }
  await s.t.send({ t: 'mic', on: false }); assert.deepEqual(s.t.last().peers, []); await s.a.send(offer); assert.equal(s.a.last().t, 'no'); await s.t.send({ t: 'mic', on: true }); for (let i = 0; i < 6; i++) { await s.go(1600); await s.a.at('move', s.A); await s.t.at('move', s.T); } await s.a.send({ t: 'mic', on: true }); assert.deepEqual(s.a.last().peers, [], 'one that isn’t renewed goes off by itself');
  await s.t.send({ t: 'mic', on: true }); await s.t.at('move', { ...s.T, edge: 24, course: 'e'.repeat(32) }); await s.a.send({ t: 'mic', on: true }); assert.deepEqual(s.a.last().peers, []); const m = await s.open(s.maya); await m.send({ t: 'mic', on: true }); assert.equal(m.last().code, 'not_allowed'); s.race('ast_1', ['acc_maya']); const e = await s.open(s.maya, 'ast_1'); await e.at('join'); await e.send({ t: 'mic', on: true }); assert.equal(e.last().code, 'not_allowed', 'nor in a race');
});
test('what it can’t read is refused in words, and asking too often is told to wait', async () => {
  const s = await scene(), a = await s.open(s.ada); for (const b of [{ edge: 33 }, { lane: 9 }, { kit: [1] }, { sampleMs: 9999 }, { meet: 5 }]) { const r = await a.at('join', b); assert.equal(r.code, 'bad_request', JSON.stringify(b)); assert.match(r.message as string, /^[A-Z].*\.$/); } assert.equal((await a.at('dance')).code, 'bad_request'); assert.equal((await a.at('move', { session: 'none' })).code, 'changed_elsewhere'); await a.send({ t: 'later' }); assert.equal(a.closed, null, 'a newer app’s word is passed over'); await a.send('ping'); assert.equal(a.far.said.at(-1), 'pong');
  let r!: Said; for (let i = 0; i < 40; i++) r = await a.at('list'); assert.equal(r.code, 'slow_down'); assert.equal(a.closed, null); await s.go(1000); assert.equal((await a.at('list')).t, 'at'); await a.send({ t: 'at', op: 'list' }); assert.equal(a.closed, 1008, 'with no number it can’t be answered');
});
test('nobody has too many sockets, or one for more than half a day', async () => {
  const s = await scene(), all = []; for (let i = 0; i < 9; i++) { all.push(await s.open(s.ada)); await s.go(10); } assert.equal(all[0]!.closed, 4000); assert.ok(all.slice(1).every((x) => x.closed === null)); await s.go(12 * 36e5 + 2000); assert.ok(all.every((x) => x.closed === 4000)); assert.deepEqual(all[8]!.last(), { t: 'bye', why: 'again' }); assert.equal(s.room('free').alarm, null);
});
test('the way in is a socket, and it isn’t there until its rooms are', async () => {
  const s = await scene(); assert.equal((await s.w.t.raw(s.ada, 'astra.world', { query: {} })).status, 400); delete s.w.env.WORLD; assert.equal((await s.w.t.raw(s.ada, 'astra.world', { query: {}, headers: { upgrade: 'websocket' } })).status, 422); assert.equal((await s.w.t.call(s.ada, 'astra.riding') as { error: { code: string } }).error.code, 'cannot'); await s.tell('acc_ada'); await s.w.t.ok({ ...s.w.ada, via: 'system' }, 'live.end', { body: { access: ['ses_1'] } });
});

/* ---- races ---- */
const lap = (progress: number, sensor = true) => ({ edge: 24, course: venues.qualifier.code, s: progress % 250, progress, sensor });
test('a race is for those who’ve joined it, on its own road, once it’s begun', async () => {
  const s = await scene(); s.race('ast_1', ['acc_ada'], { kind: 'qualifier' as never, startsIn: 60_000 }); await assert.rejects(s.open(s.ada, 'ast_none'), refused('not_found')); assert.deepEqual(s.room('event:ast_none').tables(), [], 'and asking for one that isn’t there leaves nothing');
  const a = await s.open(s.ada, 'ast_1'), t = await s.open(s.tom, 'ast_1'); assert.equal((await a.at('join', lap(0))).code, 'cannot', 'the ride asks again until it starts'); assert.equal((await a.at('list', lap(0))).t, 'at'); await s.go(60_000); assert.equal((await a.at('join', { ...lap(0), course: venues.crit.code })).code, 'not_allowed'); assert.equal((await a.at('join', {})).code, 'not_allowed'); assert.equal((await t.at('join', lap(0))).code, 'not_allowed'); assert.equal((await a.at('join', { ...lap(0), meet: 24 })).code, 'bad_request');
  const A = await a.at('join', { ...lap(0), broadcast: { metres: 0, seconds: 0 }, gesture: 'lead' }); assert.equal(A.t, 'at'); const seen = (await t.at('watch', lap(0))).riders![0]!; assert.equal(seen.id, 'acc_ada'); assert.equal(seen.gesture, 'lead'); assert.ok(!('progress' in seen) && !('sensor' in seen)); assert.equal(courseCode({ kind: 'qualifier', course: 'lake' }), venues.qualifier.code);
});
/** Ada and Tom, ten seconds a time, to 980 metres of a kilometre. */
async function kilometre() {
  const s = await scene(); s.race('ast_1', ['acc_ada', 'acc_tom'], { kind: 'qualifier' as never, series: 'ser_1', round: 0 }); const a = await s.open(s.ada, 'ast_1'), t = await s.open(s.tom, 'ast_1'), A = { session: (await a.at('join', lap(0))).session }, T = { session: (await t.at('join', lap(0, false))).session };
  for (let i = 1; i < 8; i++) { await s.go(10_000); assert.equal((await a.at('move', { ...A, ...lap(i * 120) })).t, 'at'); assert.equal((await t.at('move', { ...T, ...lap(i * 120) })).t, 'at'); } await s.go(10_000); await a.at('move', { ...A, ...lap(980) }); await t.at('move', { ...T, ...lap(980) }); return { ...s, a, t, A, T, at: (who: string) => s.events.get('ast_1')!.entries.find((e) => e.account === who)! };
}
test('how far they’ve got goes to core every ten seconds, and a finish at once', async () => {
  const s = await kilometre(); assert.ok(s.sent.length >= 6 && s.sent.length <= 9, `${s.sent.length}`); assert.ok(s.sent.every((b) => b.rows.every((r) => r.finish === null))); await s.go(2000); const n = s.sent.length; await s.a.at('move', { ...s.A, ...lap(1020) }); assert.equal(s.sent.length, n + 1); const row = s.sent.at(-1)!.rows.find((r) => r.account === 'acc_ada')!; assert.deepEqual(row, { account: 'acc_ada', metres: 1000, stamp: iso(s.w.now()), sensor: true, finish: 81_000 });
  await s.t.at('move', { ...s.T, ...lap(1005) }); assert.equal(s.sent.at(-1)!.rows[0]!.sensor, false, 'one without a sensor once is without one for good'); const all = s.sent.length; await s.a.at('move', { ...s.A, ...lap(1050) }); await s.go(60_000); assert.equal(s.sent.length, all, 'and once it’s been heard there’s nothing more to say'); assert.equal(s.at('acc_ada').finish, 81_000);
});
test('being put away in the middle of a race loses nothing, and the finish goes to core once', async () => {
  const s = await kilometre(); s.room('event:ast_1').sleep(); await s.go(2000); const r = await s.a.at('move', { ...s.A, ...lap(1020) }); assert.equal(r.session, s.A.session); assert.equal(s.at('acc_ada').finish, 81_000); s.room('event:ast_1').sleep(); await s.go(30_000); assert.equal(s.sent.flatMap((b) => b.rows).filter((x) => x.account === 'acc_ada' && x.finish !== null).length, 1);
});
test('and core being away then only makes it late', async () => {
  const s = await kilometre(); s.up.core = false; await s.go(2000); assert.equal((await s.a.at('move', { ...s.A, ...lap(1020) })).t, 'at', 'the ride doesn’t wait for it'); await s.go(25_000); s.room('event:ast_1').sleep(); assert.equal(s.at('acc_ada').finish, null); s.up.core = true; await s.go(10_000); assert.equal(s.at('acc_ada').finish, 81_000); const n = s.sent.length; await s.go(60_000); assert.equal(s.sent.length, n);
});
test('a reading that can’t be true changes nothing, and the next true one counts', async () => {
  const s = await kilometre(), n = s.room('event:ast_1').rows('SELECT metres FROM went ORDER BY account'); const far = await s.a.at('move', { ...s.A, ...lap(1190) }); assert.equal(far.code, 'bad_request'); assert.equal((await s.a.at('move', { ...s.A, ...lap(985), s: 100 })).code, 'bad_request'); assert.deepEqual(s.room('event:ast_1').rows('SELECT metres FROM went ORDER BY account'), n); await s.go(1000); assert.equal((await s.a.at('move', { ...s.A, ...lap(995) })).t, 'at');
});
test('someone who leaves a race and joins it again starts again', async () => { const s = await kilometre(), e = s.at('acc_ada'); Object.assign(e, { joined: iso(s.w.now()), metres: 0, stamp: null }); await s.tell('acc_ada'); assert.equal((await s.a.at('move', { ...s.A, ...lap(0) })).t, 'at'); assert.equal(s.room('event:ast_1').rows("SELECT metres FROM went WHERE account = 'acc_ada'")[0]!.metres, 0); e.team = 0; s.events.get('ast_1')!.entries = s.events.get('ast_1')!.entries.filter((x) => x !== e); await s.tell('acc_ada'); assert.equal((await s.a.at('move', { ...s.A, ...lap(5) })).code, 'not_allowed'); });
test('what was still to be told of the ride before isn’t put down to the new one', async () => {
  const s = await kilometre(); await s.go(2000); s.up.core = false; await s.a.at('move', { ...s.A, ...lap(1020) }); s.up.core = true; Object.assign(s.at('acc_ada'), { joined: iso(s.w.now()), metres: 0, stamp: null, finish: null }); await s.tell('acc_ada'); await s.go(20_000); assert.deepEqual([s.at('acc_ada').metres, s.at('acc_ada').finish], [0, null]); assert.equal(s.at('acc_tom').metres, 980, 'and everyone else’s is');
});
test('a reading refused just after the room’s been put away puts nobody anywhere', async () => {
  const s = await scene(); s.race('ast_1', ['acc_ada', 'acc_tom'], { kind: 'tt' as never }); const a = await s.open(s.ada, 'ast_1'), t = await s.open(s.tom, 'ast_1'), road = (m: number) => ({ edge: 5, s: 800 + m, progress: m }), A = { session: (await a.at('join', road(0))).session }, T = { session: (await t.at('join', road(0))).session }; await a.at('move', { ...A, ...road(5) }); s.room('event:ast_1').sleep();
  assert.equal((await a.at('move', { ...A, ...road(9000) })).code, 'bad_request'); assert.deepEqual((await t.at('move', { ...T, ...road(5) })).riders, []); assert.equal((await a.at('move', { ...A, ...road(9) })).t, 'at'); assert.deepEqual((await t.at('move', { ...T, ...road(9) })).riders!.map((r) => r.s), [809]);
});
test('a whole bunch finishing together don’t lose sight of each other', async () => {
  const s = await kilometre(); await s.go(2000); await Promise.all([s.a.at('move', { ...s.A, ...lap(1020) }), s.t.at('move', { ...s.T, ...lap(1010) })]); await settle(); assert.deepEqual(ids(await s.a.at('move', { ...s.A, ...lap(1030) })), ['acc_tom']); assert.deepEqual(ids(await s.t.at('move', { ...s.T, ...lap(1030) })), ['acc_ada']);
});
test('a race is over twelve hours after it began, and nothing’s kept of it', async () => {
  const s = await kilometre(); await s.go(12 * 36e5); assert.deepEqual(s.a.last(), { t: 'bye', why: 'over' }); assert.ok(s.a.closed); assert.deepEqual(s.room('event:ast_1').tables(), []); assert.equal(s.room('event:ast_1').alarm, null); await assert.rejects(s.open(s.ada, 'ast_1'), refused('not_found')); assert.deepEqual(s.room('event:ast_1').tables(), []);
  const late = await kilometre(); late.up.core = false; await late.go(2000); await late.a.at('move', { ...late.A, ...lap(1020) }); await late.go(12 * 36e5); late.up.core = true; await late.go(120_000); assert.equal(late.at('acc_ada').finish, 81_000, 'but a finish core never heard waits for it'); assert.deepEqual(late.room('event:ast_1').tables(), []);
});
test('and one that’s called off, or they’re no longer asked to, says goodbye', async () => { const s = await kilometre(); s.events.delete('ast_1'); await s.tell('acc_ada'); assert.deepEqual(s.a.last(), { t: 'bye', why: 'gone' }); assert.equal(s.a.closed, 4004); });
test('a race that’s been emptied stays empty when it’s asked after, and nobody can open one after another without end', async () => {
  const s = await kilometre(), all = await s.open(s.ada); await s.go(12 * 36e5 + 60_000); await s.w.t.ok(s.ada, 'astra.riding'); assert.deepEqual(s.room('event:ast_1').tables(), []); assert.ok(all.closed);
  for (let i = 0; i < 49; i++) await assert.rejects(s.open(s.ada, `ast_x${i}`), refused('not_found')); await assert.rejects(s.open(s.ada, 'ast_more'), refused('slow_down')); assert.ok(!s.rooms.get('event:ast_more')?.tables().length); s.race('ast_x1', ['acc_ada']); await s.open(s.ada, 'ast_x1'); await s.w.t.ok({ ...s.w.ada, via: 'system' }, 'live.remove'); assert.deepEqual(s.room('free').rows("SELECT * FROM rooms WHERE account = 'acc_ada'"), [], 'and nothing’s left of someone who’s gone');
});
test('an app given only some of their spaces isn’t told who from the others is riding', async () => {
  const s = await scene({ friends: [['acc_ada', 'acc_tom'], ['acc_ada', 'acc_maya']] }), t = await s.open(s.tom); await t.at('join'); await s.go(10); assert.equal((await s.w.t.ok(s.ada, 'astra.riding')).riders.length, 1);
  const app = { ...s.ada, via: 'app' as const, scopes: ['rides:read' as const], spaces: [] }; s.w.core['astra.company'] = async (c) => ({ name: 'Ada', with: c.actor!.spaces ? [] : ['acc_tom'] }); assert.deepEqual((await s.w.t.ok(app, 'astra.riding')).riders, []); assert.equal((await s.w.t.ok(s.ada, 'astra.riding')).riders.length, 1, 'they themselves still are');
});
