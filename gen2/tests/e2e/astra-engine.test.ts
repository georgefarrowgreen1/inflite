// Astra's engine by itself, in a real browser, asked by a host that's all pretend (packages/astra/test/pretend.js): it opens, its workers start, the world's drawn, a ride's kept, picked up and
// saved, and nothing of it is left behind. Its own stylesheet and pages aren't here: only that it works. With the app round it, that's astra-ride.test.ts.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { createServer, type Server } from 'node:http'; import type { AddressInfo } from 'node:net'; import { resolve } from 'node:path';
import { build } from 'esbuild'; import type { Browser, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs';
import type { Handle, Options, openAstra } from '@inflite/astra'; import type { PretendHost } from '../../packages/astra/test/pretend.js';

type There = typeof globalThis & { host: PretendHost; astra: { openAstra: typeof openAstra }; ride: Handle; failed: string; phone: { read(): Record<string, unknown>; receive(c: object): boolean } | null; asked: unknown[] };
declare const here: There; const root = resolve(import.meta.dirname, '../../packages/astra'); let b: Browser, server: Server, at: string; const wrong: string[] = [];
// (as the app is served: nothing from anywhere else, and no style or script that isn't in a file)
const CSP = "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; media-src 'self' blob:";

before(async () => {
  const made = await build({ entryPoints: { index: `${root}/index.js`, scene: `${root}/engine/alpine-scene.js`, reader: `${root}/engine/reader.js`, pretend: `${root}/test/pretend.js` }, bundle: true, splitting: true, minify: true, format: 'esm', target: 'es2022', outdir: '/out', write: false, define: { ASTRA_BUILD: '"tried"' } });
  const files = new Map(made.outputFiles.map((f) => [f.path.replace('/out', ''), f.contents])), type = { js: 'text/javascript', css: 'text/css', html: 'text/html' };
  files.set('/', Buffer.from('<!doctype html><html lang="en-GB"><meta charset="utf-8"><title>Astra</title><body>')).set('/astra.css', Buffer.from('dialog.rr{width:1100px;height:800px;overflow:auto}.al-view,.al-view canvas{width:640px;height:360px}canvas{max-width:640px;max-height:360px}'));
  server = createServer((q, r) => { const f = files.get(q.url!); if (!f) { if (q.url !== '/favicon.ico') wrong.push(`asked for ${q.url}`); r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': type[(q.url === '/' ? 'html' : q.url!.split('.').at(-1)) as 'js'], 'content-security-policy': CSP }).end(f); }).listen(0, '127.0.0.1');
  await new Promise((ok) => server.once('listening', ok)); at = `http://localhost:${(server.address() as AddressInfo).port}/`; b = await launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
}, { timeout: 120_000 });
after(async () => { await b?.close(); server?.close(); });

async function page(): Promise<Page> {
  const p = await (await b.newContext({ viewport: { width: 1180, height: 860 }, locale: 'en-GB', timezoneId: 'Europe/London' })).newPage(); p.setDefaultTimeout(20_000); p.on('pageerror', (e) => wrong.push(e.stack ?? e.message)); p.on('console', (m) => { if (/Content Security Policy/.test(m.text())) wrong.push(m.text()); });
  await p.goto(at); await p.evaluate(async () => {
    const g = globalThis as There & { here: There }, { pretendHost } = await import('/pretend.js' as string) as { pretendHost: typeof import('../../packages/astra/test/pretend.js').pretendHost }; g.here = g; g.astra = await import('/index.js' as string); g.asked = []; g.phone = null;
    g.host = pretendHost({ files: { scene: '/scene.js', reader: '/reader.js', css: '/astra.css', coast: '', pass: '' }, routes: async () => [{ id: 'r1', title: 'Mill loop' }], loadRoute: async () => ({ title: 'Mill loop', by: 'gravel', line: [[52, 0], [52, .02], [52.01, .02], [52, 0]], heights: [0, 30, 5, 0] }) });
    Object.assign(g.host.net.world, { ask: async (op: string) => { g.asked.push(op); return { now: Date.now(), riders: [] }; } }); Object.assign(g.host.net.pair, { share: (read: never, receive: never) => { g.phone = { read, receive }; return () => { g.phone = null; }; } });
  }); return p;
}
// (asked, and then looked for: waiting inside the page for one that opens beside a friend, Chrome 151 says the promise was collected, though it opens in 50 ms)
const open = async (p: Page, o: Options = {}) => { await p.evaluate((o) => { here.ride = null as never; here.failed = ''; here.astra.openAstra(here.host as never, o).then((r) => { here.ride = r; }, (e) => { here.failed = String(e); }); }, o); await p.waitForFunction(() => here.ride || here.failed, null, { timeout: 60_000 }); assert.equal(await p.evaluate(() => here.failed), ''); return p.evaluate(() => here.ride.phase()); };
const press = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).last().click();
/** What's left of it on the page. */
const left = (p: Page) => p.evaluate(async () => [document.querySelectorAll('dialog, canvas').length, (await navigator.locks.query()).held!.length]);
async function empty(p: Page): Promise<void> { for (let i = 0; i < 60 && p.workers().length; i++) await p.waitForTimeout(250); assert.deepEqual([await left(p), p.workers().length], [[0, 0], 0]); }

test('a ride: opened, drawn, paused, closed, picked up again and saved', { timeout: 240_000 }, async () => {
  const p = await page(); assert.equal(await open(p, { route: { id: 'lake', dir: 1 } }), 'setup'); await p.getByRole('heading', { name: 'Set up ride' }).waitFor(); assert.equal(await p.evaluate(async () => (await import('/index.js' as string)).BUILD), 'tried');
  assert.deepEqual(await p.evaluate(() => here.astra.openAstra(here.host as never).catch((e) => [e.code, e.message])), ['elsewhere', 'A ride’s open in another tab.']);
  await press(p, 'Ride'); await p.waitForFunction(() => here.ride.phase() === 'recording'); await p.waitForFunction(() => !/Building Astra/.test(document.querySelector('dialog')!.innerText), null, { timeout: 120_000 }); assert.ok(p.workers().length >= 1, 'it’s drawn beside the page');
  await p.waitForFunction(() => (here.phone!.read() as { seconds: number }).seconds >= 5); assert.deepEqual(await p.evaluate(() => [here.phone!.receive({ kind: 'lap' }), here.phone!.receive({ kind: 'dance' }), here.phone!.receive({ kind: 'pause' })]), [true, false, true]);
  await p.waitForFunction(() => here.ride.phase() === 'paused' && !here.phone); assert.equal(await p.evaluate(() => here.ride.suspend()), true); await p.evaluate(() => here.ride.leave()); await empty(p); assert.deepEqual(await p.evaluate(() => here.host.calls), [['done']]);
  const kept = await p.evaluate(() => here.host.kept.get('["ride-in-progress","maya"]')); assert.ok(kept.ride.world.metres > 5 && kept.ride.laps.length >= 1);
  assert.equal(await open(p), 'paused'); await p.getByRole('heading', { name: 'Ride paused' }).waitFor(); await press(p, 'Resume'); await p.waitForFunction(() => here.ride.phase() === 'recording'); await p.waitForTimeout(2500);
  assert.equal(await p.evaluate(() => here.ride.suspend()), true); await press(p, 'Finish'); await p.waitForFunction(() => here.ride.phase() === 'finished');
  await p.evaluate(() => { const save = here.host.save; let tried = 0; here.host.save = async (...a) => { if (!tried++) throw new Error('There’s no room left on this device.'); return save(...a); }; });
  await press(p, 'Save ride'); await p.getByText('There’s no room left on this device. You can retry or download the ride.').waitFor(); await press(p, 'Save ride'); await p.waitForFunction(() => here.host.saved.length === 1 && here.host.calls.at(-1)![0] === 'open'); await empty(p);
  const [ride, calls, keys] = await p.evaluate(() => [here.host.saved[0]!.ride, here.host.calls, [...here.host.kept.keys()]] as const); assert.equal(ride.virtual, true); assert.equal(ride.astraMap, true); assert.ok(ride.astraRoute!.length >= 4 && ride.astraRoute!.every((n) => n >= 0 && n <= 100)); assert.ok(ride.s.t.length > 6); assert.equal(calls.filter(([c]) => c === 'done').length, 2); assert.equal(keys.some((k) => k.includes('in-progress')), false); assert.ok(keys.includes('["astra","maya"]'));
  assert.deepEqual(wrong.splice(0), []); await p.context().close();
});
test('a route of their own, an event, a friend to watch; and the garage keeps itself', { timeout: 120_000 }, async () => {
  const p = await page(); await open(p); await p.getByRole('button', { name: /^Routes & GPX/ }).click(); await p.getByLabel('Your routes').selectOption({ label: 'Mill loop' }); await p.getByText('Mill loop').first().waitFor();
  await p.getByRole('button', { name: 'Garage', exact: true }).click(); await p.getByRole('button', { name: 'Rider setup' }).click(); await p.getByLabel('Riding position').selectOption('drops'); await p.waitForFunction(() => here.host.kept.get('["alpine-kit","maya"]')?.position === 'drops');
  await p.evaluate(() => here.ride.leave()); await empty(p);
  await p.evaluate(() => { const ask = here.host.net.ask; here.host.net.ask = (async (op: string, about: never) => op === 'results' ? { now: Date.now(), plan: null, rows: [{ account: 'maya', name: 'Maya', me: true, team: 0, metres: 0, finish: null, sensor: null, ruling: null }, { account: 'tom', name: 'Tom', me: false, team: 0, metres: 0, finish: null, sensor: true, ruling: null }] } : (ask as (...a: unknown[]) => unknown)(op, about)) as never; });
  const event = { id: 'e1', title: 'Thursday lap', kind: 'race', course: 'lake', starts: new Date(Date.now() + 6e5).toISOString() }; await open(p, { event }); await p.getByText('Thursday lap').waitFor(); await p.getByText(/^Starts /).waitFor(); await p.getByText('Tom', { exact: true }).first().waitFor(); await p.evaluate(() => here.ride.leave());
  await open(p, { event: { ...event, course: 'summit1', kind: 'endurance' } }); assert.match((await p.evaluate(() => here.host.said)).at(-1)!, /Reload InFlite/); await p.evaluate(() => here.ride.leave());
  await open(p, { watch: 'tom' }); await p.getByText('No friends live yet').waitFor(); assert.ok((await p.evaluate(() => here.asked)).includes('watch')); await p.evaluate(() => here.ride.leave()); await empty(p); assert.deepEqual(wrong.splice(0), []); await p.context().close();
});
test('opened to ride against someone’s best, it’s on their course with their time to beat; and without it when it can’t be had', { timeout: 120_000 }, async () => {
  const p = await page(); await p.evaluate(() => { const ask = here.host.net.ask; here.host.net.ask = (async (op: string, about: { course: string; account: string }) => { if (op !== 'ghost') return (ask as (...a: unknown[]) => unknown)(op, about); here.asked.push(about); if (about.account === 'ada') throw new Error('There’s no time there to ride against.'); return { name: 'Tom', seconds: 2512, trace: [[0, 0], [25120, 21800]] }; }) as never; });
  await open(p, { route: { id: 'lake', dir: 1 }, against: 'tom' }); await p.getByRole('button', { name: 'Racing Tom · Remove' }).waitFor(); assert.ok((await p.evaluate(() => here.asked)).some((x) => JSON.stringify(x) === '{"course":"lake","account":"tom"}')); await p.evaluate(() => here.ride.leave());
  await open(p, { route: { id: 'lake', dir: 1 }, against: 'maya' }); await p.getByRole('button', { name: 'Racing Personal best · Remove' }).waitFor(); await p.evaluate(() => here.ride.leave());
  await open(p, { route: { id: 'lake', dir: 1 }, against: 'ada' }); await p.getByText('Couldn’t get that time to ride against. The road’s the same without it.').waitFor(); assert.equal(await p.evaluate(() => here.ride.phase()), 'setup'); await p.evaluate(() => here.ride.leave()); await empty(p); assert.deepEqual(wrong.splice(0), []); await p.context().close();
});
test('opened to join a friend, they’re chosen as soon as they’re heard from', { timeout: 90_000 }, async () => {
  const p = await page(); await p.evaluate(() => { here.host.net.world.ask = async () => ({ now: Date.now(), riders: [{ id: 'ada', name: 'Ada', updated: Date.now(), edge: 0, s: 900, dir: 1, speed: 8, pick: 0 }, { id: 'tom', name: 'Tom', updated: Date.now(), edge: 0, s: 400, dir: 1, speed: 8, pick: 0 }] }); });
  await open(p, { join: 'tom' }); await p.getByRole('button', { name: /Tom.*Joining/ }).waitFor(); assert.equal(await p.getByRole('button', { name: /Ada/, pressed: true }).count(), 0); assert.equal(await p.getByLabel('Ride with').inputValue(), 'friends');
  await p.getByLabel('Ride with').selectOption('solo'); await p.getByLabel('Ride with').selectOption('friends'); await p.getByRole('button', { name: /Tom.*Ride together/ }).waitFor(); await p.evaluate(() => here.ride.leave()); assert.deepEqual(wrong.splice(0), []); await p.context().close();
});
test('carrying on a tour opens on the stage it’s got to, from as far as they’d ridden', { timeout: 90_000 }, async () => {
  const p = await page(); await set(p, 'astra', { records: {}, roads: [], peaks: [], weeks: {}, distance: 160_000, gain: 3000, rides: 4, journeys: { grand: { route: 'dolomira-crossing', progress: 12_000, done: false } } });
  await open(p, { tour: 'grand' }); await p.getByText('Grand Crossing · Stage 3 / 16').waitFor(); await press(p, 'Ride'); await p.waitForFunction(() => here.ride.phase() === 'recording'); await p.waitForTimeout(1500); await p.evaluate(() => here.ride.suspend());
  const at = await kept(p, 'ride-in-progress'); assert.match(JSON.stringify(at), /"route":"dolomira-crossing","stage":3/); await p.evaluate(() => here.ride.leave()); await empty(p); assert.deepEqual(wrong.splice(0), []); await p.context().close();
});
test('it says so when a paused ride couldn’t be kept', { timeout: 90_000 }, async () => {
  const p = await page(); await p.setViewportSize({ width: 390, height: 844 }); await p.evaluate(() => { const put = here.host.store.put; here.host.store.put = async (key, ...rest) => { if (key[0] === 'ride-in-progress') throw new Error('Full'); return put(key, ...rest); }; });
  await open(p); await press(p, 'Ride'); await p.waitForFunction(() => here.ride.phase() === 'recording'); await p.waitForTimeout(1500); assert.equal(await p.evaluate(() => here.ride.suspend()), false); assert.equal(await p.evaluate(() => here.ride.phase()), 'paused'); await p.evaluate(() => here.ride.leave()); await empty(p); assert.deepEqual(wrong.splice(0), []); await p.context().close();
});
/** A whole garage, with two builds saved. */
const garage = (position: string, jersey: number, more = {}) => ({ kit: [jersey, 0, 0, 0, 0, 0, 0, 0], style: {}, psi: 0, bike: 8, position, slots: [{ kit: [4, 0, 0, 0, 0, 0, 0, 0], style: {}, psi: 0 }, null, { kit: [6, 0, 0, 0, 0, 0, 0, 0], style: {}, psi: 0 }], ...more });
const set = (p: Page, what: string, value: object) => p.evaluate(([what, value]) => { here.host.kept.set(JSON.stringify([what, 'maya']), value); }, [what, value] as const);
const kept = (p: Page, what: string) => p.evaluate((what) => here.host.kept.get(JSON.stringify([what, 'maya'])), what);
/** Reading `what` fails, this many times. */
const unread = (p: Page, what: string, times: number) => p.evaluate(([what, times]) => { const get = here.host.store.get; here.host.store.get = async (key) => { if (key[0] === what && times-- > 0) throw new Error('Busy'); return get(key); }; }, [what, times] as [string, number]);
const sit = async (p: Page, how: string) => { await p.getByRole('button', { name: 'Garage', exact: true }).click(); await p.getByRole('button', { name: 'Rider setup' }).click(); await p.getByLabel('Riding position').selectOption(how); };
test('a garage or a career that couldn’t be read is never written over with an empty one', { timeout: 120_000 }, async () => {
  const p = await page(), was = garage('hoods', 2); await set(p, 'alpine-kit', was); await unread(p, 'alpine-kit', 99); await open(p); await sit(p, 'drops'); await p.getByText('Couldn’t save this kit. It’s ready for this ride.').waitFor();
  await p.evaluate(() => here.ride.leave()); await empty(p); assert.deepEqual(await kept(p, 'alpine-kit'), was); await p.context().close();
  const q = await page(), career = { records: {}, roads: [], peaks: [], weeks: {}, distance: 90_000, gain: 800, rides: 7 }; await set(q, 'alpine-kit', was); await set(q, 'astra', career); await unread(q, 'alpine-kit', 1); await unread(q, 'astra', 2);
  await open(q); await sit(q, 'drops'); await q.waitForFunction(() => here.host.kept.get('["alpine-kit","maya"]').position === 'drops'); const now = await kept(q, 'alpine-kit'); assert.equal(now.kit[0], 2); assert.deepEqual(now.slots.map((s: { kit: number[] } | null) => s?.kit[0]), [4, undefined, 6]);
  await press(q, 'Ride'); await q.waitForFunction(() => here.ride.phase() === 'recording'); await q.waitForTimeout(4000); await q.evaluate(() => here.ride.suspend()); await press(q, 'Finish'); await press(q, 'Save ride'); await q.waitForFunction(() => here.host.calls.at(-1)![0] === 'open');
  const then = await kept(q, 'astra'); assert.ok(then.distance > 90_000 && then.gain >= 800, JSON.stringify(then).slice(0, 200)); assert.deepEqual(wrong.splice(0), []); await q.context().close();
});
test('riding as last time leaves a garage that’s changed since as it is, but for what’s changed now', { timeout: 90_000 }, async () => {
  const p = await page(), { slots: _, ...older } = garage('tops', 1); await set(p, 'alpine-kit', garage('hoods', 2)); await set(p, 'astra-preferences', { last: { route: 'lake', dir: 1, name: 'Lago Alba', at: Date.now() - 1000, build: older, auto: false } });
  await open(p, { quick: true }); await sit(p, 'drops'); await p.waitForFunction(() => here.host.kept.get('["alpine-kit","maya"]').position === 'drops'); const now = await kept(p, 'alpine-kit'); assert.deepEqual([now.kit[0], now.slots[0].kit[0], now.slots[2].kit[0]], [2, 4, 6]);
  await p.getByLabel('Riding position').selectOption('tops'); await p.waitForFunction(() => here.host.kept.get('["alpine-kit","maya"]').position === 'tops'); assert.equal((await kept(p, 'alpine-kit')).kit[0], 2); await p.evaluate(() => here.ride.leave()); assert.deepEqual(wrong.splice(0), []); await p.context().close();
});
test('on a new device it’s set as their garage has it; one that’s been used keeps its own', { timeout: 90_000 }, async () => {
  const display = { quality: 'balanced', rate: 60, season: 'winter', lighting: 'dusk', sky: 'clear', density: 'quiet', fps: false, distance: 0, height: 0, comfort: true, hud: ['work', 'gear'] }, preferences = { display, sensors: { wheelMM: 2200, terrainScale: 50 }, favorites: [{ route: 'riviera', dir: 1 }, { route: 'summit1', dir: 1 }] };
  const p = await page(); await set(p, 'alpine-kit', garage('hoods', 2, { preferences })); await open(p); const mine = await kept(p, 'astra-preferences'); assert.deepEqual([mine.display, mine.sensors, mine.favorites.map((f: { route: string }) => f.route)], [display, preferences.sensors, ['riviera', 'summit1']]); assert.ok(mine.favorites.every((f: { name: string }) => f.name)); await p.evaluate(() => here.ride.leave());
  await set(p, 'astra-preferences', { ...mine, favorites: [], display: { ...display, season: 'summer' } }); await open(p); await p.evaluate(() => here.ride.leave()); const own = await kept(p, 'astra-preferences'); assert.deepEqual([own.favorites, own.display.season], [[], 'summer']); await empty(p); assert.deepEqual(wrong.splice(0), []); await p.context().close();
});
test('suspended: nothing starts by itself after, a copy that failed is tried again, and no one else is told it’s kept', { timeout: 120_000 }, async () => {
  const p = await page(); await p.evaluate(() => { here.host.net.world.ask = async () => ({ now: Date.now(), riders: [{ id: 'tom', name: 'Tom', updated: Date.now(), edge: 0, s: 400, dir: 1, speed: 8, pick: 0 }] }); });
  await open(p); await p.getByLabel('Ride with').selectOption('friends'); await p.getByRole('button', { name: /Tom/ }).first().click(); await press(p, 'Ride'); await p.waitForFunction(() => here.ride.phase() === 'countdown'); assert.equal(await p.evaluate(() => here.ride.suspend()), true); await p.waitForTimeout(6500); assert.equal(await p.evaluate(() => here.ride.phase()), 'setup'); await p.evaluate(() => here.ride.leave());
  await p.evaluate(() => { here.host.current = () => document.title !== 'Gone'; const put = here.host.store.put; let full = true; here.host.store.put = async (key, ...rest) => { if (key[0] === 'ride-in-progress' && full) { full = false; throw new Error('Full'); } return put(key, ...rest); }; });
  await open(p); await press(p, 'Ride'); await p.waitForFunction(() => here.ride.phase() === 'recording'); await p.waitForTimeout(1200); await p.evaluate(() => here.ride.suspend()); assert.equal(await p.evaluate(() => here.ride.suspend()), true); assert.ok(await kept(p, 'ride-in-progress'));
  await press(p, 'Resume'); await p.waitForFunction(() => here.ride.phase() === 'recording'); await p.waitForTimeout(1200); assert.equal(await p.evaluate(() => { document.title = 'Gone'; return here.ride.suspend(); }), false); await empty(p); assert.deepEqual(wrong.splice(0), []); await p.context().close();
});
test('closed before it’s all there, or never there at all: they’re told once, and nothing’s left', { timeout: 90_000 }, async () => {
  const p = await page(); await p.evaluate(() => { here.host.mac = { connected: { heart: 'strap' }, bluetooth: { requestDevice: () => new Promise((_, no) => setTimeout(() => no(new Error('Not found')), 3000)) } }; void here.astra.openAstra(here.host as never).then((r) => { here.ride = r; }, () => {}); });
  await p.locator('dialog.rr[open]').waitFor(); await p.keyboard.press('Escape'); await p.waitForFunction(() => here.ride); await empty(p); assert.deepEqual(await p.evaluate(() => here.host.calls), [['done']]);
  assert.deepEqual(await p.evaluate(async () => { delete here.host.mac; const show = HTMLDialogElement.prototype.showModal; HTMLDialogElement.prototype.showModal = () => { throw new Error('No'); }; try { return await here.astra.openAstra(here.host as never).then(() => null, (e) => e.code); } finally { HTMLDialogElement.prototype.showModal = show; } }), 'engine');
  await empty(p); assert.equal(await p.evaluate(() => here.host.calls.length), 1); await p.evaluate(() => { here.host.loadRoute = () => new Promise(() => {}); }); await open(p); await p.getByRole('button', { name: /^Routes & GPX/ }).click(); await p.getByLabel('Your routes').selectOption({ label: 'Mill loop' }); await p.getByText('Couldn’t reach InFlite. Check your connection and try again.').filter({ visible: true }).waitFor();
  await p.evaluate(() => here.ride.leave()); assert.deepEqual(wrong.splice(0), []); await p.context().close();
});
test('opened and left ten times over, it leaves nothing behind', { timeout: 240_000 }, async () => {
  const p = await page(); for (let i = 0; i < 10; i++) { await open(p, { route: { id: i % 2 ? 'summit1' : 'riviera', dir: 1 } }); await press(p, 'Ride'); await p.waitForFunction(() => here.ride.phase() === 'recording'); await p.waitForTimeout(300); await p.evaluate(async () => { await here.ride.suspend(); here.ride.leave(); for (const k of here.host.kept.keys()) if (k.includes('in-progress')) here.host.kept.delete(k); }); }
  await empty(p); assert.deepEqual(await p.evaluate(() => here.host.calls.map(([c]) => c)), Array(10).fill('done')); assert.equal(await p.evaluate(() => document.querySelectorAll('link[data-astra]').length), 1); assert.deepEqual(wrong.splice(0), []); await p.context().close();
});
