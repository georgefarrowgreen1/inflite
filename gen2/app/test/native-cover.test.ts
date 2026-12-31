// What the app has been handed and when it's told to show the web's page instead (../src/native/cover.ts), with an app that only writes down what it's told.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { globSync, readFileSync } from 'node:fs'; import { join } from 'node:path';
import type { Paper } from '../src/native/paper.ts'; import { MOST } from '../src/native/paper.ts';
const { coverOf, sheetOf } = await import('../src/native/cover.ts');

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
test('it’s told each time the app’s page may have come over this one, or gone from over it, so that what’s under rests only while it’s covered', async () => {
  let here = '/money', refuse = false; const heard: boolean[] = [], c = coverOf({ paper: async () => { if (refuse) throw new Error('wrong'); }, none: async () => {}, said: () => {}, changed: () => { heard.push(c.on()); } }, () => here, () => false, () => {}), took = () => heard.splice(0).at(-1);
  c.put('/money', page('Money')); assert.equal(took(), true); await c.open(true); assert.equal(took(), false, 'a sheet of this page’s shows'); await c.open(false); assert.equal(took(), true); c.put('/money', null); assert.equal(took(), false); c.put('/money', page('Money')); took();
  here = '/mail'; c.moved(); assert.equal(took(), false); here = '/money'; c.moved(); assert.equal(took(), true); refuse = true; c.put('/money', page('Money, later')); assert.equal(took(), true); await new Promise((r) => setTimeout(r, 1)); assert.equal(took(), false, 'the app wouldn’t have it'); refuse = false; c.put('/money', page('Money')); took();
  c.clear(); assert.equal(took(), false, 'signed out');
});
test('what it was given is taken back page by page, whatever its address, when nothing that’s kept is to be shown; signed out, the app empties itself', () => {
  const { c, took } = world(); for (const at of ['/people', '/item/itm_a', '/settings/you']) c.put(at, page(at)); c.put('/mail', null); took(); c.clear(true); assert.deepEqual(took(), ['none /people', 'none /item/itm_a', 'none /settings/you']); assert.ok(!c.on()); c.clear(true); assert.deepEqual(took(), []);
  c.put('/people', page('People')); assert.deepEqual(took(), ['paper /people People'], 'it’s given again'); c.clear(); assert.deepEqual(took(), []);
});
/** What's open over the page, with an app that won't take one that says "new" on it. */
function sheets() {
  const heard: string[] = [], changed: boolean[] = [], none = async (at: string) => { heard.push(`none ${at}`); }, x = sheetOf({ paper: async (p) => { heard.push(`paper ${p.at} ${p.title}`); if (/new/.test(p.title)) throw new Error('wrong'); }, none }, '/~over', () => { changed.push(x.refused()); });
  return { x, changed: () => changed.splice(0), took: () => heard.splice(0), soon: () => new Promise((r) => setTimeout(r, 1)) };
}
test('a sheet the app won’t take isn’t left open where nobody can see it: the app has none, and this page shows till it’s shut', async () => {
  const { x, changed, took, soon } = sheets(); x.put(page('Add a plan')); x.put(page('Add a plan')); await soon(); assert.deepEqual(took(), ['paper /~over Add a plan']); assert.ok(!x.refused()); assert.deepEqual(changed(), [], 'one it takes changes nothing');
  x.put(page('Something new')); await soon(); assert.deepEqual(took(), ['paper /~over Something new', 'none /~over'], 'nor is the one before it left there'); assert.ok(x.refused()); assert.deepEqual(changed(), [true]);
  // (typed in: it doesn't come and go with every letter)
  x.put(page('Something new, a')); assert.ok(x.refused()); await soon(); assert.ok(x.refused()); assert.deepEqual(changed(), []); took(); x.put(null); assert.ok(!x.refused()); assert.deepEqual([took(), changed()], [['none /~over'], [false]]);
});
test('another sheet in its place that the app can take is the app’s, and only the last one said counts', async () => {
  const { x, changed, took, soon } = sheets(); x.put(page('Something new')); await soon(); changed(); took(); x.put(page('Rename it')); await soon(); assert.ok(!x.refused()); assert.deepEqual([took(), changed()], [['paper /~over Rename it'], [false]]);
  x.put(page('Something new')); x.put(page('Rename it')); await soon(); assert.ok(!x.refused()); assert.deepEqual(changed(), []); x.put(page('Something new')); x.put(null); await soon(); assert.ok(!x.refused(), 'shut by then'); assert.deepEqual(changed(), []);
  // (the app has put it away itself: said again if it's still open, and that there's none if it isn't)
  took(); x.put(page('Rename it')); await soon(); x.again(); x.put(page('Rename it')); await soon(); assert.deepEqual(took(), ['paper /~over Rename it', 'paper /~over Rename it']); x.again(); x.put(null); assert.deepEqual(took(), ['none /~over']);
});
test('a sheet that’s too big is this page’s own, and half an emoji on one doesn’t lose it', async () => {
  const given: string[] = [], x = sheetOf({ paper: async (p) => { given.push(p.title); }, none: async () => {} }, '/~over', () => {}); x.put(page('x'.repeat(MOST))); await new Promise((r) => setTimeout(r, 1)); assert.ok(x.refused()); assert.deepEqual(given, []);
  x.put(page('See you 🚲\ud83d')); await new Promise((r) => setTimeout(r, 1)); assert.deepEqual(given, ['See you 🚲']); assert.ok(!x.refused());
});
test('whatever would move for ever rests under the app’s page, and nothing that comes to an end is stopped', () => {
  const at = join(import.meta.dirname, '../../packages/ui/src'), bare = (f: string) => readFileSync(join(at, f), 'utf8').replace(/\/\*[^]*?\*\//g, ''), rests = /([^{}]*)\{ animation-play-state: paused; \}/.exec(bare('glass.css'))![1]!;
  const endless = globSync('**/*.css', { cwd: at }).flatMap((f) => [...bare(f).matchAll(/([^{}]*)\{[^{}]*animation:[^;}]*\binfinite\b[^{}]*\}/g)].flatMap((m) => m[1]!.split(',').map((s) => s.trim().replace(/\[[^\]]*\]/g, '')))); assert.ok(endless.length > 8);
  for (const s of endless) assert.ok(rests.includes(s), `${s} goes on moving where nobody can see it`);
  assert.match(rests, /^\s*:root\[data-in="glass"\]\[data-under\] :is/); assert.equal(rests.split(':root').length, rests.split('[data-under]').length);
});
