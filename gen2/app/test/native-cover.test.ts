// What the app has been handed and when it's told to show the web's page instead (../src/native/cover.ts), with an app that only writes down what it's told.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import type { Paper } from '../src/native/paper.ts'; import { MOST } from '../src/native/paper.ts';
const { coverOf } = await import('../src/native/cover.ts');

const page = (title: string): Omit<Paper, 'at'> => ({ title, look: 'plain', parts: [] });
function world() {
  const w = { here: '/people', heard: [] as string[], toast: '', refuse: false, does: undefined as (() => unknown) | undefined, later: [] as (() => void)[] };
  const c = coverOf({ paper: async (p) => { w.heard.push(`paper ${p.at} ${p.title}`); if (w.refuse) throw new Error('wrong'); }, none: async (p) => { w.heard.push(`none ${p}`); }, said: (t, act) => { w.heard.push(`said ${t}${act ? ` [${act.label}]` : ''}`); w.does = act?.does; } }, () => w.here, (t) => w.toast === t, () => { w.toast = ''; }, (f) => { w.later.push(f); });
  return { w, c, took: () => w.heard.splice(0), wait: () => { for (const f of w.later.splice(0)) f(); } };
}
test('A page is said once, and again only when something on it is different', () => {
  const { c, took } = world(); c.put('/people', page('People')); c.put('/people', page('People')); assert.deepEqual(took(), ['paper /people People']); assert.ok(c.on());
  c.put('/people', page('Two to answer')); c.put('/people', null); c.put('/people', null); assert.deepEqual(took(), ['paper /people Two to answer', 'none /people']); assert.ok(!c.on());
});
test('While something’s open over this page, the app shows it, and its own again as that shuts', async () => {
  const { w, c, took } = world(); c.put('/people', page('People')); c.put('/', page('Today')); took(); await c.open(true); assert.deepEqual(took(), ['none /people']); assert.ok(!c.on());
  // (what changes meanwhile is kept for then, and a page that isn't the one showing is said as ever)
  c.put('/people', page('One to answer')); c.put('/', page('Today, later')); assert.deepEqual(took(), ['paper / Today, later']); await c.open(false); assert.deepEqual(took(), ['paper /people One to answer']); assert.ok(c.on());
  await c.open(true); took(); w.here = '/mail'; c.moved(); c.put('/mail', page('Mail')); assert.deepEqual(took(), ['none /mail']); await c.open(false); assert.deepEqual(took(), ['paper /mail Mail']);
});
test('What the app won’t take, or is too big, is the web’s own page', async () => {
  const { w, c, took } = world(); w.refuse = true; c.put('/people', page('People')); await new Promise((r) => setTimeout(r, 1)); assert.deepEqual(took(), ['paper /people People', 'none /people']); assert.ok(!c.on());
  c.put('/', page('x'.repeat(MOST))); assert.deepEqual(took(), ['none /']);
});
test('What’s said in passing goes over the app’s page with its undo, and is this page’s own while that shows', () => {
  const { w, c, took } = world(); assert.equal(c.say('Archived'), false); c.put('/people', page('People')); took(); let undone = 0; assert.equal(c.say('Archived', () => { undone++; }, 'Put it back'), true); assert.deepEqual(took(), ['said Archived [Put it back]']); w.does!(); assert.equal(undone, 1);
  assert.equal(c.say('Sent'), true); assert.deepEqual(took(), ['said Sent']);
});
test('Said as a sheet shut, it’s said again over the page that comes back, unless it has gone by then', async () => {
  const { w, c, took, wait } = world(); c.put('/people', page('People')); await c.open(true); took(); assert.equal(c.say('Ada’s in your people', () => {}), false); w.toast = 'Ada’s in your people'; await c.open(false); wait(); assert.deepEqual(took(), ['paper /people People', 'said Ada’s in your people [Undo]']); assert.equal(w.toast, '');
  await c.open(true); c.say('Added'); await c.open(false); took(); wait(); assert.deepEqual(took(), [], 'it had been put away'); await c.open(true); await c.open(false); took(); wait(); assert.deepEqual(took(), []);
});
test('half an emoji, where words were cut short, is left out of what the app’s given, and whole ones stay', async () => {
  const given: string[] = [], c = coverOf({ paper: async (p) => { given.push(p.title); }, none: async () => {}, said: () => {} }, () => '/', () => false, () => {});
  c.put('/', { title: 'See you 🚲\ud83d', look: 'plain', parts: [] }); c.put('/', { title: 'Plain \\ud83d', look: 'plain', parts: [] }); await Promise.resolve(); assert.deepEqual(given, ['See you 🚲', 'Plain \\ud83d']);
});
