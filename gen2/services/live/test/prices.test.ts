// Being told of prices, through someone's own object: when it looks, that each is told once and goes the one way every notice goes, and that nobody who hasn't asked costs anything.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { browser, world } from './stand.ts';
const MIN = 60e3, HOUR = 60 * MIN, at = (s: string) => Date.parse(s); type World = Awaited<ReturnType<typeof world>>;
const note = (more = {}) => ({ id: 'price:RR.L:above:9:2026-12-21', title: 'Rolls-Royce is above £9', body: '£9.14 at 09:20, up 1.6% today.', url: '/money/held/itm_1', until: '2026-12-21T22:30:00Z', ...more });
/** Core, saying what's due and when to look again. What it's told of the clock is only when it's asked. */
function due(w: World, say: (now: number) => { notes: object[]; next: number | null }) { w.core['money.watch'] = () => { const { notes, next } = say(w.now()); return { notes, next: next === null ? null : new Date(next).toISOString() }; }; }
const phone = async (w: World, who = w.ada, where?: string) => { const b = await browser(where); w.web.answer = () => new Response('', { status: 201 }); await w.t.ok(who, 'push.on', { body: b.sub }); return b; };
const changed = (w: World, space: string) => w.t.ok({ ...w.ada, via: 'system' as const }, 'live.tell', { body: { touched: [{ space, kind: 'items' }] } });
const looked = (w: World, who = 'acc_ada') => w.asked('money.watch').filter((c) => c.actor!.account === who).length;

test('each is told once a market day, however often it’s looked at and whatever restarts', async () => {
  const w = await world(); due(w, (now) => ({ notes: [note()], next: now + 10 * MIN })); const b = await phone(w); await w.pass(1000); assert.equal(w.out.length, 1); assert.deepEqual(await b.read(w.out[0]!.init.body as Uint8Array<ArrayBuffer>), { title: 'Rolls-Royce is above £9', body: '£9.14 at 09:20, up 1.6% today.', url: '/money/held/itm_1', tag: 'price:RR.L:above:9', k: 'money' });
  await w.pass(HOUR); assert.equal(looked(w), 7, 'every ten minutes'); w.object('acc_ada').wake(); await changed(w, 'acc_ada'); await w.pass(HOUR); assert.equal(w.out.length, 1); assert.ok(w.asked('money.watch').every((c) => c.actor!.via === 'system' && c.actor!.zone === 'Europe/London'), 'as them, in their own time');
  due(w, (now) => ({ notes: [note({ id: 'price:RR.L:above:9:2026-12-22' })], next: now + 6 * HOUR })); await w.pass(24 * HOUR); assert.equal(w.out.length, 2, 'the next day’s is another'); assert.equal((await b.read(w.out[1]!.init.body as Uint8Array<ArrayBuffer>)).tag, 'price:RR.L:above:9', 'and takes its place on the device');
});
test('it goes to the queue as a notice about money, with when it’s too late, and never as urgent', async () => {
  const w = await world(); due(w, () => ({ notes: [note(), note({ id: 'evening:2026-12-21', title: 'Your investments have barely moved today', body: '', url: '/money/held', until: '2026-12-22T00:00:00Z' })], next: null })); await phone(w); await w.object('acc_ada').me.alarm();
  const jobs = w.queue.map((q) => q.job).filter((j) => j.do === 'push'); assert.deepEqual(jobs.map((j) => j.do === 'push' && [j.account, j.note.kind, j.note.until, 'urgent' in j.note, j.note.tag, 'body' in j.note]), [['acc_ada', 'money', '2026-12-21T22:30:00Z', false, 'price:RR.L:above:9', true], ['acc_ada', 'money', '2026-12-22T00:00:00Z', false, 'evening', false]]);
});
test('nobody without a device is looked for, and with nothing to watch there’s no next time until something changes', async () => {
  const w = await world(); let next: number | null = null; due(w, () => ({ notes: [], next })); await w.t.ok({ ...w.ada, via: 'system' }, 'live.sync'); await changed(w, 'acc_ada'); await w.pass(HOUR); assert.equal(looked(w), 0);
  const b = await phone(w); await w.pass(6 * HOUR); assert.equal(looked(w), 1); await changed(w, 'acc_ada'); await w.pass(2000); assert.equal(looked(w), 1); next = at('2026-12-21T20:05:00Z'); await w.pass(2000); assert.equal(looked(w), 2, 'something changed: an alert, perhaps, or the evening’s summary');
  next = null; await w.pass(at('2026-12-21T20:04:00Z') - w.now()); assert.equal(looked(w), 2); await w.pass(2 * MIN); assert.equal(looked(w), 3, 'when it was told to'); next = at('2026-12-22T08:05:00Z'); await changed(w, 'acc_ada'); await w.pass(5000); await w.t.ok(w.ada, 'push.off', { body: { endpoint: b.sub.endpoint } }); const n = looked(w); await w.pass(72 * HOUR); assert.equal(looked(w), n, 'the last device has gone');
});
test('one who’s asked is told, and nobody else who can see the same thing', async () => {
  const w = await world(); w.core['money.watch'] = (c) => ({ notes: c.actor!.account === 'acc_ada' ? [note()] : [], next: null }); const hers = await phone(w), his = await phone(w, w.tom, 'https://web.push.apple.com/tom'); await changed(w, 'spc_home'); await w.pass(10e3); assert.ok(looked(w, 'acc_tom') >= 1); assert.deepEqual(w.out.map((o) => o.url), [hers.sub.endpoint]); assert.ok(his);
});
test('a slow or broken answer is asked for again, and what was told isn’t told twice for it', async () => {
  const w = await world(), old = console.error; let down = true, n = 0; w.core['money.watch'] = () => { n++; if (down) throw new Error('down'); return { notes: [note()], next: null }; }; console.error = () => {}; try { await phone(w); await w.pass(4 * MIN); assert.equal(n, 1); down = false; await w.pass(2 * MIN); assert.equal(w.out.length, 1);
    const real = w.env.JOBS.sendBatch.bind(w.env.JOBS); due(w, (now) => ({ notes: [note({ id: 'price:VOD.L:pct:5:2026-12-21' })], next: now + HOUR })); w.env.JOBS.sendBatch = async () => { throw new Error('no queue'); }; await changed(w, 'acc_ada'); await w.pass(4000).catch(() => {}); w.env.JOBS.sendBatch = real; await w.pass(6 * MIN); assert.equal(w.out.length, 2, 'one the queue didn’t take isn’t marked as told'); } finally { console.error = old; }
});
test('a clock that was lost starts again when they’re next here', async () => {
  const w = await world(); let n = 0; due(w, (now) => { n++; return { notes: [], next: now + 10 * MIN }; }); await phone(w); await w.pass(1000); w.actors.acc_ada = null; await w.pass(HOUR); const had = n; w.actors.acc_ada = w.ada; await w.pass(HOUR); assert.equal(n, had, 'it stopped while there was nobody to ask as'); await w.t.ok({ ...w.ada, via: 'system' }, 'live.sync'); await w.pass(15 * MIN); assert.ok(n > had);
});
test('and it never comes back sooner than a minute, whatever it’s told', async () => { const w = await world(); due(w, (now) => ({ notes: [], next: now - HOUR })); await phone(w); await w.pass(10 * MIN); assert.ok(looked(w) <= 11, String(looked(w))); });
