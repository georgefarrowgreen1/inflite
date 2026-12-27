// The worker at an old address: it lets go of the app that was kept there, touches nothing the app stored, and shows and opens what's still sent.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { createContext, runInContext } from 'node:vm';
import type { OldApp } from '@inflite/contract/old.ts'; import { standin } from '../src/standin.ts';

type Event = Record<string, unknown>;
/** The script, in a small stand-in for a worker's world. Anything it reaches for that isn't here stops it. */
function worker(app: OldApp, origin: string, kept: string[] = []) {
  const on: Record<string, (e: Event) => void> = {}, shown: { title: string; o: Record<string, unknown> }[] = [], opened: string[] = [], did: string[] = [], caches = { keys: async () => [...kept], delete: async (k: string) => { kept.splice(kept.indexOf(k), 1); return true; } };
  const self: Record<string, unknown> = { addEventListener: (n: string, f: (e: Event) => void) => { on[n] = f; }, skipWaiting: () => { did.push('skip'); }, location: new URL('/sw.js', origin), navigator: { clearAppBadge: async () => { did.push('badge'); } }, clients: { claim: async () => { did.push('claim'); }, openWindow: async (u: string) => { opened.push(u); } }, registration: { scope: `${origin}/`, showNotification: async (title: string, o: Record<string, unknown>) => { if (o.renotify && !o.tag) throw new TypeError('no tag'); shown.push({ title, o }); } } };
  runInContext(standin(app, 'https://inflite.ai'), createContext({ self, caches, URL, encodeURIComponent }));
  const fire = async (n: string, e: Event = {}) => { let p: unknown; on[n]!({ ...e, waitUntil: (x: unknown) => { p = x; } }); await p; };
  const push = (d?: unknown) => fire('push', d === undefined ? {} : { data: { json: () => typeof d === 'string' ? JSON.parse(d) as unknown : d, text: () => String(d) } }), tap = (url?: string) => fire('notificationclick', { notification: { close() {}, data: url === undefined ? undefined : { url } }, action: '' });
  return { on, shown, opened, did, kept, fire, push, tap };
}
test('it takes over at once, lets go of the kept app, and answers for nothing', async () => {
  const w = worker('weather', 'https://weather.inflite.ai', ['wx-3.2.1', 'wx-libs']); await w.fire('install'); await w.fire('activate'); assert.deepEqual(w.did, ['skip', 'badge', 'claim']); assert.deepEqual(w.kept, []); assert.ok(!w.on.fetch, 'pages come from the network again, so from the door');
  for (const app of ['today', 'chat', 'money', 'mail', 'fitness', 'astra', 'weather'] as const) assert.doesNotMatch(standin(app, 'https://inflite.ai'), /indexedDB|localStorage|\.reload|\.navigate|postMessage\((?!\{ ifl)/, 'what may be waiting there is never touched, nor a page that’s open');
});
test('it answers the page that asks before it renews itself', () => { const w = worker('fitness', 'https://fitness.inflite.ai'), said: unknown[] = []; w.on.message!({ data: { ifl: 'renew', build: '9.1' }, ports: [{ postMessage: (x: unknown) => { said.push({ ...x as object }); } }] }); w.on.message!({ data: { ifl: 'renew' }, ports: [] }); w.on.message!({ data: null, ports: [] }); assert.deepEqual(said, [{ ifl: 'renewed', build: '9.1' }]); });
test('a push in 1.0’s shape is shown, and one in any other still is', async () => {
  const w = worker('chat', 'https://chat.inflite.ai'); await w.push({ title: 'Tom', body: 'Lunch?', tag: 'g1', url: '/pigeon/#open=x' }); assert.equal(w.shown[0]!.title, 'Tom'); assert.deepEqual({ ...w.shown[0]!.o, data: { ...w.shown[0]!.o.data as object } }, { body: 'Lunch?', tag: 'g1', renotify: true, icon: 'https://inflite.ai/icon-192.png', badge: 'https://inflite.ai/icon-192.png', data: { url: '/pigeon/#open=x' } });
  for (const d of ['not json', undefined, null, 7, { id: 'a wake, as Mail’s are' }, { title: 3, body: {}, tag: [], url: 1 }]) await w.push(d); assert.equal(w.shown.length, 7, 'a phone ends the notifications of anything that shows none'); assert.equal(w.shown[1]!.o.body, 'not json'); for (const x of w.shown.slice(2)) { assert.equal(x.title, 'Chat'); assert.equal(x.o.body, 'Tap to see what’s new.'); }
});
test('a tap opens the right place, whole, and never another site', async () => {
  const w = worker('chat', 'https://chat.inflite.ai'), at = async (u?: string) => { await w.tap(u); return w.opened.pop(); };
  assert.equal(await at('/pigeon/#open=x-1'), '/~/to?at=%2Fpigeon%2F#open=x-1'); assert.equal(await at('./#day=2026-12-26'), '/~/to?at=%2F#day=2026-12-26'); assert.equal(await at('https://chat.inflite.ai/?a=1&b=2#go=%2Fweather%2F'), '/~/to?at=%2F%3Fa%3D1%26b%3D2#go=%2Fweather%2F'); assert.equal(await at('https://inflite.ai/weather/#radar'), 'https://inflite.ai/weather/#radar');
  for (const bad of [undefined, '', 'https://elsewhere.example/', '//elsewhere.example', 'javascript:alert(1)', 'https://inflite.ai.example/', 'https://[']) assert.equal(await at(bad), '/~/to?at=%2F', String(bad));
});
