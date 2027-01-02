// Which pages the iPhone app's given to open on another time, and when (../src/native/keep.ts), with an app that only writes down what it's told.
import assert from 'node:assert/strict'; import { mock, test } from 'node:test'; import type { Paper } from '../src/native/paper.ts'; import { MOST, isNative } from '../src/native/paper.ts'; import { lost } from '../src/native/page-bits.ts';
const { KEEPS, keeping, sure } = await import('../src/native/keep.ts');

const DAY = Date.parse('2026-12-21T09:00:00.000Z'), TILL = '2026-12-22T00:00:00.000Z', page = (title: string, more: Partial<Paper> = {}): Omit<Paper, 'at'> => ({ title, look: 'plain', parts: [{ id: 'days', k: 'list', rows: [{ id: 'itm_1', title: 'Lunch with Priya' }] }], ...more });
/** `at` a time, with the clock in hand. */
function world(run: (w: { can: boolean; who: string | undefined; till: string; refuse: boolean }, k: ReturnType<typeof keeping>, took: () => string[], on: (ms: number) => void) => void) {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: DAY }); const heard: string[] = [], w = { can: true, who: 'acc_ada' as string | undefined, till: TILL, refuse: false };
  try { run(w, keeping({ can: () => w.can, who: () => w.who, till: () => w.till, keep: async (p, till) => { heard.push(`${p.at} ${p.title} ${till}`); if (w.refuse) throw new Error('wrong'); } }), () => heard.splice(0), (ms) => { mock.timers.tick(ms); }); } finally { mock.timers.reset(); }
}
test('the week, the month, People, Fitness and Library’s front page are kept, and nothing else is', () => world((_, k, took, on) => {
  assert.deepEqual([...KEEPS], ['/week', '/month', '/people', '/fitness', '/library']); assert.ok(KEEPS.every(isNative)); for (const at of ['/', '/week', '/week/2026-12-28', '/month', '/month/2027-01', '/people', '/people/per_1', '/fitness', '/fitness/season', '/fitness/friends', '/money', '/mail', '/people/chat/cht_1', '/ask', '/library', '/library/folder/itm_1', '/note/itm_1', '/settings', '/signin', '/~over']) k.put(at, page(at)); on(3000); assert.deepEqual(took(), KEEPS.map((at) => `${at} ${at} ${TILL}`));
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

/* ---- taken back ---- */
/** The app's own side of it, as ios/Native/Frame/KeptPages.swift has it: one that's over by the time it's got to is turned away, and so isn't written over what's there; and on opening, one that's over is thrown away. `slow`: how long it takes to get to one. */
function phone() {
  const files = new Map<string, { paper: Paper; till: number }>(), it = { slow: 0, asked: 0, open: false, can: true, who: 'acc_ada' as string | undefined };
  const k = keeping({ can: () => it.can, who: () => it.who, till: () => TILL, open: () => it.open, keep: async (paper, till) => { it.asked++; if (it.open) return; if (it.slow) await new Promise((ok) => setTimeout(ok, it.slow)); if (Date.parse(till) > Date.now()) files.set(paper.at, { paper, till: Date.parse(till) }); } });
  return { it, k, /** something's locked for the first time, and is open still: it throws away all it had */ locks: () => { files.clear(); it.open = true; k.forgot(); }, /** what it opens on */ opens: (at: string) => { const x = files.get(at); return x && Date.now() < x.till ? x.paper : undefined; }, /** all that's written on it, good or not */ text: () => JSON.stringify([...files]) };
}
/** Everything that's waiting on nothing but its turn. */
const turns = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const clocked = async (run: () => Promise<void>) => { mock.timers.enable({ apis: ['setTimeout', 'Date'], now: DAY }); try { await run(); } finally { mock.timers.reset(); } };
test('somebody’s taken away: every page that’s kept has nothing on it at once, and is thrown away at the next opening', () => clocked(async () => {
  const { k, opens, text } = phone(); for (const at of KEEPS) k.put(at, page('With Jo Reyes')); mock.timers.tick(3000); await turns(); assert.ok(KEEPS.every((at) => opens(at)?.title === 'With Jo Reyes'));
  k.put('/people', page('Jo Reyes, half drawn')); k.again(); await turns(); assert.doesNotMatch(text(), /Jo Reyes|Priya/, 'it’s written over, not only marked'); for (const at of KEEPS) assert.deepEqual([opens(at)!.parts, opens(at)!.says, opens(at)!.acts], [[], undefined, undefined]);
  mock.timers.tick(2000); assert.ok(KEEPS.every((at) => !opens(at))); mock.timers.tick(9000); await turns(); assert.doesNotMatch(text(), /Jo Reyes/, 'nor does what was waiting to go come after'); k.drop();
}));
test('what each says next is kept without the wait, the same as it was or not, and after that it waits as ever', () => clocked(async () => {
  const { k, opens } = phone(); k.put('/week', page('Your week')); k.put('/people', page('With Jo Reyes')); mock.timers.tick(3000); await turns(); k.again(); await turns(); k.put('/week', page('Your week')); k.put('/people', page('Without')); mock.timers.tick(1); await turns(); assert.deepEqual([opens('/week')?.title, opens('/people')?.title], ['Your week', 'Without']);
  k.put('/people', page('And Ada Lind')); mock.timers.tick(2000); await turns(); assert.equal(opens('/people')?.title, 'Without'); mock.timers.tick(1000); await turns(); assert.equal(opens('/people')?.title, 'And Ada Lind'); mock.timers.tick(60e3); await turns(); assert.equal(opens('/week')?.title, 'Your week', 'the empty one doesn’t come after it'); k.drop();
}));
test('an app that’s too slow to have taken the empty one is told again, and not for ever', () => clocked(async () => {
  const { k, it, opens, text } = phone(); for (const at of KEEPS) k.put(at, page('With Jo Reyes')); mock.timers.tick(3000); await turns(); it.slow = 2500; it.asked = 0; k.again(); await turns(); mock.timers.tick(2500); await turns(); assert.match(text(), /Jo Reyes/); it.slow = 0; mock.timers.tick(2500); await turns(); mock.timers.tick(1); await turns(); assert.doesNotMatch(text(), /Jo Reyes/); mock.timers.tick(2000); assert.equal(opens('/people'), undefined);
  it.slow = 2500; it.asked = 0; k.again(); for (let i = 0; i < 12; i++) { await turns(); mock.timers.tick(2500); } assert.equal(it.asked, KEEPS.length * 3); k.drop();
}));
test('with something that’s locked open the app keeps nothing, and isn’t taken to have; the one from before is still good', () => clocked(async () => {
  const own = new Map<string, string>(); Object.assign(globalThis, { localStorage: { getItem: (n: string) => own.get(n) ?? null, setItem: (n: string, v: string) => { own.set(n, v); } } });
  const { it, k, opens, locks } = phone(), both = (at: string) => [!!opens(at), k.has(at)]; k.put('/week', page('Your week')); mock.timers.tick(3000); await turns(); assert.deepEqual(both('/week'), [true, true]); k.today(true); assert.equal(k.has('/'), true);
  locks(); assert.deepEqual([both('/week'), k.has('/')], [[false, false], false]); k.today(true); k.put('/week', page('Your week')); k.put('/people', page('People')); mock.timers.tick(3000); await turns(); assert.deepEqual([both('/week'), both('/people'), k.has('/')], [[false, false], [false, false], false]);
  // (shut again, each is kept as it's next said, and that stays good while it's open)
  it.open = false; k.anew(); k.today(true); k.put('/week', page('Your week')); mock.timers.tick(3000); await turns(); assert.deepEqual([both('/week'), k.has('/')], [[true, true], true]); it.open = true; k.today(true); k.put('/week', page('Your week, later')); mock.timers.tick(3000); await turns(); assert.deepEqual([both('/week'), opens('/week')!.title, k.has('/')], [[true, true], 'Your week', true]); k.drop(); Reflect.deleteProperty(globalThis, 'localStorage');
}));
test('somebody who’s taken away while something that’s locked is open goes from what’s kept as it’s shut', () => clocked(async () => {
  const { it, k, text } = phone(); k.put('/people', page('With Jo Reyes')); mock.timers.tick(3000); await turns(); it.open = true; k.again(); await turns(); assert.match(text(), /Jo Reyes/, 'it isn’t heard then'); it.open = false; k.anew(); await turns(); assert.doesNotMatch(text(), /Jo Reyes/); assert.equal(k.has('/people'), false); k.drop();
}));
test('until something’s been taken back an old answer may be kept, and after that only one that’s been asked for since', () => clocked(async () => {
  const { k, it } = phone(), old = { stale: true }, now = { stale: false }; k.drop(); assert.ok(sure(old, now)); k.again(); assert.deepEqual([sure(now, now), sure(now, old)], [true, false]); k.drop(); assert.ok(sure(old), 'they’ve signed out, and it went with them');
  it.can = false; it.asked = 0; k.again(); it.can = true; it.who = undefined; k.again(); await turns(); assert.equal(it.asked, 0, 'an app that keeps none, and nobody here'); k.drop();
}));
test('which the app has to show already is known by whose it is and until when, and never in an app that keeps none', () => world((w, k, _took, on) => {
  const held = new Map<string, string>(); Object.assign(globalThis, { localStorage: { getItem: (x: string) => held.get(x) ?? null, setItem: (x: string, y: string) => { held.set(x, y); } } });
  try {
    w.can = false; k.today(true); assert.equal(k.has('/'), false, 'it keeps none'); w.can = true; k.today(true); assert.equal(k.has('/'), true); k.today(false); assert.equal(k.has('/'), false, 'only what stands in for it was given'); k.today(true);
    w.who = 'acc_tom'; assert.equal(k.has('/'), false, 'somebody else’s'); w.who = 'acc_ada'; on(12 * 36e5 + 1000); assert.equal(k.has('/'), false, 'it’s from too long ago'); k.today(true); k.drop(); k.today(true); k.drop(true); assert.equal(k.has('/'), false, 'they’ve signed out'); assert.doesNotMatch([...held.values()].join(''), /title|parts/);
  } finally { Reflect.deleteProperty(globalThis, 'localStorage'); }
}));
