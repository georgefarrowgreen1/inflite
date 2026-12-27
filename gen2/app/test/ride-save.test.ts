// The recorder, rides.ts and a pretend InFlite together: from the last reading to an activity that InFlite has, and nothing let go of before.
// (rides.test.ts has every way the queue itself can go wrong.)
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto';
import { signal } from '@preact/signals'; import { CallFailed, type Call } from '@inflite/client'; import { activityFromFit, madeUp, plainName } from '@inflite/fit';
import { memoryRides, type RideDb, type RideWrite } from '../src/parts/ride/db.ts'; import { rideQueue } from '../src/parts/rides.ts'; import { START } from './ride-made.ts'; import { device, settle } from './ride-world.ts';

const near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a}, not ${b}`), MIN = 60e3;
interface Act { id: string; version: number; effort?: number; notes?: string; size: number }
/** InFlite: what it has, and how it's behaving. `lost`: how many answers never get back. `wrong`: what it says it has instead. */
function inflite() {
  const w = { acts: new Map<string, Act>(), sent: [] as { q: Record<string, string>; file: ArrayBuffer }[], lost: 0, wrong: null as object | null, down: false, watch: null as string | null, order: [] as string[] };
  const call = async (name: string, a: { query: Record<string, string>; params: { id: string }; body: ArrayBuffer & Partial<Act> }) => {
    if (w.down) throw new CallFailed('offline'); w.order.push(name); if (name === 'fitness.get') return { home: 'here' };
    if (name === 'fitness.add') { const id = w.watch ?? a.query.id!, had = w.acts.get(id); w.sent.push({ q: a.query, file: a.body }); w.acts.set(id, { id, version: 1, ...had, size: Math.max(had?.size ?? 0, a.body.byteLength) }); if (w.lost-- > 0) throw new CallFailed('offline'); return { added: had ? [] : [id], already: had ? [id] : [], unread: [], kept: w.wrong ?? { id: a.query.id, size: a.body.byteLength, sha256: createHash('sha256').update(new Uint8Array(a.body)).digest('hex') } }; }
    const act = w.acts.get(a.params.id) ?? (w.watch ? w.acts.get(w.watch) : undefined); if (!act) throw new CallFailed('not_found'); if (name === 'fitness.activity') return { ...act }; Object.assign(act, JSON.parse(JSON.stringify(a.body)), { version: act.version + 1 }); return { activity: act };
  };
  return Object.assign(w, { call: call as unknown as Call });
}
/** A device whose rides go up as they do in the app. */
function world(db: RideDb = memoryRides()) {
  const there = inflite(), d = device(db), timers = new Set<{ at: number; go(): void }>();
  const page = (account: string | null = 'acc_maya') => {
    const online = signal(true), at = { me: null as unknown as ReturnType<typeof signal<{ account: string } | null>> }, me = signal(account ? { account } : null); at.me = me; let gone = false; const never = new Promise<never>(() => {}), alive = <T>(p: Promise<T>) => p.then((x) => gone ? never : x, (e) => { if (gone) return never; throw e; });
    const q = rideQueue({ open: async () => db, call: ((n: never, a: never) => gone ? never : alive((there.call as (n: never, a: never) => Promise<unknown>)(n, a))) as unknown as Call, me, online, reachable: () => online.peek(), now: () => d.clock.wall, later: (go, ms) => { const t = { at: d.clock.wall + ms, go: () => { if (!gone) go(); } }; timers.add(t); return () => timers.delete(t); }, lock: (_, go) => go(), tabs: { post: () => {}, hear: () => {} } });
    const t = d.tab(account, { save: q.saveRide, call: there.call }); return { ...t, q, online, die() { gone = true; t.die(); } };
  };
  const later = async (ms: number) => { const to = d.clock.wall + ms; for (;;) { await settle(); const next = [...timers].filter((t) => t.at <= to).sort((a, b) => a.at - b.at)[0]; if (!next) break; timers.delete(next); d.clock.wall = Math.max(d.clock.wall, next.at); next.go(); } d.clock.wall = to; await settle(); };
  const left = async () => ({ rides: (await db.rides('acc_maya')).length, sending: (await db.waiting('acc_maya')).length, acts: there.acts.size }); return { d, there, page, later, left, db };
}
type Page = ReturnType<ReturnType<typeof world>['page']>; const rode = async (t: Page, secs = 90, sport: 'ride' | 'run' = 'ride') => { await t.r.start({ sport, session: 'itm_s1', gear: 'gea_1' }); await t.go(secs); await t.r.pause(); await t.r.finish(); return t.r.done.value!; }, NONE = { rides: 0, sending: 0, acts: 1 };

test('saved, it’s an activity in InFlite with the file of just what was ridden, and nothing’s left here', async () => {
  const w = world(), t = w.page(), { ride, of, short } = await rode(t); assert.equal(short, false); assert.equal(await t.r.save({ name: ' Hill road ' }), ride.id); assert.deepEqual([t.r.done.value, t.holding.value, w.d.key.is], [null, null, null]); await settle(); assert.deepEqual(await w.left(), NONE);
  const { q, file } = w.there.sent[0]!; assert.deepEqual([q.id, q.title, q.sport, q.session, q.gear, q.by, q.indoor], [ride.id, 'Hill road', 'ride', 'itm_s1', 'gea_1', 'recorder', '0']); const a = activityFromFit(file, 'x.fit')[0]!; near(a.s.dist!.at(-1)!, of.metres, 1); assert.deepEqual([a.start, a.s.t.at(-1)], [START, 90]);
  // (nobody who's shown it is told when it was, and a name that somebody writes is better than ours)
  assert.deepEqual([plainName(ride.name, 'ride'), madeUp(ride.name), madeUp('Hill road')], ['Ride', true, false]);
});
test('sent five times with every answer lost, it’s one activity', async () => { const w = world(), t = w.page(); w.there.lost = 4; await rode(t); await t.r.save(); await settle(); assert.deepEqual(await w.left(), { rides: 0, sending: 1, acts: 1 }); await w.later(3 * 60 * MIN); assert.equal(w.there.sent.length, 5); assert.deepEqual(await w.left(), NONE); });
test('it’s kept here until size and hash both match, and a wrong one of either keeps it', async () => {
  const w = world(), t = w.page(); await rode(t); w.there.wrong = { size: 1, sha256: 'x' }; await t.r.save(); await settle(); const { file } = (await w.db.sending('acc_maya'))[0]!, sha256 = createHash('sha256').update(new Uint8Array(file)).digest('hex');
  for (const wrong of [{ size: file.byteLength, sha256: 'x' }, { size: file.byteLength - 1, sha256 }, {}]) { w.there.wrong = wrong; await w.later(31 * MIN); assert.equal((await w.left()).sending, 1); } w.there.wrong = null; await w.later(31 * MIN); assert.deepEqual(await w.left(), NONE);
});
test('the readings go only after saveRide has answered', async () => {
  let say: (e?: Error) => void = () => {}; const d = device(), t = d.tab('acc_maya', { save: (x) => new Promise((ok, no) => { d.saved.push(x); say = (e) => e ? no(e) : ok(null); }) }); await t.r.start({ sport: 'ride' }); await t.go(30); await t.r.pause(); await t.r.finish(); const { id } = t.r.done.value!.ride;
  const going = t.r.save(); await settle(); assert.equal((await d.db.rides('acc_maya')).length, 1); say(new CallFailed('cannot', 'There’s no room left on this device.')); await assert.rejects(going, /no room left/); assert.deepEqual([(await d.db.rides('acc_maya')).length, (await d.db.rows(id)).length > 3, t.r.done.value!.ride.id, t.holding.value], [1, true, id, 'Your ride isn’t saved yet.']);
  const again = t.r.save(); await settle(); say(); await again; assert.equal(t.r.done.value?.ride.id ?? id, id);
});
test('no connection keeps it, and one sends it: nothing in recording or saving asked for one', async () => {
  const w = world(), t = w.page(); w.there.down = true; t.online.value = false; await rode(t); await t.r.save({ notes: 'Windy.' }); await w.later(5 * 60 * MIN); assert.deepEqual([await w.left(), w.there.order], [{ rides: 0, sending: 1, acts: 0 }, []]); w.there.down = false; t.online.value = true; await settle(); assert.deepEqual(await w.left(), NONE);
});
test('a watch’s copy asks nothing and leaves one activity', async () => { const w = world(), t = w.page(); w.there.watch = 'itm_watch'; w.there.acts.set('itm_watch', { id: 'itm_watch', version: 1, size: 9 }); await rode(t); await t.r.save({ effort: 7 }); await settle(); assert.deepEqual([await w.left(), w.there.acts.get('itm_watch')!.effort], [NONE, 7]); });
test('how it felt and their notes arrive before it’s let go of', async () => {
  const w = world(), t = w.page(), { ride } = await rode(t); await t.r.keep({ effort: 8, note: 'Legs heavy.', gear: 'gea_2', session: null }); t.die(); const b = w.page(); await settle(); assert.deepEqual([b.r.done.value!.ride.effort, b.r.done.value!.ride.note], [8, 'Legs heavy.'], 'said before a reload, it’s still said'); await b.r.save(); await settle();
  assert.deepEqual([w.there.order, w.there.acts.get(ride.id)!.effort, w.there.acts.get(ride.id)!.notes, w.there.sent[0]!.q.gear, w.there.sent[0]!.q.session, await w.left()], [['fitness.add', 'fitness.activity', 'fitness.change'], 8, 'Legs heavy.', 'gea_2', undefined, NONE]);
});
test('closed between any two steps, nothing is lost or doubled', async () => {
  for (let n = 1; n < 40; n++) {
    const had = memoryRides(); let i = 0, page: Page | null = null, died = false, at = 12; const step = () => { if (++i === n && page) { died = true; at = Math.min(12, (w.d.clock.wall - START) / 1000); page.die(); } }, db: RideDb = { ...had, rows: async (...a) => { step(); return had.rows(...a); }, write: async (all: RideWrite[]) => { step(); if (died && page) return new Promise(() => {}); await had.write(all); step(); } };
    // (from before it begins to after it's saved, a page that goes at the nth thing it does with the disk)
    const w = world(db), t = page = w.page(); await settle(); void t.r.start({ sport: 'ride' }); await settle(); if (!died) await t.go(12); void t.r.pause(); void t.r.finish(); void t.r.save({ effort: 5 }); await settle();
    page = null; const all = died; died = false; await w.d.pass(2 * MIN); const b = w.page(); await settle(); if (b.r.now.value) await b.r.finish(); if (b.r.done.value && !b.r.done.value.of.now().ms) await b.r.throwAway(); if (b.r.done.value) await b.r.save({ effort: 5 }); await w.later(31 * MIN); /* (it went before there was anything on the disk) */ if (!w.there.acts.size && n < 5) { assert.deepEqual(await w.left(), { rides: 0, sending: 0, acts: 0 }); continue; } assert.deepEqual(await w.left(), NONE, `step ${n}`); const [act] = w.there.acts.values(); assert.equal(act!.effort, 5, `step ${n}`); const it = activityFromFit(w.there.sent.at(-1)!.file, 'x.fit')[0]!; assert.ok(it.s.t.at(-1)! >= at - 5, `step ${n}: ${it.s.t.at(-1)} s of ${at}`); if (!all) return;
  }
  assert.fail('it never got to the end');
});
test('what was lost can be left out or joined with straight lines, and then it says it’s partly a guess', async () => {
  const w = world(), t = w.page(); await t.r.start({ sport: 'ride' }); await t.go(60); await w.d.pass(5 * MIN); t.at(7, { to: 60 * 7 + 2100 }); await t.go(60); await t.r.pause(); await t.r.finish(); const { lost, of } = t.r.done.value!; assert.equal(lost.times, 1); near(lost.metres, 2100, 10); const joined = await t.r.result(true); near(joined.metres, of.metres + lost.metres, .01); assert.equal(await t.r.result(false), of);
  await t.r.save({ notes: 'Tunnel.', join: true }); await settle(); const [act] = w.there.acts.values(); assert.equal(act!.notes, 'Tunnel.\n\nAbout 2.1 km of the distance is a straight line, where there was no signal.'); near(activityFromFit(w.there.sent[0]!.file, 'x.fit')[0]!.s.dist!.at(-1)!, joined.metres, 1);
});
test('one that’s hardly anything says so, one that’s nothing can’t be saved, and throwing it away leaves nothing', async () => {
  const w = world(), t = w.page(), { short } = await rode(t, 20); assert.equal(short, true); await t.r.throwAway(); assert.deepEqual([await w.left(), t.r.done.value, w.d.key.is, t.holding.value], [{ rides: 0, sending: 0, acts: 0 }, null, null, null]);
  await t.r.start({ sport: 'ride' }); await t.r.pause(); await t.r.finish(); await assert.rejects(t.r.save(), /nothing to save/); await t.r.throwAway(); await t.r.start({ sport: 'ride', indoor: true }); await w.d.pass(3 * MIN); await t.r.pause(); await t.r.finish(); assert.equal(t.r.done.value!.short, true, 'three minutes of nothing but time'); await t.r.throwAway(); assert.equal(w.there.sent.length, 0);
});
test('two finished rides are saved one after the other, and a new one can be begun before either', async () => {
  const w = world(), t = w.page(); const a = (await rode(t)).ride.id; await w.d.pass(5000); const b = (await rode(t)).ride.id; assert.notEqual(a, b); assert.equal((await w.left()).rides, 2); await t.r.save(); await settle(); assert.equal(t.r.done.value!.ride.id, a, 'the one that was waiting is found again'); await t.r.save(); await settle(); assert.deepEqual([(await w.left()).acts, (await w.left()).rides, t.r.done.value], [2, 0, null]);
});
test('with no room on the device it goes straight to InFlite, while it’s on and once it’s over, and is one', async () => {
  const had = memoryRides(); let full = false; const w = world({ ...had, write: async (all) => { if (full && !all.every((x) => 'drop' in x)) throw new DOMException('no', 'QuotaExceededError'); return had.write(all); } }), t = w.page(); await t.r.start({ sport: 'ride' }); await t.go(30); full = true; await t.go(60); assert.ok(t.r.held.value > 50); assert.equal(await t.r.send(), true); assert.equal(t.r.now.value!.state, 'on', 'and the ride goes on'); const first = activityFromFit(w.there.sent[0]!.file, 'x.fit')[0]!; assert.equal(first.s.t.at(-1), 90);
  await t.go(30); await t.r.pause(); await t.r.finish(); await assert.rejects(t.r.save(), /no room left/); await assert.rejects(t.r.start({ sport: 'ride' }), /no room/); w.there.wrong = { size: 1, sha256: 'x' }; await assert.rejects(t.r.send(), /didn’t get all/); assert.ok(t.r.done.value); w.there.wrong = null; assert.equal(await t.r.send({ effort: 4, notes: 'Long.' }), true); const [act] = w.there.acts.values();
  assert.deepEqual([await w.left(), t.r.done.value, act!.effort, act!.notes], [NONE, null, 4, 'Long.']); near(activityFromFit(w.there.sent.at(-1)!.file, 'x.fit')[0]!.s.dist!.at(-1)!, 119 * 7, 1);
});
test('while it’s going to InFlite, which may take minutes, they can still pause, lap and finish', async () => {
  const w = world(); let answer: () => void = () => {}; const slow = new Promise<void>((ok) => { answer = ok; }), t = w.d.tab('acc_maya', { call: (async (n: never, a: never) => { await slow; return (w.there.call as (n: never, a: never) => Promise<unknown>)(n, a); }) as unknown as Call }); await t.r.start({ sport: 'ride' }); await t.go(30);
  const first = t.r.send(); await settle(); void t.r.lap(); void t.r.pause(); await settle(); assert.deepEqual([t.r.now.value!.state, t.r.now.value!.laps.length], ['paused', 1]); await t.r.finish(); const again = t.r.send(); await settle(); assert.ok(t.r.done.value); answer(); assert.deepEqual([await first, await again], [true, true]); assert.deepEqual([t.r.done.value, await w.left()], [null, NONE]);
});
test('sent straight there, a bike that’s gone since doesn’t keep it out', async () => {
  const w = world(), t = w.page(), call = w.there.call as unknown as (n: string, a: { query: Record<string, string> }) => Promise<unknown>, asked: (string | undefined)[] = []; const u = w.d.tab('acc_maya', { call: (async (n: string, a: { query: Record<string, string> }) => { if (n === 'fitness.add') { asked.push(a.query.gear); if (a.query.gear) throw new CallFailed('not_found', 'That’s gone.', { field: 'gear' }); } return call(n, a); }) as unknown as Call }); t.die(); await u.r.start({ sport: 'ride', gear: 'gea_1', session: 'itm_s1' }); await u.go(70); await u.r.finish(); assert.equal(await u.r.send(), true); assert.deepEqual([asked, w.there.sent[0]!.q.session, await w.left()], [['gea_1', undefined], 'itm_s1', NONE]);
});
