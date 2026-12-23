// Loading a part of the app when its file doesn't come (src/load.ts, and the service worker's one more try), without a browser.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { join } from 'node:path';
import { signal } from '@preact/signals'; import { CallFailed } from '@inflite/client';
import { loader, type LoadDeps } from '../src/load.ts';

interface Said { text: string; go?: () => void; label?: string }
function world(over: Partial<LoadDeps> = {}) {
  const said: Said[] = [], online = signal(true), unwritten = signal(0), did: string[] = [], w = { hand: null as string | null, there: true };
  const d: LoadDeps = { online, unwritten, kept: () => false, inHand: () => { did.push('asked'); return w.hand; }, there: async () => w.there, reload: () => { did.push('reload'); }, say: (text, go, label) => { said.push({ text, go, label }); }, pause: (ms) => ms > 1000 ? new Promise(() => {}) : new Promise((ok) => setImmediate(ok)), written: async () => { did.push('written'); unwritten.value = 0; }, ...over };
  return { ...loader(d), said, online, unwritten, did, w };
}
const settle = async () => { for (let i = 0; i < 30; i++) await new Promise((ok) => setImmediate(ok)); };
/** A file that fails `times` times. A browser that remembers fails for ever. */
const file = (times: number) => { const f = { asked: 0, from: async () => { if (f.asked++ < times) throw new TypeError('Failed to fetch dynamically imported module'); return 'here'; } }; return f; };
const why = (go: Promise<unknown>) => go.then(() => assert.fail('it came'), (e: unknown) => e as CallFailed);

test('a part that comes is given as it is, asked for once, with nothing said', async () => {
  const w = world(), f = file(0); assert.equal(await w.load(f.from), 'here'); assert.equal(f.asked, 1); await settle(); assert.deepEqual([w.said, w.did], [[], []]);
});
test('a connection that drops for a moment isn’t noticed, where the browser asks again', async () => { const w = world(), f = file(1); assert.equal(await w.load(f.from), 'here'); await settle(); assert.deepEqual(w.said, []); });
test('one that never comes says so, and offers to open InFlite again, which only a press does', async () => {
  const w = world(), e = await why(w.load(file(Infinity).from)); assert.ok(e instanceof CallFailed); assert.equal(e.code, 'broken'); assert.equal(e.message, 'Part of InFlite didn’t arrive. Try again, or close InFlite and open it again.');
  await settle(); assert.equal(w.said.length, 1); assert.equal(w.said[0]!.label, 'Open again'); assert.deepEqual(w.did, [], 'nothing by itself'); w.said[0]!.go!(); w.said[0]!.go!(); await settle(); assert.equal(w.did.filter((x) => x === 'reload').length, 1, 'once, however often it’s pressed');
});
test('quietly offers nothing, and with no connection it says that instead', async () => {
  const w = world(); assert.equal((await why(w.load.quietly(file(Infinity).from))).code, 'broken'); w.online.value = false; const f = file(Infinity); assert.equal((await why(w.load(f.from))).code, 'offline'); assert.equal(f.asked, 1); await settle(); assert.deepEqual(w.said, []);
});
test('what nobody’s asked for waits for a connection, so that it isn’t remembered as missing; unless this device keeps the files', async () => {
  const w = world(), f = file(0); w.online.value = false; let got = ''; void w.load.later(f.from).then((x) => { got = x; }); await settle(); assert.equal(f.asked, 0); w.online.value = true; await settle(); assert.equal(got, 'here');
  const k = world({ kept: () => true }); k.online.value = false; assert.equal(await k.load.later(file(0).from), 'here');
});
test('InFlite is only opened again when it’ll come back and nothing would be lost, and says why when it isn’t', async () => {
  const w = world(), last = () => w.said.at(-1)!;
  w.online.value = false; await w.afresh(); assert.match(last().text, /^You’re offline\. Nothing’s lost\./); w.online.value = true;
  w.w.there = false; await w.afresh(); assert.match(last().text, /can’t be reached/); w.w.there = true;
  w.w.hand = 'A file’s going up.'; await w.afresh(); assert.equal(last().text, 'A file’s going up.'); assert.equal(last().label, 'Open again'); assert.ok(!w.did.includes('reload'));
  // (it can be pressed again once that's done)
  w.w.hand = null; last().go!(); await settle(); assert.equal(w.did.at(-1), 'reload');
});
test('what’s been typed is on this device first', async () => {
  const w = world(); w.unwritten.value = 2; await w.afresh(); assert.deepEqual(w.did, ['asked', 'written', 'asked', 'reload']);
  // (a sealed note's words are locked before they're written, so it says "not yet" for a moment)
  let n = 0; const s = world({ inHand: () => n++ < 2 ? 'Not yet' : null }); await s.afresh(); assert.equal(s.did.at(-1), 'reload'); assert.deepEqual(s.said, []);
});

test('it never waits without a word: not for an answer that’s slow, nor for something that’s never written', async () => {
  let answer = (_: boolean) => {}; const w = world({ there: () => new Promise((ok) => { answer = ok; }), pause: () => new Promise((ok) => setImmediate(ok)) }); void w.afresh(); await settle(); assert.deepEqual(w.said.map((x) => x.text), ['Opening InFlite again']); answer(true); await settle(); assert.equal(w.did.at(-1), 'reload');
  const stuck = world({ inHand: () => 'Not finished', written: () => new Promise(() => {}) }); stuck.unwritten.value = 1; await stuck.afresh(); assert.deepEqual([stuck.said.at(-1)!.text, stuck.said.at(-1)!.label], ['Not finished', 'Open again']); assert.ok(!stuck.did.includes('reload')); await stuck.afresh(); assert.equal(stuck.said.length, 2, 'and it can be pressed again');
});

/** sw.js as a browser runs it, with a network of our own. */
function worker(net: (url: string) => Promise<Response>, online = true) {
  const on: Record<string, (e: unknown) => void> = {}, src = readFileSync(join(import.meta.dirname, '../public/sw.js'), 'utf8').replace('__FILES__', '[]'), asked: string[] = [];
  const self = { addEventListener: (t: string, f: (e: unknown) => void) => { on[t] = f; }, navigator: { onLine: online }, registration: { waiting: null } }, caches = { match: async () => undefined }, fetch = (r: { url: string }) => { asked.push(r.url); return net(r.url); };
  new Function('self', 'caches', 'fetch', 'location', 'setTimeout', src)(self, caches, fetch, { origin: 'https://in.example' }, (go: () => void) => { setImmediate(go); });
  return { asked, get: (path: string) => new Promise<Response>((ok, no) => { on.fetch!({ request: { method: 'GET', mode: 'cors', url: `https://in.example${path}` }, respondWith: (p: Promise<Response>) => { p.then(ok, no); } }); }) };
}
test('the service worker asks once more before it says that a file can’t be had', async () => {
  const PART = '/assets/session-ABCDEFGH.js'; let n = 0; const lost = async () => { throw new TypeError('Failed to fetch'); };
  const a = worker(() => n++ ? Promise.resolve(new Response('here')) : lost()); assert.equal(await (await a.get(PART)).text(), 'here'); assert.equal(a.asked.length, 2);
  let m = 0; const b = worker(async () => new Response('', { status: m++ ? 200 : 503 })); assert.equal((await b.get(PART)).status, 200);
  const gone = worker(async () => new Response('', { status: 404 })); assert.equal((await gone.get(PART)).status, 404); assert.equal(gone.asked.length, 1, 'an answer is an answer');
  const never = worker(lost); await assert.rejects(never.get(PART)); assert.equal(never.asked.length, 2); const off = worker(lost, false); await assert.rejects(off.get(PART)); assert.equal(off.asked.length, 1, 'not with no connection');
});
