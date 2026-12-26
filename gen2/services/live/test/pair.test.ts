// A phone beside the ride: what goes between the two, who's told what, and that nothing of the ride is ever kept. (On the real thing: pair.worker.test.ts)
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Refused, type Actor } from '@inflite/contract'; import { newId } from '@inflite/server'; import { tester } from '@inflite/server/testing.ts'; import type { Command, ToPhone, ToRide } from '@inflite/astra/rules/pair.js';
import { Pair, endPair, pairHandlers } from '../src/pair.ts'; import { handlers } from '../src/handlers.ts'; import type { Rooms } from '../src/types.ts'; import { browser, world } from './stand.ts';

const MIN = 60e3, HOUR = 60 * MIN, ROAD = Array.from({ length: 41 }, (_, i) => [0, i * 25, i]);
/** A moment of a ride, as its screen shows it. */
const shown = (more: object = {}) => ({ paths: 4, volcano: true, edge: 3, s: 100, dir: 1, pick: 0, turns: true, social: false, sim: false, seconds: 60, metres: 500, speed: 8, climb: 4, remaining: 200, grade: 2, ahead: ROAD, pwr: 211, ...more });
const TURN = { kind: 'turn', edge: 3, dir: 1, pick: 1 } as const, BEND = { id: 'junction:9', kind: 'junction', title: 'Junction in 250 m', body: 'Left Monte Fiamma\nStraight Alba Marina' };

class Line<S extends { t: string }> {
  said: S[] = []; closed: number | null = null; private seat: unknown;
  send(s: string) { if (this.closed !== null) throw new Error('closed'); this.said.push(JSON.parse(s) as S); } close(n: number) { this.closed = n; }
  serializeAttachment(x: unknown) { this.seat = structuredClone(x); } deserializeAttachment() { return structuredClone(this.seat); }
  get types() { return this.said.map((x) => x.t); } of<T extends S['t']>(t: T) { return this.said.filter((x): x is Extract<S, { t: T }> => x.t === t); } last<T extends S['t']>(t: T) { return this.of(t).at(-1); }
}
async function stage(at?: string) {
  let astra = true; const w = await world({ at, core: { 'astra.company': () => { if (!astra) throw new Refused('cannot', 'Astra hasn’t moved here yet.'); return { name: 'Ada', with: [] }; } } });
  const store = new Map<string, unknown>(), timers: { at: number; f: () => void }[] = [], lines: Line<ToRide | ToPhone>[] = []; let alarm: number | null = null, me!: Pair;
  const ctx = { getWebSockets: () => lines.filter((l) => l.closed === null), acceptWebSocket: (l: Line<ToRide>) => { lines.push(l); }, storage: { kv: { get: (k: string) => structuredClone(store.get(k)), put: (k: string, v: unknown) => { store.set(k, structuredClone(v)); }, delete: (k: string) => store.delete(k), list: ({ prefix = '' } = {}) => [...store].filter(([k]) => k.startsWith(prefix)).sort().map((x) => structuredClone(x)) }, setAlarm: async (t: number) => { alarm = t; }, deleteAlarm: async () => { alarm = null; }, deleteAll: async () => { store.clear(); } } };
  // (what an update of InFlite, or having been put away, leaves: what's in storage and on each line, and nothing it remembered)
  const wake = () => { me = new Pair(ctx as unknown as ConstructorParameters<typeof Pair>[0], w.env, w.deps, (ms, f) => { timers.push({ at: w.now() + ms, f }); }); }; wake();
  (w.env as { PAIR?: Rooms }).PAIR = { idFromName: (n) => { names.push(n); return n as unknown as DurableObjectId; }, get: () => ({ fetch: (r) => me.fetch(r) }) }; const names: string[] = [];
  const all = handlers(w.deps), t = tester('live', { ...all, ...pairHandlers(w.deps) }, w.env);
  const s = {
    w, t, store, names, lines, wake, away: () => { astra = false; }, ada: w.ada, alarm: () => alarm,
    async sit<S extends ToRide | ToPhone>(as: 'ride' | 'phone', access: string) { const l = new Line<S>(); assert.equal(await me.sit(l as unknown as WebSocket, { as, account: 'acc_ada', access }), true); return l; },
    ride: (access = 'ses_1') => s.sit<ToRide>('ride', access), phone: (access = 'ses_2') => s.sit<ToPhone>('phone', access),
    hear: (l: unknown, x: unknown) => me.hear(l as WebSocket, typeof x === 'string' ? x : JSON.stringify(x)),
    show: (l: unknown, more?: object) => s.hear(l, { t: 'f', data: shown(more) }),
    async gone(l: Line<never> | Line<ToRide> | Line<ToPhone>, code = 1000) { l.closed ??= code; await me.left(l as unknown as WebSocket, code); },
    async pass(ms: number) { const end = w.now() + ms; for (;;) { const t = timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (alarm !== null && alarm <= end && !(t && t.at <= alarm)) { await w.pass(Math.max(0, alarm - w.now())); alarm = null; await me.alarm(); continue; } if (!t) break; timers.splice(timers.indexOf(t), 1); await w.pass(t.at - w.now()); t.f(); } await w.pass(end - w.now()); },
    /** asks, and gives what the phone hears back */
    async ask(l: Line<ToPhone>, c: Command & { age?: number }, n = 1) { const had = l.said.length; await s.hear(l, { t: 'do', n, ...c }); return l.said.slice(had).find((x) => x.t === 'no' || x.t === 'did'); },
  }; return s;
}
type S = Awaited<ReturnType<typeof stage>>;
const pushes = (s: S) => s.w.queue.flatMap(({ job }) => job.do === 'push' ? [job] : []);
/** a phone that InFlite may notify, by its sign-in */
const known = async (s: S, access: string) => { const b = await browser(`https://fcm.googleapis.com/fcm/send/${access}`); return (await s.w.t.ok({ ...s.ada, access } as Actor, 'push.on', { body: { endpoint: b.sub.endpoint, keys: b.sub.keys, device: 'Phone' } })).id; };

test('a phone sees the ride as it goes, and one that opens late sees it at once', async () => {
  const s = await stage(), one = await s.phone(); assert.deepEqual(one.said, [{ t: 'ride', on: false }]);
  const ride = await s.ride(); assert.deepEqual(one.said.at(-1), { t: 'ride', on: true }); assert.deepEqual(ride.said, [{ t: 'phones', n: 1 }]);
  await s.show(ride, { name: 'Private', gps: [51, 0] }); const f = one.last('f')!; assert.equal(f.age, 0); assert.equal(f.data.pwr, 211); assert.ok(!JSON.stringify(f).includes('Private') && !('gps' in f.data));
  await s.pass(1500); const two = await s.phone('ses_3'); assert.deepEqual(two.types, ['ride', 'f']); assert.equal(two.last('f')!.age, 1500); assert.equal(ride.last('phones')!.n, 2); await s.gone(two); assert.equal(ride.last('phones')!.n, 1);
  // (12 seconds on, what it was isn't how it is)
  await s.pass(12000); assert.deepEqual((await s.phone('ses_4')).said, [{ t: 'ride', on: true }]);
  await s.gone(ride); assert.deepEqual(one.said.at(-1), { t: 'ride', on: false }); assert.deepEqual(s.names, []);
});
test('a ride that’s lost isn’t one that’s ended: the phone waits for it', async () => {
  const s = await stage(), phone = await s.phone(), ride = await s.ride(); await s.show(ride); const had = phone.said.length; await s.gone(ride, 1006); assert.equal(phone.said.length, had); assert.match((await s.ask(phone, { kind: 'pause' }) as { message: string }).message, /answering/);
  const back = await s.ride(); await s.show(back); assert.equal(phone.last('f')!.data.pwr, 211); assert.deepEqual(await s.ask(phone, { kind: 'pause' }), undefined); assert.equal(back.last('do')!.kind, 'pause');
});
test('a frame that can’t be right goes no further, and the ride goes on', async () => {
  const s = await stage(), phone = await s.phone(), ride = await s.ride(), log = console.error, wrote: string[] = []; console.error = (x) => { wrote.push(String(x)); };
  try { await s.show(ride); for (const x of [{ speed: 900 }, { ahead: [] }]) await s.show(ride, x); await s.hear(ride, 'not json'); await s.hear(ride, 'null'); await s.hear(ride, { t: 'later' }); } finally { console.error = log; }
  assert.equal(phone.of('f').length, 1); assert.equal(ride.closed, null); assert.equal(wrote.length, 1, 'said once, and not what was in it'); assert.doesNotMatch(wrote[0]!, /900|acc_ada/); await s.show(ride); assert.equal(phone.of('f').length, 2);
  await s.hear(ride, `{"t":"f","data":"${'x'.repeat(20000)}"}`); assert.equal(ride.closed, 1009); assert.deepEqual(phone.said.at(-1), { t: 'ride', on: false });
});
test('frames that come faster than any screen sends them are let go', async () => {
  const s = await stage(), phone = await s.phone(), ride = await s.ride(); for (let i = 0; i < 100; i++) await s.show(ride); const n = phone.of('f').length; assert.ok(n >= 4 && n <= 12, `${n}`); await s.pass(1000); await s.show(ride); assert.equal(phone.of('f').length, n + 1);
});
test('what’s asked goes to the ride at once, and its answer comes back to the one who asked', async () => {
  const s = await stage(), one = await s.phone(), two = await s.phone('ses_3'), ride = await s.ride(); await s.show(ride);
  await s.hear(one, { t: 'do', n: 41, ...TURN, watts: 900 }); assert.deepEqual(ride.said.at(-1), { t: 'do', n: 1, age: 0, ...TURN });
  assert.match((await s.ask(two, { kind: 'lap' }, 41) as { message: string }).message, /One thing at a time/);
  await s.hear(ride, { t: 'did', n: 1 }); assert.deepEqual(one.said.at(-1), { t: 'did', n: 41 }); assert.equal(two.of('did').length, 0); await s.hear(ride, { t: 'did', n: 1 }); assert.equal(one.of('did').length, 1);
  await s.hear(two, { t: 'do', n: 2, kind: 'lap' }); assert.equal(ride.last('do')!.n, 2); await s.hear(ride, { t: 'no', n: 2 }); assert.match(two.last('no')!.message, /couldn’t/); assert.equal(two.last('no')!.n, 2);
});
test('pause always gets through, whatever else is waiting', async () => {
  const s = await stage(), phone = await s.phone(), ride = await s.ride(); await s.show(ride); await s.hear(phone, { t: 'do', n: 1, ...TURN }); await s.hear(phone, { t: 'do', n: 2, kind: 'pause' }); assert.deepEqual(ride.of('do').map((x) => x.kind), ['turn', 'pause']);
  await s.hear(ride, { t: 'did', n: 2 }); assert.deepEqual(phone.said.at(-1), { t: 'did', n: 2 }); await s.hear(ride, { t: 'did', n: 1 }); assert.deepEqual(phone.said.at(-1), { t: 'did', n: 1 });
});
test('everything a phone asks is answered, however fast it’s pressed, and pause still gets through', async () => {
  const s = await stage(), phone = await s.phone(), ride = await s.ride(); await s.show(ride); for (let n = 1; n <= 30; n++) await s.hear(phone, { t: 'do', n, kind: 'lap' }); await s.hear(phone, { t: 'do', n: 31, kind: 'pause' });
  assert.deepEqual(ride.of('do').map((x) => x.kind), ['lap', 'pause']); await s.pass(5000); assert.deepEqual(phone.of('no').map((x) => x.n).sort((a, b) => a - b), Array.from({ length: 31 }, (_, i) => i + 1));
});
test('each thing asked is for the moment it was asked in', async () => {
  const s = await stage(), phone = await s.phone(), ride = await s.ride(), no = async (c: Parameters<S['ask']>[1]) => (await s.ask(phone, c) as { t: string; message: string } | undefined)?.message;
  assert.match(await no({ kind: 'lap' }) ?? '', /answering/, 'nothing heard of it yet'); await s.show(ride, { gear: 6, shifting: true });
  assert.match(await no({ ...TURN, edge: 4 }) ?? '', /passed/); assert.match(await no({ kind: 'wave' }) ?? '', /with anyone/); assert.match(await no({ kind: 'shift', gear: 5, delta: 1 }) ?? '', /changed/); assert.match(await no({ kind: 'erg' } as never) ?? '', /can’t do that/); assert.equal(ride.of('do').length, 0);
  // (pressed while the phone had no connection, and sent when it came back)
  assert.match(await no({ kind: 'lap', age: 5000 }) ?? '', /too late/); assert.match(await no({ kind: 'shift', gear: 6, delta: 1, age: 2200 }) ?? '', /too late/); assert.equal(await no({ kind: 'lap', age: 4999 }), undefined); assert.equal(ride.last('do')!.age, 4999);
  await s.hear(phone, { t: 'do', kind: 'lap' }); await s.hear(phone, { t: 'do', n: 'x', kind: 'lap' }); assert.equal(ride.of('do').length, 1, 'with no number there’s nothing to answer');
});
test('one that isn’t answered in five seconds is owned up to, a gear in 2.2, and another can be asked', async () => {
  const s = await stage(), phone = await s.phone(), ride = await s.ride(); await s.show(ride, { gear: 6, shifting: true }); await s.hear(phone, { t: 'do', n: 1, kind: 'shift', gear: 6, delta: 1 }); await s.pass(2199); assert.equal(phone.of('no').length, 0); await s.pass(1); assert.match(phone.last('no')!.message, /didn’t answer/);
  await s.show(ride); await s.hear(phone, { t: 'do', n: 2, kind: 'lap' }); await s.pass(4999); assert.equal(phone.of('no').length, 1); await s.pass(1); assert.deepEqual(phone.of('no').map((x) => x.n), [1, 2]);
  // (an answer that comes after that is for nobody)
  await s.hear(ride, { t: 'did', n: 2 }); assert.equal(phone.of('did').length, 0); await s.show(ride); await s.hear(phone, { t: 'do', n: 3, kind: 'lap' }); assert.equal(ride.of('do').length, 3);
  await s.gone(ride); assert.deepEqual(phone.of('no').map((x) => x.n), [1, 2, 3], 'and at once when the ride ends');
});
test('the newest screen has the ride, and the one before is told', async () => {
  const s = await stage(), phone = await s.phone(), one = await s.ride(); await s.show(one); await s.hear(phone, { t: 'do', n: 5, kind: 'lap' }); const two = await s.ride('ses_9');
  assert.deepEqual(one.said.at(-1), { t: 'bye', why: 'taken' }); assert.equal(one.closed, 4000); assert.equal(phone.last('no')!.n, 5); assert.ok(phone.of('ride').slice(1).every((x) => x.on), 'the phone still has a ride'); assert.deepEqual(two.said, [{ t: 'phones', n: 1 }]);
  await s.gone(one, 4000); await s.show(one, { pwr: 1 }); assert.equal(phone.of('f').length, 1, 'and is heard no more'); assert.match((await s.ask(phone, { kind: 'lap' }) as { message: string }).message, /answering/, 'what the last one showed isn’t this one’s'); await s.show(two, { pwr: 2 }); assert.equal(phone.last('f')!.data.pwr, 2);
});
test('four phones, and a fifth takes the first one’s place', async () => {
  const s = await stage(), ride = await s.ride(), all: Line<ToPhone>[] = []; for (let i = 0; i < 5; i++) { all.push(await s.phone(`ses_p${i}`)); await s.pass(10); } assert.deepEqual(all.map((l) => l.closed), [4000, null, null, null, null]); assert.deepEqual(all[0]!.said.at(-1), { t: 'bye', why: 'many' }); assert.equal(ride.last('phones')!.n, 4);
});
test('a phone that keeps losing its connection takes its own place, and not another’s', async () => {
  const s = await stage(), ride = await s.ride(), steady = await s.phone('ses_a'); await s.pass(10); const mine: Line<ToPhone>[] = []; for (let i = 0; i < 6; i++) { mine.push(await s.phone('ses_b')); await s.pass(10); }
  assert.equal(steady.closed, null); assert.deepEqual(mine.map((l) => l.closed), [4000, 4000, 4000, null, null, null]); assert.equal(ride.last('phones')!.n, 4);
});
test('half a day’s ride: a phone that only looks is to open again too, and neither they nor a locked one are told it’s over', async () => {
  const s = await stage(), hash = await known(s, 'ses_3'), locked = await s.phone('ses_3'), phone = await s.phone(), ride = await s.ride(); await s.hear(locked, { t: 'away', on: true }); await s.gone(locked, 1006);
  await s.pass(12 * HOUR + 1); await s.show(ride); assert.deepEqual(ride.said.at(-1), { t: 'bye', why: 'again' }); assert.equal(phone.of('ride').at(-1)!.on, true); const again = await s.ride(); await s.show(again, { alert: BEND }); assert.deepEqual(phone.said.at(-1), { t: 'bye', why: 'again' }); assert.equal(phone.closed, 4000); assert.equal(again.last('phones')!.n, 0);
  assert.deepEqual(pushes(s).map((x) => x.only), [hash]);
});
test('a line is open for half a day, and then is to be opened again', async () => {
  const s = await stage(), phone = await s.phone(), ride = await s.ride(); await s.pass(12 * HOUR); await s.show(ride); assert.equal(ride.closed, null); await s.pass(1); await s.show(ride); assert.deepEqual(ride.said.at(-1), { t: 'bye', why: 'again' }); await s.hear(phone, { t: 'away', on: false }); assert.deepEqual(phone.said.at(-1), { t: 'bye', why: 'again' });
});

test('an alert is sent to a phone that’s locked, and to no other device; said once, and thirty seconds from the last', async () => {
  const s = await stage(), hash = await known(s, 'ses_2'); await known(s, 'ses_1'); const phone = await s.phone(), ride = await s.ride(); await s.show(ride, { alert: BEND }); assert.equal(pushes(s).length, 0, 'they’re looking at it'); assert.ok(!('alert' in phone.last('f')!.data));
  await s.hear(phone, { t: 'away', on: true }); assert.equal(ride.last('phones')!.n, 0); const seen = phone.of('f').length; await s.show(ride, { alert: BEND }); await s.show(ride, { alert: BEND }); assert.equal(phone.of('f').length, seen, 'nobody’s looking');
  const [p, ...rest] = pushes(s); assert.deepEqual(rest, []); assert.deepEqual(p, { do: 'push', account: 'acc_ada', only: hash, at: s.w.now(), note: { title: 'Junction in 250 m', body: 'Left Monte Fiamma · Straight Alba Marina', url: '/astra/phone', tag: 'astra-ride', kind: 'fitness', urgent: true, ttl: 60, until: new Date(s.w.now() + MIN).toISOString() } });
  const next = { ...BEND, id: 'climb:4', kind: 'climb', title: 'Climb in 500 m' }; s.w.queue.length = 0; await s.pass(29000); await s.show(ride, { alert: next }); assert.equal(pushes(s).length, 0); await s.pass(1000); await s.show(ride, { alert: next }); assert.deepEqual(pushes(s).map((x) => x.note.title), ['Climb in 500 m']);
  // (looking again: no more, and it has the ride back at once)
  s.w.queue.length = 0; await s.hear(phone, { t: 'away', on: false }); assert.deepEqual(phone.types.slice(-2), ['ride', 'f']); assert.equal(ride.last('phones')!.n, 1); await s.pass(31000); await s.show(ride, { alert: { ...next, id: 'climb:9' } }); assert.equal(pushes(s).length, 0);
});
test('a locked phone’s line closes, and it’s told all the same: until it looks again, or the ride’s long over', async () => {
  const s = await stage(), ride = await s.ride(); await known(s, 'ses_2'); const phone = await s.phone(); await s.hear(phone, { t: 'away', on: true }); await s.gone(phone, 1006); await s.show(ride, { alert: BEND }); assert.equal(pushes(s).length, 1); s.w.queue.length = 0;
  // (the ride's screen lost its connection for a minute, and InFlite was updated)
  await s.gone(ride, 1006); await s.pass(MIN); s.wake(); const again = await s.ride(); await s.pass(HOUR); await s.show(again, { alert: { ...BEND, id: 'junction:10' } }); assert.equal(pushes(s).length, 1); s.w.queue.length = 0;
  await s.gone(again); await s.pass(10 * MIN); const other = await s.ride(); await s.show(other, { alert: { ...BEND, id: 'junction:11' } }); assert.equal(pushes(s).length, 0, 'another day’s ride isn’t what they asked about');
  await s.hear(await s.phone(), { t: 'away', on: true }); await s.phone(); await s.show(other, { alert: { ...BEND, id: 'junction:12' } }); assert.equal(pushes(s).length, 0, 'one that has opened is looking');
});
test('the next ride’s first junction is said, though it’s as far along as the last one’s', async () => {
  const s = await stage(), phone = await s.phone(), one = await s.ride(); await known(s, 'ses_2'); await s.hear(phone, { t: 'away', on: true }); await s.show(one, { alert: BEND }); await s.gone(one); await s.pass(MIN); await s.show(await s.ride(), { alert: BEND }); assert.equal(pushes(s).length + s.w.out.length, 2);
});
test('thirty in an hour, also after InFlite is updated in the middle of it; and one that’s damaged is only not said', async () => {
  const s = await stage(), ride = await s.ride(), phone = await s.phone(); await known(s, 'ses_2'); await s.hear(phone, { t: 'away', on: true }); for (let i = 0; i < 40; i++) { if (i === 20) { s.wake(); } await s.show(ride, { alert: { ...BEND, id: `junction:${i}` } }); await s.pass(31000); } assert.equal(pushes(s).length + s.w.out.length, 30);
  await s.pass(HOUR); await s.hear(phone, { t: 'away', on: false }); const seen = phone.of('f').length; await s.show(ride, { alert: { id: 'elsewhere' } }); assert.equal(phone.of('f').length, seen + 1);
});
test('a phone that can’t be notified is no trouble', async () => { const s = await stage(), ride = await s.ride(), phone = await s.phone(); await s.hear(phone, { t: 'away', on: true }); await s.show(ride, { alert: BEND }); assert.equal(pushes(s).length, 0); });

test('nothing of a ride is ever kept, and after it nothing at all', async () => {
  const s = await stage(), ride = await s.ride(), phone = await s.phone(); await known(s, 'ses_2'); await s.show(ride); await s.hear(phone, { t: 'do', n: 1, ...TURN }); await s.hear(ride, { t: 'did', n: 1 }); assert.equal(s.store.size, 0); assert.equal(s.alarm(), null, 'nor is there a clock running');
  await s.hear(phone, { t: 'away', on: true }); await s.show(ride, { alert: BEND }); assert.deepEqual([...s.store.keys()].sort(), ['away:ses_2', 'told']); assert.doesNotMatch(JSON.stringify([...s.store.values(), ...s.lines.map((l) => l.deserializeAttachment())]), /junction|Monte|211|ahead/);
  s.wake(); const late = await s.phone('ses_5'); assert.deepEqual(late.said, [{ t: 'ride', on: true }], 'what it remembered went with it'); assert.equal(ride.last('phones')!.n, 1);
  await s.gone(ride); await s.gone(phone); await s.gone(late); await s.pass(2 * HOUR); assert.equal(s.store.size, 0); assert.equal(s.alarm(), null);
});
test('a sign-in that has ended takes its line with it, and doesn’t get another', async () => {
  const s = await stage(), ride = await s.ride(), phone = await s.phone(), other = await s.phone('ses_3'); await s.hear(phone, { t: 'away', on: true }); await endPair(s.w.env, 'acc_ada', ['ses_2', 'ses_7']);
  assert.deepEqual(phone.said.at(-1), { t: 'bye', why: 'signed-out' }); assert.equal(phone.closed, 4001); assert.deepEqual([ride.closed, other.closed], [null, null]); assert.ok(!s.store.has('away:ses_2')); assert.equal(await (new Pair({ getWebSockets: () => [], storage: { kv: { get: (k: string) => s.store.get(k) } } } as never, s.w.env, s.w.deps)).sit(new Line() as never, { as: 'phone', account: 'acc_ada', access: 'ses_7' }), false);
  await endPair(s.w.env, 'acc_ada', undefined, 'ses_3'); assert.equal(ride.closed, 4001); assert.equal(other.closed, null); assert.deepEqual(other.said.at(-1), { t: 'ride', on: false }); await s.pass(10 * MIN); assert.equal(s.store.size, 0);
});
test('someone who leaves InFlite leaves nothing here', async () => {
  const s = await stage(), ride = await s.ride(), phone = await s.phone(); await s.hear(phone, { t: 'away', on: true }); await s.t.ok(s.ada, 'astra.next.send', { body: { route: 'lake', dir: 1 } }); await endPair(s.w.env, 'acc_ada'); assert.deepEqual([ride.closed, phone.closed], [4001, 4001]); assert.deepEqual([...s.store.keys()].sort(), ['ended:ses_1', 'ended:ses_2'], 'but that they’ve gone, for a moment'); await s.pass(10 * MIN); assert.equal(s.store.size, 0); assert.equal(s.alarm(), null);
  // (a room that's just being started again may not answer the first time)
  const real = s.w.env.PAIR!; let tries = 0; const again = await s.ride(); (s.w.env as { PAIR?: Rooms }).PAIR = { ...real, get: (id) => ({ fetch: (r) => { if (!tries++) throw new Error('reset'); return real.get(id).fetch(r); } }) }; await endPair(s.w.env, 'acc_ada'); assert.equal(again.closed, 4001);
  // (before there's a room for it, there's nothing to do)
  await endPair({ ...s.w.env, PAIR: undefined }, 'acc_ada');
});

test('one route waits for the next ride, for ten minutes, and only one screen gets it', async () => {
  const s = await stage(), send = (body: object) => s.t.call(s.ada, 'astra.next.send', { body }); assert.deepEqual(await s.t.ok(s.ada, 'astra.next'), { next: null });
  const { next } = await s.t.ok(s.ada, 'astra.next.send', { body: { route: 'lake', dir: -1 } }); assert.deepEqual({ ...next, id: '' }, { id: '', route: 'lake', dir: -1, until: '2026-12-21T09:10:00.000Z' }); assert.deepEqual(await s.t.ok(s.ada, 'astra.next'), { next }); assert.deepEqual([...new Set(s.names)], ['acc_ada']);
  const both = await Promise.all([1, 2].map(() => s.t.call(s.ada, 'astra.next.take', { params: { id: next!.id } }))), got = both.find((r) => r.ok)!, not = both.find((r) => !r.ok)!; assert.deepEqual(got.ok && [got.body, got.touched], [{ route: 'lake', dir: -1 }, [{ space: 'acc_ada', kind: 'astra', seq: undefined }]]); assert.equal(!not.ok && not.error.code, 'not_found'); assert.deepEqual(await s.t.ok(s.ada, 'astra.next'), { next: null });
  const r = await send({ route: 'summit1', dir: 1 }); assert.ok(r.ok && r.touched![0]!.kind === 'astra'); await s.pass(10 * MIN - 1); const old = (await s.t.ok(s.ada, 'astra.next')).next!; await s.pass(1); assert.deepEqual(await s.t.ok(s.ada, 'astra.next'), { next: null }); const late = await s.t.call(s.ada, 'astra.next.take', { params: { id: old.id } }); assert.equal(!late.ok && late.error.code, 'not_found'); assert.equal(s.store.size, 0);
});
test('a route takes another’s place only when that’s the one that was seen', async () => {
  const s = await stage(), send = async (body: object) => { const r = await s.t.call(s.ada, 'astra.next.send', { body }); return r.ok ? (r.body as { next: { id: string } }).next.id : r.error.code; }, one = await send({ route: 'lake', dir: 1 });
  assert.equal(await send({ route: 'cervo', dir: 1 }), 'changed_elsewhere'); assert.equal(await send({ route: 'cervo', dir: 1, replaces: 'nxt_other' }), 'changed_elsewhere'); const two = await send({ route: 'cervo', dir: 1, replaces: one }); assert.notEqual(two, one); assert.equal((await s.t.ok(s.ada, 'astra.next')).next!.route, 'cervo'); assert.equal(await send({ route: 'pass1', dir: 1, replaces: one }), 'changed_elsewhere');
  await s.t.ok(s.ada, 'astra.next.take', { params: { id: two } }); assert.match(await send({ route: 'pass1', dir: 1, replaces: two }), /^nxt_/, 'nothing’s waiting, so nothing’s in the way');
});
test('sent again when the answer was lost, it’s the same one, and nobody else’s', async () => {
  const s = await stage(), send = (body: object) => s.t.ok(s.ada, 'astra.next.send', { body } as never), one = await send({ route: 'lake', dir: 1 }); await s.pass(MIN); const again = await send({ route: 'lake', dir: 1 }); assert.equal(again.next!.id, one.next!.id); assert.equal(again.next!.until, new Date(s.w.now() + 10 * MIN).toISOString());
  const two = await send({ route: 'cervo', dir: 1, replaces: one.next!.id }); assert.notEqual(two.next!.id, one.next!.id); assert.deepEqual(await send({ route: 'cervo', dir: 1, replaces: one.next!.id }), two); const r = await s.t.call(s.ada, 'astra.next.send', { body: { route: 'cervo', dir: -1 } }); assert.equal(!r.ok && r.error.code, 'changed_elsewhere');
});
test('a key that may only look at rides can’t join one, or steer it', async () => {
  const s = await stage(), key = (scopes: string[]) => ({ ...s.ada, via: 'token', scopes }) as Actor, to = { query: { as: 'phone' as const }, headers: { upgrade: 'websocket' } };
  assert.equal((await s.t.raw(key(['rides:read']), 'astra.pair', to)).status, 403); for (const via of ['token', 'app'] as const) for (const route of ['astra.pair', 'astra.world', 'live'] as const) assert.equal((await s.t.raw({ ...key(['rides:read', 'rides:write']), via }, route, to as never).catch(() => ({ status: 0 }))).status, 403, `${via} ${route}`);
});
test('only a route everyone has can be sent, and only once Astra’s here', async () => {
  const s = await stage(); for (const route of ['imported', '__proto__', 'summit99', newId('itm')]) { const r = await s.t.call(s.ada, 'astra.next.send', { body: { route, dir: 1 } }); assert.deepEqual(!r.ok && [r.error.code, r.error.field], ['bad_request', 'route'], route); }
  const plain = await s.t.raw(s.ada, 'astra.pair', { query: { as: 'phone' } }); assert.equal(plain.status, 400); s.away(); const r = await s.t.call(s.ada, 'astra.next.send', { body: { route: 'lake', dir: 1 } }); assert.deepEqual(!r.ok && [r.error.code, r.error.message], ['cannot', 'Astra hasn’t moved here yet.']); assert.equal((await s.t.raw(s.ada, 'astra.pair', { query: { as: 'phone' }, headers: { upgrade: 'websocket' } })).status, 422); for (const [n, q] of [['astra.next', {}], ['astra.next.take', { params: { id: 'nxt_1' } }]] as const) { const no = await s.t.call(s.ada, n, q as never); assert.equal(!no.ok && no.error.message, 'Astra hasn’t moved here yet.', n); }
  (s.w.env as { PAIR?: Rooms }).PAIR = undefined; for (const [n, q] of [['astra.next', {}], ['astra.pair', { query: { as: 'phone' } }]] as const) { const none = await s.t.call(s.ada, n, q as never); assert.equal(!none.ok && none.error.code, 'cannot', n); }
});
