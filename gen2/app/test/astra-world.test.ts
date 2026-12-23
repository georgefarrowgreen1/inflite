// The road and a phone beside it, over sockets that answer late, out of order or not at all, and drop when it's worst.
import test from 'node:test'; import assert from 'node:assert/strict'; import { ALONE, WATCHED } from '@inflite/astra/rules/pair.js'; import type { Command, SocketLike } from '@inflite/astra';
import { worldOf, type Line } from '../src/screens/astra/world.ts'; import { shareRide } from '../src/screens/astra/pair-ride.ts';

interface Played extends Line { event: string | null; sent: any[]; opens(): void; says(m: object): void; drops(): void; shut: boolean }
/** Every line that's been opened, and a clock that's moved by hand. */
function wires() {
  const all: Played[] = [], timers = new Set<{ at: number; go(): void }>(), w = { all, at: 0, get last() { return all.at(-1)!; }, open: (event: string | null = null): Line => { const l: Played = { readyState: 0, bufferedAmount: 0, onopen: null, onmessage: null, onclose: null, onerror: null, event, sent: [], shut: false, send(t) { if (l.readyState !== 1) throw new Error('not open'); l.sent.push(t === 'ping' ? t : JSON.parse(t as string)); }, close() { l.shut = true; (l as { readyState: number }).readyState = 3; }, opens() { (l as { readyState: number }).readyState = 1; l.onopen?.call(l as never, {} as never); }, says(m) { l.onmessage?.call(l as never, { data: JSON.stringify(m) } as never); }, drops() { (l as { readyState: number }).readyState = 3; l.onclose?.call(l as never, {} as never); } }; all.push(l); return l; },
    later: (go: () => void, ms: number) => { const t = { at: w.at + ms, go }; timers.add(t); return () => { timers.delete(t); }; }, now: () => w.at, pass(ms: number) { const end = w.at + ms; for (;;) { const t = [...timers].filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!t) break; timers.delete(t); w.at = Math.max(w.at, t.at); t.go(); } w.at = end; } }; return w;
}
const road = (w = wires()) => ({ w, r: worldOf({ open: w.open, account: 'acc_maya', now: w.now, later: w.later }) }), tom = { id: 'acc_tom', name: 'Tom' }, codeOf = (p: Promise<unknown>) => p.then(() => 'done', (e) => (e as { code?: string }).code), at = (l: Played, i: number, more: object = {}) => l.says({ t: 'at', n: l.sent[i].n, now: 5, riders: [], ...more });

test('answers that come out of order each go to whoever asked', async () => {
  const { w, r } = road(), join = r.ask('join', { edge: 1 }), list = r.ask('list', {}); w.last.opens(); assert.deepEqual(w.last.sent.map((m) => [m.t, m.op, m.edge]), [['at', 'join', 1], ['at', 'list', undefined]]); at(w.last, 1, { riders: [tom] }); at(w.last, 0, { session: 'rid_1' });
  assert.deepEqual(await list, { now: 5, riders: [tom] }); const j = await join; assert.equal(j.session, 'rid_1'); assert.match(j.relay!, /^[0-9a-f]{96}$/); assert.equal(w.all.length, 1);
});
test('no answer is a failure in good time, one that comes after it is nobody’s, and a refusal says why', async () => {
  const { w, r } = road(), late = codeOf(r.ask('move', { session: 'x' })); w.last.opens(); w.pass(3200); assert.equal(await late, 'offline'); at(w.last, 0); const no = r.ask('move', { session: 'x' }); w.last.says({ t: 'no', n: w.last.sent.at(-1).n, code: 'changed_elsewhere', message: 'Your ride lost touch.' }); await assert.rejects(no, { code: 'changed_elsewhere', message: 'Your ride lost touch.' });
  const stop = new AbortController(), gone = r.ask('list', {}, stop.signal); stop.abort(); await assert.rejects(gone, { name: 'AbortError' });
});
test('dropped in the middle of joining: said at once, opened again only when it’s kind to, and later each time', async () => {
  const { w, r } = road(), join = codeOf(r.ask('join', {})); w.last.opens(); w.last.drops(); assert.equal(await join, 'offline'); assert.equal(await codeOf(r.ask('join', {})), 'offline'); assert.equal(w.all.length, 1); w.pass(1600); const again = codeOf(r.ask('join', {})); assert.equal(w.all.length, 2); w.last.drops(); await again; w.pass(1600); assert.equal(await codeOf(r.ask('join', {})), 'offline'); assert.equal(w.all.length, 2);
  w.pass(1600); const good = r.ask('join', {}); w.last.opens(); at(w.last, 0, { session: 'rid_2' }); assert.equal((await good).session, 'rid_2');
});
test('the faster way: poses both ways, with numbers that only rise whatever the engine’s do', async () => {
  const { w, r } = road(), j = r.ask('join', {}); w.last.opens(); at(w.last, 0, { session: 'rid_1' }); await j; const heard: any[] = [], states: string[] = [], use = () => { const s: SocketLike = r.connect(); s.onopen = () => states.push('open'); s.onclose = () => states.push('close'); s.onmessage = (e) => heard.push(JSON.parse(e.data)); assert.equal(s.readyState, 0); w.pass(0); return s; };
  const a = use(); assert.deepEqual([a.protocol, a.readyState, states], ['astra-v1', 1, ['open']]); a.send(JSON.stringify({ seq: 1, edge: 2, s: 5 })); a.send(JSON.stringify({ seq: 2, edge: 2, s: 6 })); assert.deepEqual(w.last.sent.slice(1), [{ t: 'p', seq: 1, edge: 2, s: 5 }, { t: 'p', seq: 2, edge: 2, s: 6 }]);
  w.last.says({ t: 'ack', ack: 2, now: 9 }); w.last.says({ t: 'p', id: 'acc_tom', updated: 7, edge: 2 }); assert.deepEqual(heard, [{ ack: 2, now: 9 }, { id: 'acc_tom', updated: 7, edge: 2 }]); a.close(); const b = use(); b.send(JSON.stringify({ seq: 1, edge: 3 })); assert.equal(w.last.sent.at(-1).seq, 3); w.last.says({ t: 'ack', ack: 3, now: 10 }); assert.deepEqual(heard.at(-1), { ack: 1, now: 10 });
  w.last.drops(); assert.deepEqual([b.readyState, states], [3, ['open', 'open', 'close']]); assert.equal(use().readyState, 3);
});
test('a race has a room of its own, and one that’s over says so and isn’t opened again', async () => {
  const { w, r } = road(), free = codeOf(r.ask('list', {})); w.last.opens(); const race = r.ask('join', { room: 'evt_1' }); assert.equal(await free, 'offline'); assert.deepEqual(w.all.map((l) => [l.event, l.shut]), [[null, true], ['evt_1', false]]); w.last.opens(); assert.equal(w.last.sent[0].room, 'evt_1'); at(w.last, 0, { session: 's' }); await race;
  const more = codeOf(r.ask('move', { room: 'evt_1' })); w.last.says({ t: 'bye', why: 'over' }); assert.deepEqual([await more, await codeOf(r.ask('move', { room: 'evt_1' })), w.all.length], ['not_allowed', 'not_allowed', 2]);
});
test('signed out, the ride’s told and goes on alone; half a day in, it’s opened again', async () => {
  const { w, r } = road(), a = codeOf(r.ask('move', {})); w.last.opens(); w.last.says({ t: 'bye', why: 'again' }); assert.equal(await a, 'offline'); const b = codeOf(r.ask('move', {})); assert.equal(w.all.length, 2); w.last.opens(); w.last.says({ t: 'bye', why: 'signed-out' }); assert.deepEqual([await b, await codeOf(r.ask('move', {})), await codeOf(r.ask('join', { room: 'evt_1' })), w.all.length], ['signed_out', 'signed_out', 'signed_out', 2]);
});
test('talking: who’s there, and what they’ve sent since it was last asked', async () => {
  const { w, r } = road(), j = r.ask('join', {}); w.last.opens(); at(w.last, 0, { session: 's' }); await j; w.last.says({ t: 'sig', from: 'acc_tom', type: 'offer', sdp: 'v=0' }); const v = r.voice({ session: 's', on: true }); w.last.says({ t: 'mic', n: w.last.sent.at(-1).n, peers: ['acc_tom'] });
  assert.deepEqual(await v, { id: 'acc_maya', peers: ['acc_tom'], signals: [{ id: 'acc_tom', type: 'offer', sdp: 'v=0' }] }); await r.signal({ session: 's', to: 'acc_tom', type: 'answer', sdp: 'v=0 b' }); assert.deepEqual({ ...w.last.sent.at(-1), n: 0 }, { t: 'sig', n: 0, to: 'acc_tom', type: 'answer', sdp: 'v=0 b' }); const none = r.voice({ session: 's', on: true }); w.last.says({ t: 'mic', n: w.last.sent.at(-1).n, peers: [] }); assert.deepEqual((await none).signals, []);
});
test('it’s kept awake while it’s used, let go of when it isn’t, and closed for good', async () => { const { w, r } = road(), a = codeOf(r.ask('list', {})); w.last.opens(); at(w.last, 0); await a; w.pass(20_000); assert.equal(w.last.sent.at(-1), 'ping'); w.pass(45_000); assert.equal(w.last.shut, true); r.close(); assert.equal(await codeOf(r.ask('list', {})), 'offline'); assert.equal(w.all.length, 1); });

function phone() { const w = wires(), did: Command[] = [], said: string[] = [], x = { can: true, broken: false }; const stop = shareRide({ open: () => w.open(), now: w.now, later: w.later }, () => { if (x.broken) throw new Error('between'); return { seconds: w.at }; }, (c) => { did.push(c); return x.can; }, (s) => said.push(s)); return { w, did, said, stop, x }; }
test('a phone: sent now and then with nobody looking, and four times a second with somebody', () => {
  const { w, stop, x } = phone(); w.last.opens(); assert.equal(w.last.sent.length, 1); w.pass(ALONE); assert.equal(w.last.sent.length, 2); w.last.says({ t: 'phones', n: 1 }); assert.equal(w.last.sent.length, 3); w.pass(WATCHED * 4); assert.equal(w.last.sent.length, 7); x.broken = true; w.pass(WATCHED * 2); x.broken = false; w.pass(WATCHED); assert.equal(w.last.sent.length, 8); (w.last as { bufferedAmount: number }).bufferedAmount = 1e6; w.pass(5000); assert.equal(w.last.sent.length, 8); stop(); assert.equal(w.last.shut, true); w.pass(1e5); assert.equal(w.all.length, 1);
});
test('what it asks is done and answered; what’s too late, or can’t be, is refused', () => {
  const { w, did, x } = phone(); w.last.opens(); const ask = (m: object) => { w.last.says({ t: 'do', n: 4, age: 0, ...m }); return w.last.sent.filter((s) => s.t !== 'f').at(-1); }; assert.deepEqual(ask({ kind: 'lap' }), { t: 'did', n: 4 }); assert.deepEqual(did, [{ kind: 'lap' }]);
  assert.deepEqual(ask({ kind: 'shift', gear: 3, delta: 1, age: 2300 }), { t: 'no', n: 4 }); assert.deepEqual(ask({ kind: 'dance' }), { t: 'no', n: 4 }); assert.equal(did.length, 1); x.can = false; assert.deepEqual(ask({ kind: 'pause' }), { t: 'no', n: 4 });
});
test('lost, it’s opened again; taken by another screen, it’s said once and left', () => {
  const { w, said } = phone(); w.last.opens(); w.last.drops(); w.pass(1600); assert.equal(w.all.length, 2); w.last.opens(); w.last.says({ t: 'bye', why: 'again' }); w.last.drops(); w.pass(1600); assert.equal(w.all.length, 3); w.last.opens(); w.last.says({ t: 'bye', why: 'taken' }); w.pass(1e6); assert.equal(w.all.length, 3); assert.equal(said.length, 1);
});
