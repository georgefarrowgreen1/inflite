// Signing in, and the pages that are open to anybody, as the app's own pages (../src/native/way-sums.ts, parts-wayin.ts): what's read, what's never said, and the made-up ones the app's own tests draw.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';
import { KINDS, isPaper } from './native-good.ts'; import { WAY_KINDS, WAY_ONLY } from '../src/native/parts-wayin.ts'; import { ASKED, OPENLY, inputOf, rowsOf, stepAt, type Typing } from '../src/native/way-sums.ts'; import { ways } from '../src/router.ts'; import { isNative } from '../src/native/paper.ts'; import { WAYS } from './native-wayin-made.ts';
const field = (x: Partial<Typing>): Typing => ({ label: 'Your email address', type: 'email', value: '', before: '', keys: '', fill: '', capitals: '', rows: 0, most: -1, off: false, holds: '', hint: '', error: '', ...x });

test('what’s typed is never said back, only that something is', () => {
  const typed = inputOf(field({ value: 'ada@example.com' })); assert.deepEqual([typed.value, typed.typed], ['', true]); assert.ok(!JSON.stringify(typed).includes('ada'));
  assert.deepEqual([inputOf(field({ value: 'ada@example.com', before: 'ada@example.com' })).value, inputOf(field({})).typed], ['ada@example.com', undefined], 'what it came with is its own, and one that’s been cleared has nothing in it'); assert.equal(inputOf(field({ value: 'Ines B', before: 'Ines' }), true).value, 'Ines B', 'on a page of their own it’s as it is on any other');
});
test('what opens an account isn’t said even where it was there before', () => {
  for (const x of [{ capitals: 'characters', type: 'long' }, { type: 'password' }, { fill: 'one-time-code' }, { keys: 'numeric', type: 'text' }]) { const its = inputOf(field({ ...x, value: 'K7QP4M2X', before: 'K7QP4M2X' })); assert.deepEqual([its.value, its.typed], ['', true]); assert.ok(!JSON.stringify(its).includes('K7QP')); }
  assert.equal(inputOf(field({ capitals: 'characters', type: 'long' })).plain, true);
});
test('a code’s lines are read out of how it’s drawn, and nothing else is taken for one', () => {
  const n = 21, on = (x: number, y: number) => (x * 3 + y * 5) % 7 < 3, d = Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => on(x, y) ? `M${x + 4} ${y + 4}h1v1h-1z` : '').join('')).join(''), rows = rowsOf(d, n + 8)!;
  assert.equal(rows.length, n); rows.forEach((r, y) => assert.equal(r, Array.from({ length: n }, (_, x) => on(x, y) ? '1' : '0').join(''))); assert.equal(rowsOf(d, 24), null); assert.equal(rowsOf('', n + 8), null); assert.equal(rowsOf('M1 1h1v1h-1z', n + 8), null); assert.equal(rowsOf('M60 4h1v1h-1z', n + 8), null);
});
test('which page it is that’s said, by who’s here', () => {
  const x = (o: object) => stepAt({ state: 'out', path: '/', way: true, sheet: false, first: false, front: false, root: true, ...o });
  assert.deepEqual([x({}), x({ sheet: true }), x({ front: true }), x({ front: true, sheet: true }), x({ way: false }), x({ way: false, root: false }), x({ state: 'opening' }), x({ state: 'shut' })], ['way', 'sheet', null, 'sheet', 'root', null, null, 'way']);
  // (once they're in: only what they have to get past, or chose to do, and never one of their own pages, nor the first page as it goes)
  const y = (o: object) => x({ state: 'in', ...o }); assert.deepEqual([y({}), y({ sheet: true }), y({ front: true }), y({ first: true }), y({ way: false }), y({ path: '/privacy' }), y({ path: '/stayed/hive' }), y({ path: '/apps/allow' })], ['way', 'sheet', null, null, null, null, null, 'way']);
  // (what an assistant asks has nothing round it on the web either, and is a page of the app's own: the page is all that's said, and a sheet over it is a sheet)
  const its = ways.filter((w) => w.bare && w.at !== '/welcome' && !OPENLY.is(w.at)).map((w) => w.at.replace(/:\w+/g, 'x1')), own = its.filter(isNative); assert.deepEqual(own, ['/ask/job/x1', '/ask/left/x1', '/ask/like/x1', '/ask/more/x1']); for (const path of its) { assert.equal(ASKED(path), own.includes(path), path); assert.equal(y({ path }), own.includes(path) ? null : 'way', path); assert.equal(y({ path, sheet: true }), own.includes(path) ? null : 'sheet', path); assert.equal(x({ path }), 'way', `${path}, with nobody in`); } assert.ok(!ASKED('/ask/plan/x1') && !ASKED('/ask'));
  assert.ok(OPENLY.words.every(OPENLY.is) && OPENLY.is('/contact') && !OPENLY.is('/recover'));
});
test('every one the app’s tests draw is one that it takes with nobody signed in', () => {
  const at = join(import.meta.dirname, '../../ios/Fixtures/papers'), seen = new Set<string>(); if (process.env.WRITE) mkdirSync(at, { recursive: true });
  for (const [name, p] of Object.entries(WAYS)) {
    isPaper(p); const text = JSON.stringify(p, null, 2) + '\n'; if (process.env.WRITE) writeFileSync(join(at, `paper-${name}.json`), text); assert.equal(readFileSync(join(at, `paper-${name}.json`), 'utf8'), text, `${name}: run this with WRITE=1`);
    const [way] = p.parts; assert.ok(way?.k === 'way' && way.step, name); for (const x of p.parts) { assert.ok(WAY_ONLY.includes(x.k), `${name}: ${x.k}`); seen.add(x.k); } assert.ok(!/"(?:href|pic|face)":/.test(text), `${name} leads somewhere`); assert.ok(p.at === '/signin' || OPENLY.is(p.at), p.at); assert.doesNotMatch(text, /—|!/, name);
  }
  assert.deepEqual(WAY_KINDS.filter((k) => !seen.has(k)), [], 'each sort is drawn'); assert.deepEqual(readdirSync(at).filter((f) => f.startsWith('way-') && !WAYS[f.slice(0, -5)]), [], 'and none’s left behind');
});
test('the recovery key’s way in says what it always has, in its own order', () => {
  // (whoever at Apple looks at the app gets in by these three, with a key that works more than once)
  const act = (name: string) => JSON.stringify(WAYS[name]); assert.match(act('way-recover'), /"A recovery key"/); assert.match(act('way-key'), /"Get back in"/); const welcome = readFileSync(join(import.meta.dirname, '../src/screens/welcome.tsx'), 'utf8'); for (const t of ['I can’t get in', 'A recovery key', 'Get back in']) assert.ok(welcome.includes(t), t);
});
test('no two kinds of part have one name: the app reads the first it knows by it, and the other would be a page it can’t read', () => { const twice = KINDS.filter((k, i) => KINDS.indexOf(k) !== i); assert.deepEqual(twice, []); });
test('every made-up page has the name that keeps it out of the app people have', () => {
  /* (project.yml leaves `paper-*.json` out of it, and the gallery looks for nothing else) */ assert.deepEqual(readdirSync(join(import.meta.dirname, '../../ios/Fixtures/papers')).filter((f) => f.endsWith('.json') && !f.startsWith('paper-')), []);
});
