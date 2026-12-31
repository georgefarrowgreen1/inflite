// Which pages the iPhone app's given to open on another time, and when (../src/native/keep.ts), with an app that only writes down what it's told.
import assert from 'node:assert/strict'; import { mock, test } from 'node:test'; import type { Paper } from '../src/native/paper.ts'; import { MOST, isNative } from '../src/native/paper.ts'; import { lost } from '../src/native/page-bits.ts';
const { KEEPS, keeping } = await import('../src/native/keep.ts');

const DAY = Date.parse('2026-12-21T09:00:00.000Z'), TILL = '2026-12-22T00:00:00.000Z', page = (title: string, more: Partial<Paper> = {}): Omit<Paper, 'at'> => ({ title, look: 'plain', parts: [{ id: 'days', k: 'list', rows: [{ id: 'itm_1', title: 'Lunch with Priya' }] }], ...more });
/** `at` a time, with the clock in hand. */
function world(run: (w: { can: boolean; who: string | undefined; till: string; refuse: boolean }, k: ReturnType<typeof keeping>, took: () => string[], on: (ms: number) => void) => void) {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: DAY }); const heard: string[] = [], w = { can: true, who: 'acc_ada' as string | undefined, till: TILL, refuse: false };
  try { run(w, keeping({ can: () => w.can, who: () => w.who, till: () => w.till, keep: async (p, till) => { heard.push(`${p.at} ${p.title} ${till}`); if (w.refuse) throw new Error('wrong'); } }), () => heard.splice(0), (ms) => { mock.timers.tick(ms); }); } finally { mock.timers.reset(); }
}
test('the week and the month are kept, and nothing else is', () => world((_, k, took, on) => {
  assert.deepEqual([...KEEPS], ['/week', '/month']); assert.ok(KEEPS.every(isNative)); for (const at of ['/', '/week', '/week/2026-12-28', '/month', '/month/2027-01', '/people', '/fitness', '/money', '/mail', '/people/chat/cht_1', '/ask', '/library', '/settings', '/signin', '/~over']) k.put(at, page(at)); on(3000); assert.deepEqual(took(), [`/week /week ${TILL}`, `/month /month ${TILL}`]);
}));
test('once it’s been still for three seconds, and the same again isn’t sent again', () => world((_, k, took, on) => {
  k.put('/week', page('One')); on(2000); k.put('/week', page('Two')); on(2900); assert.deepEqual(took(), []); k.put('/week', page('Two')); on(100); assert.deepEqual(took(), [`/week Two ${TILL}`], 'drawn again as it was isn’t a change');
  k.put('/week', page('Two')); on(9000); assert.deepEqual(took(), []); k.put('/week', page('Three')); k.put('/week', page('Two')); on(9000); assert.deepEqual(took(), [], 'it went back to what the app has'); k.put('/week', page('Three')); on(3000); assert.deepEqual(took(), [`/week Three ${TILL}`]);
}));
test('it’s good for the day it was made on: made again the next, it’s sent again, and one that’s over by then isn’t sent', () => world((w, k, took, on) => {
  k.put('/month', page('December')); on(3000); took(); w.till = '2026-12-23T00:00:00.000Z'; k.put('/month', page('December')); on(3000); assert.deepEqual(took(), ['/month December 2026-12-23T00:00:00.000Z']); w.till = '2026-12-21T09:00:08.000Z'; k.put('/week', page('Late')); on(3000); assert.deepEqual(took(), []);
}));
test('one that’s on its way, couldn’t be opened or is too big isn’t kept in place of a good one', () => world((_, k, took, on) => {
  for (const x of [page('Opening', { waiting: true }), lost('This week', { code: 'offline', message: '' }, false), lost('This week', { code: 'not_found', message: '' }, true), page('x'.repeat(MOST)), null]) { k.put('/week', page('Good')); k.put('/week', x); on(9000); assert.deepEqual(took(), []); }
}));
test('an app that keeps none is sent none, and nobody’s is kept for somebody else', () => world((w, k, took, on) => {
  w.can = false; k.put('/week', page('Ada’s')); on(3000); assert.deepEqual(took(), []); w.can = true; k.put('/week', page('Ada’s')); w.who = 'acc_tom'; on(3000); assert.deepEqual(took(), []); w.who = undefined; k.put('/week', page('Whose?')); on(3000); assert.deepEqual(took(), []);
  w.who = 'acc_ada'; k.put('/week', page('Ada’s')); k.drop(); on(9000); assert.deepEqual(took(), [], 'signed out'); k.put('/week', page('Ada’s')); on(3000); assert.equal(took().length, 1); k.drop(); k.put('/week', page('Ada’s')); on(3000); assert.equal(took().length, 1, 'the app let go of it as they signed out');
}));
test('one the app won’t take isn’t sent over and over', () => world((w, k, took, on) => { w.refuse = true; for (let i = 0; i < 3; i++) { k.put('/week', page('New')); on(3000); } assert.equal(took().length, 1); }));
