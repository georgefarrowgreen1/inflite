// Astra on this device as its pages see it, with InFlite pretended: whoever goes for good, and comes back; what's asked for while it's being done; and what there is to lose.
import test from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module'; import { signal } from '@preact/signals'; import { CallFailed, failed } from '@inflite/client';
import { WORLD, paused } from './fit-older.ts'; import { NOW, there } from './astra-there.ts'; import { forgetMine, openAstraDb } from '../src/screens/astra/db.ts';

const me = signal<{ account: string } | null>({ account: 'acc_maya' }), online = signal(true), saved: { start: number; course?: string; account?: string }[] = []; let t = there(), slow: () => Promise<void> = async () => {};
const part = { browserStore: async () => null, pausedRide: async () => 'none', rideOf: async (p: { ride: { start: number } }) => ({ start: p.ride.start }), saveRide: async (r: (typeof saved)[number]) => { saved.push(r); return { item: 'itm_ride-1' }; } };
let open = false; Object.defineProperty(navigator, 'locks', { value: { query: async () => ({ held: open ? [{ name: 'fitness:ride:acc_maya' }] : [] }), request: async (_: string, __: object, go: (l: object | null) => unknown) => go(open ? null : {}) }, configurable: true });
Object.assign(globalThis, { pretend: { CallFailed, failed, me, online, answer: null, kept: { get: async () => ({ id: 'u_1' }) }, onLive: () => () => {}, lock: (_: string, go: () => Promise<unknown>) => go(), load: { quietly: async () => part }, call: async (...a: Parameters<typeof t.call>) => { const r = await t.call(...a); await slow(); return r; } } });
registerHooks({ resolve: (s, c, next) => /\/astra\/here\.ts/.test(c.parentURL ?? '') && s === '../../data.ts' ? { url: 'pretend:data', shortCircuit: true } : next(s, c), load: (u, c, next) => u === 'pretend:data' ? { format: 'module', shortCircuit: true, source: 'export const { CallFailed, answer, call, failed, kept, load, lock, me, online, onLive } = globalThis.pretend;' } : next(u, c) });
const tab = (n: number) => import(`../src/screens/astra/here.ts?${n}`) as Promise<typeof import('../src/screens/astra/here.ts')>;
const RIDE = ['ride-in-progress'], K = (what: string) => [what, 'acc_maya'] as const, anew = async () => { t = there(); saved.length = 0; me.value = null; await forgetMine(await openAstraDb(), 'acc_maya'); me.value = { account: 'acc_maya' }; };

test('gone for good, in this tab or another: what’s open is closed and stays closed once they’re signed out, and they can come back', async () => {
  for (const [i, order] of [['taken', 'out'], ['out', 'taken']].entries()) {
    await anew(); const a = await tab(10 + i), b = await tab(20 + i), { mine } = await a.own('acc_maya'); assert.equal(a.theirs('acc_maya'), true); await b.own('acc_maya');
    // (the other tab takes it away, and this one hears of that and of being signed out in either order)
    for (const what of order) if (what === 'out') me.value = null; else { await forgetMine(await openAstraDb(), 'acc_maya'); b.lost('acc_maya'); await a.own('acc_maya').catch(() => {}); }
    assert.equal(a.theirs('acc_maya'), false); assert.equal(b.theirs('acc_maya'), false); await assert.rejects(a.own('acc_maya')); assert.deepEqual(await (await openAstraDb()).keys(), []);
    me.value = { account: 'acc_maya' }; assert.equal(a.theirs('acc_maya'), true); const now = await a.own('acc_maya'); assert.notEqual(now.mine.device, mine.device); assert.equal((await b.own('acc_maya')).mine.device, now.mine.device);
  }
});
test('back again, a tab that never heard they’d gone begins afresh', async () => { await anew(); const a = await tab(30), was = (await a.own('acc_maya')).mine.device; me.value = null; await forgetMine(await openAstraDb(), 'acc_maya'); me.value = { account: 'acc_maya' }; assert.notEqual((await a.own('acc_maya')).mine.device, was); });
test('a sign-in that only ran out leaves the ride theirs, but not for whoever’s next', async () => { await anew(); const a = await tab(40); await a.own('acc_maya'); me.value = null; assert.equal(a.theirs('acc_maya'), true); await a.own('acc_maya'); me.value = { account: 'acc_tom' }; assert.equal(a.theirs('acc_maya'), false); });
test('a ride that’s saved while it’s being put in step goes too', async () => {
  await anew(); const a = await tab(50), { kept, mine } = await a.own('acc_maya'), s = kept.store(), book = await s.get(K('astra')), homes = () => t.asked.filter((x) => x === 'astra.home').length; let on = () => {};
  // (held up once it's been all through what there is to send)
  slow = () => homes() === 2 ? new Promise<void>((ok) => { on = ok; }) : Promise.resolve(); const first = a.freshen('acc_maya'); while (homes() < 2) await new Promise((r) => setTimeout(r, 1)); s.counts(1); await s.put(K('astra'), { ...book, distance: 900, rides: 1 });
  slow = async () => {}; assert.equal(a.freshen('acc_maya'), first); on(); await first; assert.equal(t.body('career')?.by[mine.device]?.metres, 900);
});
test('a paused ride’s something to lose, but not one with nothing in it; and kept as it is, it’s counted once and gone from here', async () => {
  await anew(); const a = await tab(60), { mine, kept } = await a.own('acc_maya'), put = (n: number) => mine.change([], () => [[RIDE, paused(n, { world: { ...WORLD, name: 'lake', metres: 5000, ascent: 9, seconds: 600 }, start: NOW })]]); for (const [n, on, is] of [[1, false, 0], [1, true, 1], [600, false, 1]] as const) { await put(n); open = on; assert.equal(await a.onlyHere('acc_maya'), is); }
  open = true; await assert.rejects(a.saveAsItIs(), /open in another tab/); await assert.rejects(a.throwAway(), /open in another tab/); open = false; await a.saveAsItIs(); await put(600); await a.saveAsItIs(); assert.deepEqual([saved.map((r) => [r.start, r.course, r.account]), (await kept.flat()).rides, await mine.get(RIDE)], [[[NOW, 'lake', 'acc_maya'], [NOW, 'lake', 'acc_maya']], 1, undefined]); assert.equal(await a.onlyHere('acc_maya'), 0);
  await put(600); await a.throwAway(); assert.deepEqual([await mine.get(RIDE), saved.length], [undefined, 2]); me.value = { account: 'acc_tom' }; await assert.rejects(a.freshen('acc_maya')); assert.deepEqual((await (await openAstraDb()).keys()).filter((k) => k.at(-1) === 'acc_tom'), []);
});
