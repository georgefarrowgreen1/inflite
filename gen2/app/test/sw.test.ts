// public/sw.js as it runs, with a pretend network and pretend caches: what it answers for Astra's files and for a kept map's engine.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { join } from 'node:path'; import { createContext, runInContext } from 'node:vm';
import { caches, had } from './caches.ts';

const src = readFileSync(join(import.meta.dirname, '../public/sw.js'), 'utf8').replace("'__VERSION__'", '"two"').replace('__FILES__', '["/","/assets/app-ABCDEFGH.js"]'), A = '/assets/astra';
function worker(net: (path: string) => Response | Promise<Response>) {
  had.clear(); const hear: Record<string, (e: object) => void> = {}, asked: string[] = [], fetch = async (r: string | { url: string }) => { const p = new URL(typeof r === 'string' ? r : r.url, 'https://2.inflite.ai').pathname; asked.push(p); return net(p); }; let skipped = 0;
  const self = { addEventListener: (t: string, f: (e: object) => void) => { hear[t] = f; }, skipWaiting: async () => { skipped++; }, registration: { active: {} }, clients: { claim: async () => {} } };
  runInContext(src, createContext({ self, importScripts() {}, caches, fetch, URL, Set, Error, Array, Promise, location: { origin: 'https://2.inflite.ai' }, crypto }));
  const tell = async (t: string, e: object = {}) => { const all: Promise<unknown>[] = []; hear[t]!({ waitUntil: (p: Promise<unknown>) => { all.push(p); }, ...e }); await Promise.all(all); };
  return { asked, tell, skipped: () => skipped, say: (data: unknown) => tell('message', { data }), async get(path: string) { let a: Promise<Response> | null = null; hear.fetch!({ request: { method: 'GET', mode: 'cors', url: `https://2.inflite.ai${path}` }, respondWith: (p: Promise<Response>) => { a = p; }, waitUntil() {} }); return a ? await (await (a as Promise<Response>)).text() : null; } };
}
const kept = () => [...had.get('inflite2-astra')?.keys() ?? []].map((u) => new URL(u).pathname).sort();

test('Astra is kept once it’s been opened, and then opens with no connection', async () => {
  let up = true; const w = worker((p) => { if (!up) throw new TypeError('no connection'); return new Response(`of ${p}`); }); assert.equal(await w.get(`${A}/index-AAAAAAAA.js`), `of ${A}/index-AAAAAAAA.js`); assert.deepEqual([...had.keys()], [], 'nothing’s kept, or made, by asking for one');
  await w.say({ t: 'astra', files: [`${A}/index-AAAAAAAA.js`, `${A}/scene-AAAAAAAA.js`] }); up = false; assert.equal(await w.get(`${A}/scene-AAAAAAAA.js`), `of ${A}/scene-AAAAAAAA.js`); await assert.rejects(w.get(`${A}/other-AAAAAAAA.js`));
});
test('a new version of it takes the old one’s place only when all of it is here', async () => {
  let broken = false; const w = worker((p) => broken && p.includes('scene') ? new Response('', { status: 503 }) : new Response(p)); await w.say({ t: 'astra', files: [`${A}/index-AAAAAAAA.js`, `${A}/coast-AAAAAAAA.webp`] });
  broken = true; const next = [`${A}/index-BBBBBBBB.js`, `${A}/scene-BBBBBBBB.js`, `${A}/coast-AAAAAAAA.webp`]; await w.say({ t: 'astra', files: next }); assert.ok(kept().includes(`${A}/index-AAAAAAAA.js`), 'the old one still opens');
  broken = false; w.asked.length = 0; await w.say({ t: 'astra', files: next }); assert.deepEqual(kept(), next.slice().sort()); assert.deepEqual(w.asked, [`${A}/scene-BBBBBBBB.js`], 'only what was missing is fetched');
});
test('it’s only ever Astra’s files that a page can have kept', async () => { const w = worker((p) => new Response(p)); for (const files of [['/v2/me', '/', `${A}/../../v2/me`, 'https://elsewhere.example/x.js', 7], [], 'x', undefined]) await w.say({ t: 'astra', files }); assert.deepEqual([...had.keys()], []); assert.deepEqual(w.asked, []); await w.say(null); assert.equal(w.skipped(), 0); await w.say({ t: 'now' }); assert.equal(w.skipped(), 1); });
test('a new version of InFlite leaves Astra and kept maps where they are', async () => {
  const w = worker((p) => new Response(p)); for (const n of ['inflite2-app-0', 'inflite2-app-1', 'inflite2-astra', 'inflite-maps', 'inflite2-hive']) await caches.open(n); await w.tell('install'); await w.tell('activate'); assert.deepEqual([...had.keys()].sort(), ['inflite-maps', 'inflite2-app-1', 'inflite2-app-two', 'inflite2-astra', 'inflite2-hive']);
  assert.ok(!w.asked.some((p) => p.startsWith(A)), 'nor does it fetch any of it');
});
test('what draws a map comes from the maps that were kept, then from InFlite', async () => {
  const w = worker((p) => new Response(`net ${p}`)), f = '/assets/radar-abcd1234/vendor/maplibre-gl.mjs'; assert.equal(await w.get(f), `net ${f}`); assert.deepEqual([...had.keys()], []); await (await caches.open('inflite-maps')).put(f, new Response('kept')); assert.equal(await w.get(f), 'kept'); assert.equal(await w.get('/assets/radar-ffff0000/worker.mjs'), 'net /assets/radar-ffff0000/worker.mjs');
  assert.equal(await w.get('/assets/other/x.js'), null, 'anything else is the browser’s to fetch'); assert.equal(await w.get('/v2/files/x'), null);
});
