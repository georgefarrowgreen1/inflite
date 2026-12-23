import test, { type TestContext } from 'node:test'; import assert from 'node:assert/strict';
import type { RouteName } from '@inflite/contract'; import { testActor } from '@inflite/server/testing.ts';
import { Search, searching } from '../src/turn.ts'; import { ada, bath, frome, limit, router, tom, wells, type Stand } from './stand.ts';

const clock = (t: TestContext) => t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: Date.now() }), still = async () => { for (let i = 0; i < 25; i++) await new Promise((ok) => setImmediate(ok)); };
const pass = async (t: TestContext, ms: number, step = 100) => { for (let n = 0; n < ms; n += step) { await still(); t.mock.timers.tick(step); } await still(); };
/** A call, and what it came to, for whoever looks: `after` is how long it took. */
const calls = (s: Stand) => { const t = router(s); return { ...t, go(actor: typeof ada, name: 'routes.find' | 'routes.plan', body: unknown) { const out: { said?: string; code?: string; after?: number } = {}, from = Date.now(); void t.call(actor, name as RouteName, { body }).then((r) => { out.said = r.ok ? 'done' : r.error.message; if (!r.ok) out.code = r.error.code; out.after = Date.now() - from; }); return out; } }; };
const way = { points: [bath, frome] }, loop = { points: [bath], loop: 20000 }, TAKEN = 'A newer search has taken over.';
/** Two machines, each with one thing at a time to do, that takes `ms` whoever's still waiting. */
const machines = (ms: number) => { const m = { now: 0, most: 0, turned: 0, asked: 0 }; return { m, answer: async () => { m.asked++; if (m.now >= 2) { m.turned++; return new Response(null, { status: 503 }); } m.most = Math.max(m.most, ++m.now); await new Promise((ok) => setTimeout(ok, ms)); m.now--; return undefined; } }; };

test('a newer search stops the older within a second, by either way in, and the older never says to ask again', async (t) => {
  clock(t); for (const [a, b] of [['routes.find', 'routes.plan'], ['routes.plan', 'routes.find'], ['routes.find', 'routes.find']] as const) {
    const box = machines(5000), s = calls(box), old = s.go(ada, a, way); await pass(t, 1500); const newer = s.go(ada, b, way); await pass(t, 1100); assert.deepEqual([old.said, old.code], [TAKEN, 'cannot']); assert.ok(old.after! <= 2600); assert.equal(newer.said, undefined);
    await pass(t, 9000); assert.equal(newer.said, 'done'); assert.equal(box.m.most, 1, 'and the newer waits for the machine the older had, so it’s one between them'); assert.equal(box.m.turned, 0); assert.equal(searching(), 0);
  }
});
test('the same question twice is the newer one; two people don’t stop each other', async (t) => {
  clock(t); const box = machines(2000), s = calls(box), one = s.go(ada, 'routes.find', way), again = s.go(ada, 'routes.find', way), other = s.go(tom, 'routes.find', { points: [frome, wells] }); await pass(t, 9000); assert.equal(one.said, TAKEN); assert.equal(again.said, 'done'); assert.equal(other.said, 'done'); assert.equal(searching(), 0);
});
test('a loop that’s taken over stops asking, wherever it’s got to', async (t) => {
  clock(t); const box = machines(1500), s = calls({ ...box, wander: 2.4 }), old = s.go(ada, 'routes.find', loop); await pass(t, 4000); const asked = box.m.asked; assert.ok(asked >= 2); const newer = s.go(ada, 'routes.find', way); await pass(t, 6000); assert.equal(old.said, TAKEN); assert.equal(newer.said, 'done'); assert.equal(box.m.asked, asked + 1); assert.equal(box.m.most, 1);
  const busy = calls({ answer: () => new Response(null, { status: 503 }) }), waits = busy.go(ada, 'routes.find', loop); await pass(t, 3000); const after = busy.go(ada, 'routes.find', way); await pass(t, 1100); assert.equal(waits.said, TAKEN, 'while it’s only waiting, too'); await pass(t, 5000); assert.equal(after.code, 'source_down'); assert.equal(searching(), 0);
});
test('a calculation that never says it’s ended is forgotten after half a minute', async (t) => {
  clock(t); let n = 0; const s = calls({ answer: () => ++n === 1 ? new Promise<Response>(() => {}) : undefined }), old = s.go(ada, 'routes.find', way); await pass(t, 500); const newer = s.go(ada, 'routes.find', way); await pass(t, 29000, 500); assert.equal(old.said, TAKEN); assert.equal(newer.said, undefined); await pass(t, 2000, 500); assert.equal(newer.said, 'done'); await pass(t, 60000, 1000); assert.equal(searching(), 0);
});
test('a refusal leaves nothing behind', async () => { const s = calls({ env: { MINE: limit(0) } }), r = await s.call(ada, 'routes.find', { body: way }); assert.ok(!r.ok && r.error.code === 'slow_down' && r.error.retry === 60); assert.equal(s.asked.length, 0); assert.equal(searching(), 0); const one = new Search('acc_x', () => {}); assert.equal(searching(), 1); one.done(); one.done(); assert.equal(searching(), 0); });

test('fair: someone who never stops asking leaves room for everyone else', async (t) => {
  // Two machines, six seconds each time, and limits as they are live. One person asks for loops and ways as fast as they can be asked for, by both ways in.
  clock(t); const box = machines(6000), counts = new Map<string, number[]>(), per = (most: number) => ({ async limit({ key }: { key: string }) { const at = (counts.get(key) ?? []).filter((x) => x > Date.now() - 60e3); counts.set(key, at); if (at.length >= most) return { success: false }; at.push(Date.now()); return { success: true }; } });
  const s = calls({ ...box, env: { MINE: per(30), CALLS: per(60) } }), points = Array.from({ length: 25 }, (_, i) => ({ lat: 51.3 + i * .01, lon: -2.3 - i * .01 })), greedy = testActor({ account: 'acc_test9' }); let on = true, n = 0;
  const many = (async () => { while (on) { s.go(greedy, n++ % 2 ? 'routes.find' : 'routes.plan', n % 3 ? loop : { points }); await new Promise((ok) => setTimeout(ok, 700)); } })(); await pass(t, 5000);
  const someone = s.go(ada, 'routes.find', loop); await pass(t, 45000, 100); const other = s.go(tom, 'routes.find', { points }); await pass(t, 90000, 100); on = false; await pass(t, 1000); await many;
  assert.equal(someone.said, 'done'); assert.ok(someone.after! < 90e3); assert.equal(other.said, 'done'); assert.ok(other.after! < 90e3); assert.ok(n > 150); assert.ok(box.m.most <= 2); await pass(t, 90000, 500); assert.equal(searching(), 0);
});
