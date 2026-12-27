// The queue every ride goes by, against a pretend InFlite that loses answers, gives wrong ones and refuses: a ride is let go of here only once
// it's said to be there, byte for byte. tests/e2e/rides-queue.test.ts puts the same to a browser's own store, locks and tabs.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto'; import { setImmediate as turn } from 'node:timers/promises';
import { signal } from '@preact/signals'; import { CallFailed, type Call } from '@inflite/client'; import type { ErrorCode } from '@inflite/contract'; import { routes } from '@inflite/contract';
import { memoryRides, type RideDb } from '../src/parts/ride/db.ts'; import { rideId, rideQueue, saidAfter, type Came, type Done, type Note, type SaveRide } from '../src/parts/rides.ts'; import { ride } from './ride-kept.ts';

const START = 1766300000000, bytes = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer, sha = (b: ArrayBuffer) => createHash('sha256').update(new Uint8Array(b)).digest('hex'), MIN = 60e3;
const morning = (more: Partial<SaveRide> = {}): SaveRide => ({ by: 'recorder', start: START, name: 'Morning ride', sport: 'ride', indoor: false, minutes: 72, file: bytes('a ride'), ...more });
interface Act { id: string; version: number; effort?: number; notes?: string }
type Asked = { name: string; query: Record<string, unknown>; params: { id: string }; body: ArrayBuffer & Partial<Act>; signal: AbortSignal };
/** What InFlite has, and how it's behaving. `say` may refuse or lose an answer: before anything's done, or `after` it. */
function inflite() {
  const w = { acts: new Map<string, Act>(), files: new Map<string, string>(), as: new Map<string, string>(), asked: [] as string[], home: 'here', /** it's here just after that's refused */ comes: false, who: 'acc_maya' as string | null, watch: null as string | null, wrong: undefined as object | null | undefined, before: [] as (Error | null)[], after: [] as (Error | null)[], extras: true, busy: 0, most: 0, hold: null as Promise<void> | null, sent: [] as Asked['query'][] };
  const call = async (name: string, a: Asked) => {
    const no = (code: ErrorCode | 'offline', m?: string) => { throw new CallFailed(code, m); }; w.asked.push(name); if (!w.who) no('signed_out'); const first = w.before.shift(); if (first) throw first; let out: unknown;
    if (name === 'fitness.get') out = { home: w.home };
    else if (name === 'fitness.add') {
      const q = (routes['fitness.add'].query as unknown as { parse(x: unknown): Record<string, string> }).parse(a.query), hash = sha(a.body); w.sent.push(a.query); w.most = Math.max(w.most, ++w.busy); try { await w.hold; await turn(); } finally { w.busy--; } a.signal?.throwIfAborted(); if (w.home !== 'here') { const e = new CallFailed('cannot', 'Your training is still in the older InFlite.', { field: 'older' }); if (w.comes) w.home = 'here'; throw e; } if (!w.extras && a.query.gear) no('not_found');
      const known = q.id ? w.as.get(q.id) : w.files.get(hash), id = known ?? w.watch ?? q.id ?? `itm_${hash.slice(0, 8)}`; if (!w.acts.has(id)) w.acts.set(id, { id, version: 1 }); if (q.id) w.as.set(q.id, id); w.files.set(hash, id);
      out = { added: known || w.watch ? [] : [id], already: known || w.watch ? [id] : [], unread: [], kept: q.id ? { id: q.id, size: a.body.byteLength, sha256: hash } : null }; if (w.wrong !== undefined) out = w.wrong && 'added' in w.wrong ? w.wrong : { ...out as object, kept: w.wrong };
    } else { const act = w.acts.get(w.as.get(a.params.id) ?? a.params.id); if (!act) return no('not_found');
      if (name === 'fitness.activity') out = { ...act }; else { const { version, ...more } = JSON.parse(JSON.stringify(a.body)) as Act; if (version !== act.version) no('changed_elsewhere'); Object.assign(act, more, { version: act.version + 1 }); out = { activity: act, journal: 'jrn_1' }; } }
    const last = w.after.shift(); if (last) throw last; return out;
  };
  return Object.assign(w, { call: call as unknown as Call });
}
/** A device: its store, its clock, and any number of tabs, each a page that can go at any moment. */
function device(db: RideDb = memoryRides()) {
  const there = inflite(), clock = { now: START + 1e7 }, locks = new Map<string, Promise<unknown>>(), tabs = new Set<{ hear: (n: Note) => void; gone: boolean }>(), timers = new Set<{ at: number; go(): void; of: { gone: boolean } }>();
  /** Until all that can happen by itself has. (A hash is made on another thread, so the ones asked for before these are done too, however busy the machine.) */
  const settle = async () => { for (let i = 0; i < 8; i++) { await Promise.all([1, 2, 3, 4].map(() => crypto.subtle.digest('SHA-256', new Uint8Array(1)))); for (let n = 0; n < 12; n++) await turn(); } };
  const tab = (account: string | null = 'acc_maya', wrap: (db: RideDb) => RideDb = (x) => x, whose?: () => Promise<string>) => {
    const me = signal<{ account: string; leaves?: string } | null>(account ? { account } : null), online = signal(true), page = { hear: (_: Note) => {}, gone: false }, never = new Promise<never>(() => {}), done: Done[] = [], reach = { able: true }; let shut = () => {}; const left = new Promise<void>((ok) => { shut = ok; }); tabs.add(page); const kept = wrap(db);
    const alive = <T>(p: Promise<T>) => p.then((x) => page.gone ? never : x, (e) => { if (page.gone) return never; throw e; });
    const q = rideQueue({ open: async () => kept, call: ((n: never, a: never) => alive((there.call as (n: never, a: never) => Promise<unknown>)(n, a))) as unknown as Call, me, whose, online, reachable: () => reach.able, now: () => clock.now, done: (d) => done.push(d),
      later: (go, ms) => { const t = { at: clock.now + ms, go, of: page }; timers.add(t); return () => timers.delete(t); },
      // (a tab that goes gives back what it had)
      lock: (name, go) => { const p = (locks.get(name) ?? Promise.resolve()).then(() => page.gone ? never : Promise.race([go(), left.then(() => never)])); locks.set(name, Promise.race([p.catch(() => {}), left])); return p; },
      tabs: { post: (n) => { for (const t of tabs) if (t !== page && !t.gone) t.hear(structuredClone(n)); }, hear: (f) => { page.hear = f; } } });
    return { ...q, me, online, reach, done, close() { page.gone = true; shut(); } };
  };
  /** Time goes by, and what was put off till then happens. */
  const pass = async (ms: number) => { const to = clock.now + ms; for (;;) { await settle(); const next = [...timers].filter((t) => t.at <= to).sort((a, b) => a.at - b.at)[0]; if (!next) break; timers.delete(next); clock.now = Math.max(clock.now, next.at); if (!next.of.gone) next.go(); } clock.now = to; await settle(); };
  return { db, there, clock, tab, settle, pass };
}
const lost = () => new CallFailed('offline'), refused = (code: ErrorCode, message?: string, retry?: number, field?: string) => new CallFailed(code, message, { retry, field });

test('a ride’s on this device before anyone’s told, goes up as one ride with what was said of it, and is then let go of', async () => {
  const d = device(), t = d.tab(); let go = () => {}; d.there.hold = new Promise((ok) => { go = ok; }); const { item } = await t.saveRide(morning({ distance: 31400, climb: 210, gear: 'gea_1', session: 'itm_s1', route: 'itm_r1' }));
  assert.equal(item, await rideId('acc_maya', START)); assert.equal((await d.db.sending('acc_maya')).length, 1); assert.deepEqual(t.saving.value.map(({ id: _, ...x }) => x), [{ item, name: 'Morning ride', start: START, minutes: 72, say: null }]);
  await d.settle(); assert.deepEqual(d.there.sent, [{ name: 'Morning ride.fit', id: item, title: 'Morning ride', sport: 'ride', indoor: '0', gear: 'gea_1', session: 'itm_s1', route: 'itm_r1', by: 'recorder' }]); assert.equal(t.saving.value.length, 1, 'still here while it’s on its way'); go(); await d.settle();
  assert.deepEqual([[...d.there.acts.keys()], t.saving.value, await d.db.sending('acc_maya')], [[item], [], []]);
});
test('Astra’s ride says which road, and how much of it', async () => { const d = device(), t = d.tab(); await t.saveRide(morning({ by: 'astra', indoor: true, course: 'coast', ridden: 12000 })); await d.settle(); const { by, course, ridden, indoor } = d.there.sent[0]!; assert.deepEqual({ by, course, ridden, indoor }, { by: 'astra', course: 'coast', ridden: 12000, indoor: '1' }); });
test('sent five times with every answer lost, it’s one activity', async () => {
  const d = device(), t = d.tab(); d.there.after = [lost(), lost(), lost(), lost()]; await t.saveRide(morning()); await d.settle(); assert.equal(t.saving.value.length, 1); await d.pass(3 * 60 * MIN); assert.deepEqual([d.there.sent.length, d.there.acts.size, t.saving.value.length, (await d.db.sending('acc_maya')).length], [5, 1, 0, 0]);
});
test('it’s kept until size and hash both match, and a wrong one of either keeps it', async () => {
  const d = device(), t = d.tab(), file = bytes('a ride'), id = await rideId('acc_maya', START); d.there.wrong = null; await t.saveRide(morning());
  for (const wrong of [null, { id, size: 7, sha256: sha(file) }, { id, size: 6, sha256: sha(bytes('a rode')) }, {}]) { d.there.wrong = wrong; await d.pass(31 * MIN); assert.deepEqual([t.saving.value.length, t.saving.value[0]?.say, (await d.db.sending('acc_maya')).length], [1, null, 1], JSON.stringify(wrong)); }
  d.there.wrong = undefined; await d.pass(31 * MIN); assert.deepEqual([t.saving.value.length, (await d.db.sending('acc_maya')).length], [0, 0]);
});
test('no connection keeps it, and one sends it at once', async () => {
  const d = device(), t = d.tab(); t.online.value = false; t.reach.able = false; await t.saveRide(morning()); await d.pass(3 * 60 * MIN); assert.deepEqual([d.there.asked.length, t.saving.value.length], [0, 1], 'nothing’s even tried while the device says there’s none');
  t.reach.able = true; t.online.value = true; await d.settle(); assert.deepEqual([d.there.acts.size, t.saving.value.length], [1, 0]);
});
test('while the account’s to be deleted it waits, with nothing said of it, and goes at once when that’s kept', async () => {
  const d = device(), t = d.tab(); t.me.value = { account: 'acc_maya', leaves: '2026-07-15T09:00:00Z' }; d.there.before = Array.from({ length: 50 }, () => refused('not_allowed', undefined, undefined, 'leaving')); await t.saveRide(morning()); await d.pass(3 * 60 * MIN); assert.deepEqual([t.saving.value.map((x) => x.say), t.done, (await d.db.sending('acc_maya')).length], [[null], [], 1]);
  d.there.before = []; t.me.value = { account: 'acc_maya' }; await d.settle(); assert.deepEqual([d.there.acts.size, t.saving.value.length], [1, 0]);
});
test('it tries again after 1, 5 and 30 minutes, then each 30', async () => {
  const d = device(), t = d.tab(), when: number[] = [], from = d.clock.now; d.there.before = Array.from({ length: 5 }, lost); await t.saveRide(morning()); await d.settle(); let n = d.there.asked.length; when.push(0);
  for (let i = 0; i < 100; i++) { await d.pass(MIN); if (d.there.asked.length > n) { n = d.there.asked.length; when.push((d.clock.now - from) / MIN); } } assert.deepEqual(when, [0, 1, 6, 36, 66, 96]); assert.equal(t.saving.value.length, 0);
});
test('a line that comes and goes doesn’t send the same ride over and over', async () => {
  const d = device(), t = d.tab(); d.there.before = Array.from({ length: 50 }, lost); await t.saveRide(morning()); for (let i = 0; i < 20; i++) { t.online.value = false; await d.settle(); t.online.value = true; await d.pass(3000); } const n = d.there.asked.length; assert.ok(n >= 3 && n <= 5, `${n} in a minute`);
});
test('one that InFlite is slow with, or broken by, doesn’t hold up the rest', async () => {
  const d = device(), t = d.tab(); d.there.before = [refused('busy')]; await t.saveRide(morning()); await d.settle(); await t.saveRide(morning({ start: START + 9e6, file: bytes('another') })); await d.settle(); assert.deepEqual([d.there.acts.size, t.saving.value.length], [1, 1]); await d.pass(MIN); assert.equal(t.saving.value.length, 0);
  d.there.before = [refused('slow_down', undefined, 600)]; await t.saveRide(morning({ start: START + 1 })); await d.pass(9 * MIN); assert.equal(t.saving.value.length, 1, 'as long as it asked for'); await d.pass(MIN); assert.equal(t.saving.value.length, 0);
});
test('a watch’s copy asks nothing and leaves one activity', async () => { const d = device(), t = d.tab(); d.there.acts.set('itm_watch', { id: 'itm_watch', version: 4 }); d.there.watch = 'itm_watch'; await t.saveRide(morning({ effort: 6 })); await d.settle(); assert.deepEqual([[...d.there.acts.keys()], d.there.acts.get('itm_watch')!.effort, t.saving.value.length], [['itm_watch'], 6, 0]); });
test('how it felt and their notes get there before it’s let go of, and the file isn’t sent again for them', async () => {
  const d = device(), t = d.tab(), id = await rideId('acc_maya', START); d.there.before = [null, lost()]; await t.saveRide(morning({ effort: 7, notes: 'Legs heavy.' })); await d.settle(); assert.deepEqual([d.there.acts.get(id)!.effort, t.saving.value.length, (await d.db.sending('acc_maya'))[0]!.there], [undefined, 1, id]);
  await d.pass(MIN); assert.deepEqual([d.there.acts.get(id)!.effort, d.there.acts.get(id)!.notes, d.there.sent.length, t.saving.value.length], [7, 'Legs heavy.', 1, 0]);
});
test('what’s been said since, somewhere else, isn’t written over, and nothing’s said twice', async () => {
  const d = device(), t = d.tab(), id = await rideId('acc_maya', START); d.there.acts.set(id, { id, version: 3, effort: 4, notes: 'Wind all the way.' }); d.there.as.set(id, id); d.there.after = [null, null, lost()];
  await t.saveRide(morning({ effort: 7, notes: 'Legs heavy.' })); await d.pass(MIN); const { effort, notes } = d.there.acts.get(id)!; assert.deepEqual([effort, notes, t.saving.value.length], [4, 'Legs heavy.\n\nWind all the way.', 0]);
});
test('notes that are nearly as long as they may be there stay whole, and nothing’s cut off them to fit ours in', async () => {
  for (const [theirs, now] of [['w'.repeat(4990), `Legs hea\n\n${'w'.repeat(4990)}`], ['w'.repeat(5000), 'w'.repeat(5000)]] as const) { const d = device(), t = d.tab(), id = await rideId('acc_maya', START); d.there.acts.set(id, { id, version: 3, notes: theirs }); d.there.as.set(id, id); d.there.after = [null, null, lost()]; await t.saveRide(morning({ notes: 'Legs heavy.' })); await d.pass(MIN); assert.deepEqual([d.there.acts.get(id)!.notes, t.saving.value.length], [now, 0]); }
});
test('changed by somebody at the same moment, it looks again', async () => { const d = device(), t = d.tab(), id = await rideId('acc_maya', START); d.there.before = [null, null, refused('changed_elsewhere')]; await t.saveRide(morning({ effort: 7 })); await d.settle(); assert.deepEqual([d.there.acts.get(id)!.effort, t.saving.value.length], [7, 0]); });
test('once it’s there, notes that are refused never say the ride’s only here, and go when they can', async () => { const d = device(), t = d.tab(), id = await rideId('acc_maya', START); d.there.before = [null, null, refused('not_allowed')]; await t.saveRide(morning({ notes: 'Rain.' })); await d.settle(); assert.deepEqual([t.saving.value.map((x) => x.say), t.done], [[null], []]); await d.pass(MIN); assert.deepEqual([d.there.acts.get(id)!.notes, d.there.sent.length, t.saving.value.length], ['Rain.', 1, 0]); });
test('removed there before its notes arrived, it stays removed and isn’t kept for them', async () => { const d = device(), t = d.tab(), id = await rideId('acc_maya', START); d.there.before = [null, lost()]; await t.saveRide(morning({ notes: 'x' })); await d.settle(); d.there.acts.delete(id); await d.pass(MIN); assert.deepEqual([d.there.acts.size, d.there.sent.length, t.saving.value.length], [0, 1, 0]); });

test('what InFlite can’t take is kept, says why in its own words, and can be downloaded, tried again or thrown away', async () => {
  for (const [no, say] of [[refused('too_big'), 'It’s too big: 25 MB is the most InFlite takes.'], [refused('too_big', 'Loop.gpx is too big once it’s unpacked.'), 'Loop.gpx is too big once it’s unpacked.'], [refused('cannot', 'There’s no room left for recordings.'), 'There’s no room left for recordings.']] as const) {
    const d = device(), t = d.tab(); d.there.before = [no]; await t.saveRide(morning()); await d.pass(5 * 60 * MIN); assert.deepEqual([t.saving.value.map((x) => x.say), d.there.sent.length], [[say], 0]); const { id } = t.saving.value[0]!;
    const f = (await t.copyOf(id))!; assert.equal(f.name, 'Morning ride.fit'); assert.equal(await f.text(), 'a ride'); await t.again(id); await d.settle(); assert.deepEqual([t.saving.value.length, d.there.acts.size], [0, 1]);
  }
  const d = device(), t = d.tab(); d.there.wrong = { added: [], already: [], unread: [{ name: 'Morning ride.fit', say: 'That isn’t a recording InFlite can read.' }], kept: null }; await t.saveRide(morning()); await d.settle(); assert.equal(t.saving.value[0]!.say, 'That isn’t a recording InFlite can read.'); await t.letGo(t.saving.value[0]!.id); assert.deepEqual([t.saving.value, await d.db.sending('acc_maya'), await t.copyOf('gone')], [[], [], null]);
});
test('a ride that was refused is tried once more each day it’s opened, since there may be room by now', async () => {
  const d = device(), t = d.tab(); d.there.before = [refused('cannot', 'No room.')]; await t.saveRide(morning()); await d.settle(); t.close(); const same = d.tab(); await d.settle(); assert.deepEqual([same.saving.value[0]!.say, d.there.sent.length], ['No room.', 0]); same.close(); d.clock.now += 25 * 60 * MIN; const next = d.tab(); await d.settle(); assert.deepEqual([next.saving.value.length, d.there.acts.size], [0, 1]);
});
test('a bike or a session that’s gone since doesn’t keep a ride out', async () => { const d = device(), t = d.tab(); d.there.extras = false; await t.saveRide(morning({ gear: 'gea_1', session: 'itm_s' })); await d.settle(); assert.deepEqual([d.there.acts.size, t.saving.value.length, 'gear' in d.there.sent[1]!], [1, 0, false]); });
test('told which of them it can’t take, only that one’s left off; one it can’t take the ride for is said at once', async () => {
  const d = device(), t = d.tab(); d.there.before = [refused('not_found', undefined, undefined, 'gear'), refused('bad_request', undefined, undefined, 'sport')]; await t.saveRide(morning({ by: 'astra', gear: 'gea_1', session: 'itm_s', course: 'coast', ridden: 900 })); await d.settle(); assert.deepEqual([d.there.sent, t.saving.value], [[{ name: 'Morning ride.fit', id: await rideId('acc_maya', START), title: 'Morning ride', indoor: '0', session: 'itm_s', course: 'coast', ridden: 900, by: 'astra' }], []]);
  d.there.asked.length = 0; d.there.before = [refused('bad_request', 'That id is taken.', undefined, 'id')]; await t.saveRide(morning({ start: START + 1, gear: 'gea_1' })); await d.settle(); assert.deepEqual([d.there.asked, t.saving.value.map((x) => x.say)], [['fitness.add'], ['That id is taken.']]);
});
test('busy for a moment, it goes again as soon as InFlite says, and longer each time after that', async () => {
  const d = device(), t = d.tab(), when: number[] = [], from = d.clock.now; d.there.before = Array.from({ length: 11 }, () => refused('busy', undefined, 5)); await t.saveRide(morning()); await d.settle(); let n = 1; for (let i = 0; n < 12; i++) { await d.pass(5000); while (d.there.asked.length > n) { n++; when.push((d.clock.now - from) / 1000); } } assert.deepEqual(when, [5, 15, 35, 75, 155, 315, 635, 1275, 2555, 4355, 6155]); assert.equal(t.saving.value.length, 0);
});
test('their training came just after one was refused for want of it: it goes, and isn’t stopped', async () => { const d = device(), t = d.tab(); d.there.home = 'older'; d.there.comes = true; await t.saveRide(morning()); await d.settle(); assert.deepEqual(t.saving.value.map((s) => s.say), [null]); await d.pass(2000); assert.deepEqual([t.saving.value.length, d.there.acts.size], [0, 1]); });
test('while their training’s in the older InFlite it waits, without sending the file each time, and goes once it’s here', async () => {
  const d = device(), t = d.tab(); d.there.home = 'moving'; await t.saveRide(morning()); await d.pass(5 * 60 * MIN); assert.deepEqual([t.saving.value.map((x) => x.say), d.there.sent.length], [[null], 1]); d.there.home = 'here'; await d.pass(31 * MIN); assert.deepEqual([t.saving.value.length, d.there.acts.size], [0, 1]);
});

test('closed between any two steps, nothing is lost or doubled', async () => {
  // (a page that goes at its n-th write or answer, before it or just after it, for every n there is)
  let ends = 0; for (let n = 1; !ends; n++) for (const after of [false, true]) {
    const d = device(), id = await rideId('acc_maya', START), page: { t?: { close(): void } } = {}; let at = 0; await d.db.write([{ in: 'rides', start: { ...ride(id, 'acc_maya', START), state: 'finished' } }, { in: 'rows', ride: id, n: 0, put: new ArrayBuffer(88) }]);
    const step = async <T>(go: () => Promise<T>): Promise<T> => { const die = ++at === n; if (die && !after) { page.t!.close(); return new Promise<never>(() => {}); } const r = await go(); if (die) { page.t!.close(); return new Promise<never>(() => {}); } return r; }, was = d.there.call as unknown as (n: string, a: unknown) => Promise<unknown>;
    let first = true; Object.assign(d.there, { call: ((x: string, a: unknown) => first ? step(() => was(x, a)) : was(x, a)) as unknown as Call }); const t = d.tab('acc_maya', (db) => ({ ...db, write: (w) => step(() => db.write(w)) })); page.t = t;
    void t.saveRide(morning({ effort: 5, notes: 'Good.' })); for (let was = -1, i = 0; (was !== at || !at) && i < 200; i++) { was = at; await d.settle(); } if (at < n) { ends++; assert.ok(at >= 4, `${at} steps`); } else t.close(); first = false;
    // (whoever recorded it hands over what's still there, as it does when InFlite's opened)
    const next = d.tab(); for (const _ of await d.db.rides('acc_maya')) await next.saveRide(morning({ effort: 5, notes: 'Good.' })); await d.pass(60 * MIN);
    const act = d.there.acts.get(id); assert.deepEqual([d.there.acts.size, act?.effort, act?.notes, (await d.db.sending('acc_maya')).length, (await d.db.rides('acc_maya')).length, (await d.db.rows(id)).length, next.saving.value.length], [1, 5, 'Good.', 0, 0, 0, 0], `step ${n}, ${after ? 'after' : 'before'}`);
  }
});
test('its readings go in the same write that keeps its file, and stay if that fails', async () => {
  const d = device(), id = await rideId('acc_maya', START), full = { on: true }, t = d.tab('acc_maya', (db) => ({ ...db, write: async (w) => { if (full.on) throw new DOMException('full', 'QuotaExceededError'); return db.write(w); } })); await d.db.write([{ in: 'rides', start: ride(id, 'acc_maya', START) }, { in: 'rows', ride: id, n: 0, put: new ArrayBuffer(88) }]);
  await assert.rejects(t.saveRide(morning()), { message: 'There’s no room left on this device.' }); assert.deepEqual([(await d.db.rows(id)).length, t.saving.value.length], [1, 0]); full.on = false; d.there.before = [lost()]; await t.saveRide(morning()); assert.deepEqual([(await d.db.rows(id)).length, (await d.db.rides('acc_maya')).length, (await d.db.sending('acc_maya')).length], [0, 0, 1]);
});
test('handed over twice it’s one, with what was said last; ridden on and saved again, both recordings go', async () => {
  const d = device(), t = d.tab(); d.there.before = [lost()]; await t.saveRide(morning({ effort: 3, notes: 'Rain.' })); await d.settle(); await t.saveRide(morning({ effort: 8 })); assert.equal(t.saving.value.length, 1); await d.pass(MIN); const id = await rideId('acc_maya', START); assert.deepEqual([d.there.acts.size, d.there.acts.get(id)!.effort, d.there.acts.get(id)!.notes], [1, 8, 'Rain.']);
  d.there.before = [lost()]; await t.saveRide(morning({ start: START + 5 })); await d.settle(); const { item } = await t.saveRide(morning({ start: START + 5, file: bytes('a longer ride') })); assert.equal(item, await rideId('acc_maya', START + 5)); assert.ok(t.saving.value.every((x) => x.item === item)); await d.pass(MIN); assert.deepEqual([d.there.acts.size, d.there.files.has(sha(bytes('a longer ride'))), t.saving.value.length], [2, true, 0]);
});
test('said differently while it’s on its way, what was said last still gets there', async () => {
  const d = device(), t = d.tab(); let go = () => {}; d.there.hold = new Promise((ok) => { go = ok; }); await t.saveRide(morning()); await d.settle(); await t.saveRide(morning({ notes: 'Rain.' })); go(); await d.pass(MIN); assert.deepEqual([d.there.acts.get(await rideId('acc_maya', START))!.notes, t.saving.value.length, (await d.db.sending('acc_maya')).length], ['Rain.', 0, 0]);
});
test('said differently again once the first of it is there, the last is what stays, once', async () => {
  const d = device(), t = d.tab(), id = await rideId('acc_maya', START); let go = () => {}; const real = d.there.call as unknown as (n: string, a: unknown) => Promise<unknown>, held = new Promise<void>((ok) => { go = ok; }); let first = true;
  Object.assign(d.there, { call: (async (n: string, a: unknown) => { const r = await real(n, a); if (n === 'fitness.change' && first) { first = false; await held; } return r; }) as unknown as Call }); await t.saveRide(morning({ effort: 3, notes: 'Rain.' })); await d.settle(); await t.saveRide(morning({ effort: 8, notes: 'Rain, then sun.' })); go(); await d.pass(MIN);
  assert.deepEqual([d.there.acts.get(id)!.effort, d.there.acts.get(id)!.notes, d.there.sent.length, t.saving.value.length], [8, 'Rain, then sun.', 1, 0]);
});
test('only how it felt is said differently, and notes changed there meanwhile are left as they are', async () => {
  const d = device(), t = d.tab(), id = await rideId('acc_maya', START), real = d.there.call as unknown as (n: string, a: unknown) => Promise<unknown>; let first = true;
  Object.assign(d.there, { call: (async (n: string, a: unknown) => { const r = await real(n, a); if (n === 'fitness.change' && first) { first = false; const act = d.there.acts.get(id)!; act.notes = 'Wind. Rain. Hail.'; act.version++; await t.saveRide(morning({ effort: 8 })); } return r; }) as unknown as Call }); await t.saveRide(morning({ effort: 3, notes: 'Rain.' })); await d.pass(MIN); const { effort, notes } = d.there.acts.get(id)!; assert.deepEqual([effort, notes, t.saving.value.length], [8, 'Wind. Rain. Hail.', 0]);
});
test('with no room left to write down that it’s there, it’s still let go of once its notes are', async () => {
  const d = device(), t = d.tab('acc_maya', (db) => ({ ...db, write: async (w) => { if (w.some((x) => 'put' in x)) throw new DOMException('full', 'QuotaExceededError'); return db.write(w); } })); await t.saveRide(morning({ effort: 5, notes: 'Good.' })); await d.settle(); assert.deepEqual([d.there.acts.get(await rideId('acc_maya', START))!.notes, d.there.sent.length, (await d.db.sending('acc_maya')).length], ['Good.', 1, 0]);
});

test('nobody else sees it or sends it, and it waits for whose it is', async () => {
  const d = device(), t = d.tab(); d.there.before = [lost()]; await t.saveRide(morning()); await d.settle(); d.there.who = null; t.me.value = null; await d.pass(60 * MIN); assert.deepEqual([t.saving.value, (await d.db.sending('acc_maya')).length], [[], 1], 'signed out by itself, nothing’s deleted');
  d.there.who = 'acc_tom'; t.me.value = { account: 'acc_tom' }; const n = d.there.sent.length; await d.pass(60 * MIN); await t.flush(); assert.deepEqual([t.saving.value, d.there.sent.length, (await d.db.sending('acc_maya')).length], [[], n, 1]); d.there.who = 'acc_maya'; t.me.value = { account: 'acc_maya' }; await d.settle(); assert.deepEqual([d.there.acts.size, (await d.db.sending('acc_maya')).length], [1, 0]);
});
test('a ride that’s finished after the sign-in ran out is kept for whose it was, even with someone else here', async () => {
  const d = device(), t = d.tab(); await d.settle(); t.me.value = null; await t.saveRide(morning()); t.me.value = { account: 'acc_tom' }; await t.saveRide(morning({ start: START + 1, account: 'acc_maya' })); await d.settle(); assert.deepEqual([t.saving.value, (await d.db.sending('acc_maya')).length, (await d.db.sending('acc_tom')).length, d.there.sent.length], [[], 2, 0, 0]);
  await assert.rejects(d.tab(null).saveRide(morning()), { code: 'signed_out' });
});
test('one that’s going when they sign out is stopped, and isn’t put down to the next person', async () => {
  const d = device(), t = d.tab(); let go = () => {}; d.there.hold = new Promise((ok) => { go = ok; }); await t.saveRide(morning()); await d.settle(); t.me.value = { account: 'acc_tom' }; go(); await d.settle(); assert.deepEqual([d.there.acts.size, t.saving.value.length, (await d.db.sending('acc_maya')).length, t.done.length], [0, 0, 1, 0]);
});
test('somebody else has signed in from another tab, and this one hasn’t heard: nothing goes as theirs, and it goes when it’s them again', async () => {
  let whose = 'acc_tom'; const d = device(), t = d.tab('acc_maya', undefined, async () => whose); await t.saveRide(morning()); await t.sendFile({ name: 'loop.gpx', file: bytes('x') }); await d.settle(); assert.deepEqual([d.there.sent.length, (await d.db.sending('acc_maya')).length, t.saving.value.map((x) => x.say)], [0, 2, [null, null]]);
  whose = 'acc_maya'; await d.pass(31 * MIN); assert.deepEqual([d.there.sent.length, t.saving.value.length], [2, 0]);
});
test('refused for its bike just as somebody else signs in, it isn’t sent again as theirs', async () => {
  const d = device(), t = d.tab(), real = d.there.call as unknown as (n: string, a: unknown) => Promise<unknown>; let first = true; Object.assign(d.there, { call: (async (n: string, a: unknown) => { if (n === 'fitness.add' && first) { first = false; t.me.value = { account: 'acc_tom' }; throw refused('not_found', undefined, undefined, 'gear'); } return real(n, a); }) as unknown as Call });
  await t.saveRide(morning({ gear: 'gea_1' })); await d.settle(); assert.deepEqual([d.there.acts.size, (await d.db.sending('acc_maya')).length], [0, 1]);
});
test('forgotten in another tab while it’s going, it isn’t put back', async () => {
  const d = device(), t = d.tab(); let go = () => {}; d.there.hold = new Promise((ok) => { go = ok; }); d.there.wrong = { added: [], already: [], unread: [{ name: 'x', say: 'No.' }], kept: null }; await t.saveRide(morning()); await d.settle(); await d.db.write([{ in: 'sending', drop: await rideId('acc_maya', START) }]); go(); await d.settle(); assert.deepEqual([(await d.db.sending('acc_maya')).length, t.saving.value.length], [0, 0]);
});

test('two tabs show the same, and only one of them sends', async () => {
  const d = device(), a = d.tab(), b = d.tab(); d.there.before = [refused('cannot', 'No room.')]; await a.saveRide(morning()); await d.settle(); assert.deepEqual(b.saving.value, a.saving.value); assert.equal(b.saving.value[0]!.say, 'No room.'); let go = () => {}; d.there.hold = new Promise((ok) => { go = ok; }); void b.again(b.saving.value[0]!.id); await d.settle(); assert.equal(a.saving.value[0]!.say, null); void a.flush(); void b.flush(); await d.settle(); go(); await d.pass(MIN);
  assert.deepEqual([d.there.sent.length, a.saving.value.length, b.saving.value.length], [1, 0, 0]);
});
test('a ride saved in one tab goes beside what another’s sending, and doesn’t wait for it', async () => { const d = device(), a = d.tab(), b = d.tab(); let go = () => {}; d.there.hold = new Promise((ok) => { go = ok; }); await a.sendFile({ name: 'long.fit', file: bytes('long') }); await d.settle(); await b.saveRide(morning()); await d.settle(); assert.equal(d.there.busy, 2); go(); await d.pass(MIN); assert.deepEqual([d.there.sent.length, a.saving.value.length, b.saving.value.length], [2, 0, 0]); });
test('what one tab was sending when it was closed, another goes on with', async () => { const d = device(), a = d.tab(), b = d.tab(); d.there.hold = new Promise(() => {}); await a.saveRide(morning()); await d.settle(); a.close(); d.there.hold = null; await d.pass(31 * MIN); assert.deepEqual([d.there.acts.size, b.saving.value.length], [1, 0]); });

test('chosen files: five at once, and whoever asked hears what became of each', async () => {
  const d = device(), t = d.tab(), heard: [string, Came][] = []; let go = () => {}; d.there.hold = new Promise((ok) => { go = ok; }); for (let i = 0; i < 12; i++) await t.sendFile({ name: `${i}.fit`, file: bytes(`file ${i}`), told: (c) => { heard.push([`${i}.fit`, c]); } }); await t.sendFile({ name: 'again.fit', file: bytes('file 3'), told: (c) => { heard.push(['again.fit', c]); } });
  await d.settle(); assert.equal(d.there.busy, 5); go(); await d.pass(MIN); assert.equal(d.there.most, 5); assert.deepEqual([d.there.acts.size, t.saving.value.length], [12, 0]); assert.equal(heard.filter(([, c]) => c.added.length === 1 && c.say === null).length, 13, 'both who chose the same one'); assert.equal(d.there.sent[0]!.by, 'file'); assert.equal('id' in d.there.sent[0]!, false);
});
test('a file has no ride’s id, is let go of once it’s there or was already, and says why when it’s neither', async () => {
  const d = device(), t = d.tab(), heard: Came[] = [], told = (c: Came) => { heard.push(c); }; d.there.before = [lost()]; await t.sendFile({ name: 'loop.gpx', title: 'Ditchling loop', file: bytes('x'), told }); assert.deepEqual(t.saving.value.map(({ item, name, start, say }) => ({ item, name, start, say })), [{ item: null, name: 'Ditchling loop', start: d.clock.now, say: null }]); await d.pass(MIN); assert.deepEqual([heard, t.saving.value], [[{ added: [d.there.files.get(sha(bytes('x')))], already: [], unread: [], say: null }], []]);
  await t.sendFile({ name: 'loop.gpx', file: bytes('x'), told }); await d.settle(); assert.equal(heard[1]!.already.length, 1);
  d.there.wrong = { added: ['itm_a'], already: [], unread: [{ name: 'b.txt', say: 'Not one InFlite can read.' }], kept: null }; await t.sendFile({ name: 'a.zip', file: bytes('zip'), told }); await d.settle(); assert.deepEqual([heard[2], t.saving.value], [{ added: ['itm_a'], already: [], unread: [{ name: 'b.txt', say: 'Not one InFlite can read.' }], say: null }, []]);
  const no = (n: number) => ({ added: [], already: [], unread: Array.from({ length: n }, () => ({ name: 'x', say: 'Not one InFlite can read.' })), kept: null }); for (const [n, say] of [[1, 'Not one InFlite can read.'], [3, 'None of the 3 files in it could be read.'], [0, 'There’s no training in it.']] as const) { d.there.wrong = no(n); await t.sendFile({ name: `${n}.zip`, file: bytes(`n${n}`), told }); await d.settle(); assert.equal(heard.at(-1)!.say, say); } assert.equal(t.saving.value.length, 3);
  d.there.wrong = undefined; await t.sendFile({ name: '1.zip', file: bytes('n1'), told }); await d.settle(); assert.equal(t.saving.value.length, 2, 'chosen again, it’s tried again');
});
test('large files don’t go up together, and a ride goes before them', async () => {
  const d = device(), t = d.tab(); t.reach.able = false; for (const c of 'abc') await t.sendFile({ name: `${c}.fit`, file: new Uint8Array(20 * 1024 * 1024).fill(c.charCodeAt(0)).buffer }); await t.saveRide(morning()); t.reach.able = true; await t.flush(); assert.deepEqual([d.there.sent[0]!.by, d.there.most, d.there.sent.length], ['recorder', 2, 4]);
});
test('one bigger than InFlite takes isn’t sent to be told so', async () => { const d = device(), t = d.tab(); await t.sendFile({ name: 'a.zip', file: new ArrayBuffer(25 * 1024 * 1024 + 1) }); await d.settle(); assert.deepEqual([d.there.asked, t.saving.value.map((x) => x.say)], [[], ['It’s too big: 25 MB is the most InFlite takes.']]); });
test('with no store here, looking for what’s waiting makes none', async () => { let opened = 0; const none = () => {}, q = rideQueue({ open: async () => { opened++; return memoryRides(); }, any: async () => false, call: inflite().call, me: signal({ account: 'acc_maya' }), online: signal(true), reachable: () => true, lock: (_, go) => go(), tabs: { post: none, hear: none }, now: Date.now, later: () => none }); await q.flush(); assert.equal(opened, 0); });
test('flush settles once each has been tried, however it went, and tries what was put off', async () => { const d = device(), t = d.tab(); await t.flush(); d.there.before = [lost()]; await t.saveRide(morning()); await d.settle(); d.there.before = [refused('busy')]; await t.flush(); assert.equal(t.saving.value.length, 1); await t.flush(); assert.equal(t.saving.value.length, 0); });

test('a zip that nobody was waiting on says what in it couldn’t be read, and leads to the list when there’s more than one', async () => { const d = device(), t = d.tab(); d.there.wrong = { added: ['itm_a', 'itm_b'], already: [], unread: [{ name: 'c.txt', say: 'No.' }], kept: null }; await t.sendFile({ name: 'a.zip', file: bytes('zip') }); await d.settle(); assert.deepEqual(t.done.map(saidAfter), [{ say: '“a.zip” is in Fitness, but 1 file in it couldn’t be read', to: '/fitness/activities', label: 'Look' }]); });
test('one that had stopped is said to be there once it’s tried again', async () => { const d = device(), t = d.tab(); d.there.before = [refused('cannot', 'No room.')]; await t.saveRide(morning()); await d.settle(); t.done.length = 0; await t.again(t.saving.value[0]!.id); assert.equal(saidAfter(t.done[0]!)!.say, '“Morning ride” is in Fitness'); });
test('it’s said when one that had waited gets there or can’t, and not when nobody would wonder', async () => {
  const d = device(), t = d.tab(); await t.saveRide(morning()); await d.settle(); assert.deepEqual(t.done.map(saidAfter), [null]); t.done.length = 0; d.there.before = [lost()]; await t.saveRide(morning({ start: START + 1 })); await d.pass(MIN); const id = await rideId('acc_maya', START + 1); assert.deepEqual(t.done.map(saidAfter).filter(Boolean), [{ say: '“Morning ride” is in Fitness', to: `/fitness/activities/${id}`, label: 'Open it' }]);
  t.done.length = 0; d.there.before = [refused('cannot', 'No room.')]; await t.saveRide(morning({ start: START + 2 })); await d.settle(); assert.deepEqual(t.done.map(saidAfter), [{ say: '“Morning ride” is still only on this device. No room.', to: '/fitness/activities', label: 'Look' }]);
  const file = (name: string, had = 'itm_a') => ({ name, file: true, item: had, waited: false }); assert.equal(saidAfter({ landed: [file('a.fit')], stopped: [] })!.say, '“a.fit” is in Fitness'); assert.deepEqual(saidAfter({ landed: [file('a.fit'), file('b.fit')], stopped: [] }), { say: '2 files are in Fitness', to: '/fitness/activities', label: 'Look' }); assert.deepEqual(saidAfter({ landed: [{ ...file('a.zip'), item: null, unread: 2 }], stopped: [] }), { say: '“a.zip” is in Fitness, but 2 files in it couldn’t be read', to: '/fitness/activities', label: 'Look' });
  assert.equal(saidAfter({ landed: [file('a.fit')], stopped: [{ ...file('b.fit'), why: 'x' }, { ...file('c.fit'), why: 'x' }] })!.say, '2 files are still only on this device.');
});
