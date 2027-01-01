// Astra beside the older InFlite's: the two engines, each as it's sent, in the same browser with the same rider, trainer, road and clock.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'; import { createServer, type Server } from 'node:http'; import type { AddressInfo } from 'node:net'; import { tmpdir } from 'node:os'; import { extname, join, resolve } from 'node:path';
import { build } from 'esbuild'; import type { Browser, Page } from 'playwright'; import { astra } from '../../tools/astra.mjs'; import { launch } from '../../tools/browser.mjs'; import { lookAt } from '../../tools/shots.mjs';
import type { Handle, Options, Paused, openAstra } from '@inflite/astra'; import { TODAY, fitness, made, never, no, open as fit, usual, type Made } from './fit-pretend.ts'; import type { PretendHost } from '../../packages/astra/test/pretend.js';

const root = resolve(import.meta.dirname, '../..'), OLDER = resolve(process.env.GF_ROOT ?? resolve(root, '../../georgefarrowgreen'), 'fitness'), skip = existsSync(join(OLDER, 'ride-recorder.js')) ? false : 'the first generation isn’t beside this one';
/** `ours` is the new one with InFlite's own styles round it, as it's sent, for what goes by the size of somebody's letters. */
type Which = 'older' | 'new' | 'ours'; const BOTH: Which[] = ['older', 'new'];
type There = typeof globalThis & { host: PretendHost; ride: Handle & { destroy?(): void } | null; failed: string; watts: number; quiet?: boolean; trainer(n: number): number[]; started: number; files: object };
declare const here: There; let b: Browser, server: Server, at: string, dir: string;
const TYPES: Record<string, string> = { '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.html': 'text/html' };
const CSP = "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; media-src 'self' blob:; font-src 'self'";

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'astra-look-')); const files = await astra({ out: dir, quick: true }), pretend = (await build({ entryPoints: [join(root, 'packages/astra/test/pretend.js')], bundle: true, format: 'esm', target: 'es2022', write: false })).outputFiles[0]!.text;
  const page = (css: string[]) => `<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Astra</title>${css.map((x) => `<link rel="stylesheet" href="${x}">`).join('')}<body><main><h1>InFlite</h1></main>`;
  const ours: Record<string, string> = { '/new': page([]), '/ours': page(['/tokens.css', '/ui.css']), '/tokens.css': readFileSync(join(root, 'packages/ui/src/tokens.css'), 'utf8'), '/ui.css': readFileSync(join(root, 'packages/ui/src/ui.css'), 'utf8'), '/older': page(['/fitness/interface.css']), '/pretend.js': pretend, '/files.js': `export default ${JSON.stringify(files)}` };
  server = createServer((q, r) => { const path = q.url!.split('?')[0]!, text = ours[path], file = path.startsWith('/fitness/') ? join(OLDER, path.slice(9)) : join(dir, path); if (text === undefined && (path.includes('..') || !extname(path) || !existsSync(file))) return void r.writeHead(404).end();
    r.writeHead(200, { 'content-type': TYPES[extname(path) || '.html']!, 'content-security-policy': CSP }).end(text ?? readFileSync(file)); }).listen(0, '127.0.0.1');
  await new Promise((ok) => server.once('listening', ok)); at = `http://localhost:${(server.address() as AddressInfo).port}`; b = await launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
}, { timeout: 120_000 });
after(async () => { await b?.close(); server?.close(); if (dir) rmSync(dir, { recursive: true, force: true }); });

async function open(which: Which, o: Options = {}, size = { width: 1180, height: 860 }, still = false) {
  const c = await b.newContext({ viewport: size, locale: 'en-GB', timezoneId: 'Europe/London', reducedMotion: 'reduce' }), p = await c.newPage(), wrong: string[] = []; p.setDefaultTimeout(30_000); p.on('pageerror', (e) => wrong.push(e.stack ?? e.message));
  await c.clock.install({ time: new Date('2026-06-10T10:00:00Z') });
  // (drawn on the page's own thread, by its clock, and each picture left where it can be read: a worker draws by a clock of its own, so no two of its pictures are of the same moment)
  if (still) await c.addInitScript(() => { const C = HTMLCanvasElement.prototype, was = C.getContext as (kind: string, how?: object) => unknown; Reflect.deleteProperty(C, 'transferControlToOffscreen'); C.getContext = function (this: HTMLCanvasElement, kind: string, how?: object) { return was.call(this, kind, kind === 'webgl2' ? { ...how, preserveDrawingBuffer: true } : how); } as typeof C.getContext; });
  await c.addInitScript(() => {
    const g = globalThis as There & { here: There }; g.here = g; let seed = 7; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647; g.watts = 180;
    const view = (x: number[]) => new DataView(Uint8Array.from(x).buffer), le = (n: number) => [n & 255, n >> 8 & 255];
    class Characteristic extends EventTarget {
      id: number; value?: DataView; constructor(id: number) { super(); this.id = id; }
      send(x: number[]) { this.value = view(x); this.dispatchEvent(new Event('characteristicvaluechanged')); }
      async readValue() { return this.id === 0x2acc ? view([0, 0, 0, 0, 12, 32, 0, 0]) : this.id === 0x2ad8 ? view([30, 0, 232, 3, 1, 0]) : view([0, 0, 100, 0, 1, 0]); }
      async startNotifications() { if (this.id === 0x2ad2) setInterval(() => { if (g.quiet) return; const n = g.started ? Math.max(0, performance.now() - g.started) / 1000 : 0; this.send(g.trainer(n)); }, 250); }
      async writeValueWithResponse(x: Uint8Array) { setTimeout(() => this.send([128, x[0]!, 1]), 10); }
    }
    // (speed, cadence and power, as a trainer says them: the watts are the same at the same second of either's ride)
    g.trainer = (n) => { const w = Math.round(g.watts + 60 * Math.sin(n / 9) + (n % 20 > 14 ? 140 : 0)); return [0x44, 0, ...le(3000), ...le(Math.round((82 + 8 * Math.sin(n / 13)) * 2)), ...le(w)]; };
    const requestDevice = async () => { const d = Object.assign(new EventTarget(), { id: 'x', name: 'Pretend trainer', gatt: { connected: true, async connect() { return this; }, async getPrimaryService() { return this; }, async getCharacteristic(id: number) { return new Characteristic(id); }, disconnect() { this.connected = false; } } }); return d; };
    Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice } });
  });
  await p.goto(`${at}/${which}`); await p.evaluate(async ([which, o]) => {
    const past = [{ id: 'itm_loop', start: Date.parse('2026-06-01T09:00:00Z'), name: 'River loop', sport: 'ride', indoor: false, sum: { distance: 30000, moving: 4000 } }];
    const { pretendHost } = await import('/pretend.js' as string) as typeof import('../../packages/astra/test/pretend.js'), files = (await import('/files.js' as string)).default as PretendHost['files'] & { entry: string }; here.host = pretendHost({ files, rides: async () => past, routes: async () => [{ id: 'itm_downs', title: 'Over the downs', distance: 24000 }] }); here.ride = null; here.failed = '';
    const opened = async (): Promise<Handle> => {
      if (which !== 'older') return (await import(files.entry) as { openAstra: typeof openAstra }).openAstra(here.host, o);
      const { openRecorder } = await import('/fitness/ride-recorder.js' as string), { summarise } = await import('/fitness/load.js' as string), h = here.host, none = () => ({});
      return openRecorder({ owner: h.owner, current: h.current, storage: h.store, metric: true, astra: true, loadWorld: () => import('/fitness/alpine.js' as string), summary: (a: object) => summarise(a, { ftp: h.profile.ftp }), profile: h.profile, ftp: h.profile.ftp, lthr: null, best5: 0, saveNumbers() {}, mine: [], planned: null, history: past, activities: past, loadActivity: none, astraRoute: o.route && { route: o.route.id, dir: o.route.dir },
        save: (a: never) => h.save(a, new Uint8Array()), toast: h.toast, open: h.open, done: h.done, download: none });
    }; opened().then((r) => { here.ride = r; }, (e) => { here.failed = String(e?.stack ?? e); });
  }, [which, o] as const);
  for (let i = 0; i < 300 && !await p.evaluate(() => here.ride || here.failed); i++) await p.clock.runFor(100); assert.equal(await p.evaluate(() => here.failed), '');
  return { which, p, wrong, close: async () => { assert.deepEqual(wrong, []); await c.close(); } };
}
type Open = Awaited<ReturnType<typeof open>>;
/** Every control, heading, choice and drawing that can be seen in what's on top. */
const names = (p: Page) => p.evaluate(() => [...[...document.querySelectorAll('dialog[open]')].at(-1)!.querySelectorAll<HTMLElement>(':is(h1,h2,h3,button,select,input,summary,a[href],[role=img])')].filter((e) => e.checkVisibility({ visibilityProperty: true })).flatMap((e) => {
  const text = (x: Element | null | undefined): string => { if (!x) return ''; const c = x.cloneNode(true) as HTMLElement; c.querySelectorAll('select, svg, input, [aria-hidden=true]').forEach((y) => y.remove()); return c.textContent!.replace(/\s+/g, ' ').trim(); }, f = e as unknown as HTMLSelectElement, name = `${e.matches('h1,h2,h3') ? 'heading' : e.matches('[role=img]') ? 'picture' : e.tagName.toLowerCase()} ${e.getAttribute('aria-label') || text(f.labels?.[0]) || text(e) || f.type || ''}`;
  return [name, ...(e.tagName === 'SELECT' ? [...f.options].map((o) => `${name}: ${o.text}`) : [])]; }));
/** The browser has laid the page out again. Its own clock is held here, so that isn't told by it, and with its graphics busy (the other engine's, beside it) it can be seconds. The garage's picture is only begun once it's been laid out. */
const laidOut = (p: Page) => p.evaluate(() => new Promise<void>((ok) => { const o = new ResizeObserver(() => { o.disconnect(); ok(); }); o.observe(document.body); }));
const pressIn = (p: Page) => (n: string | RegExp) => p.locator('dialog[open]').last().getByRole('button', { name: n, exact: typeof n === 'string' }).last().click();
const openAll = (p: Page) => p.evaluate(() => document.querySelectorAll('dialog[open] details').forEach((d) => { (d as HTMLDetailsElement).open = true; }));
/** (while it's drawing the road a slow machine has few pictures a second, and waiting for a button to stand still would be most of the test) */
const tapIn = (p: Page) => (n: string | RegExp) => p.locator('dialog[open]').last().getByRole('button', { name: n, exact: typeof n === 'string' }).last().dispatchEvent('click');
const pair = async (x: Open) => { const press = pressIn(x.p); await x.p.clock.pauseAt(new Date('2026-06-10T10:01:00Z')); await press('Devices'); await x.p.clock.runFor(100); await press(/^Smart trainer/); await x.p.getByText(/^Pretend trainer/).first().waitFor(); await x.p.clock.runFor(2000); };
const setOff = async (x: Open) => { await pressIn(x.p)(x.which === 'new' ? 'Ride' : 'Start ride'); await x.p.locator('dialog.rr-world').waitFor(); await x.p.evaluate(() => { here.started = performance.now(); }); };
/** (its controls go to sleep while nobody's moving) */
const wake = (p: Page) => p.locator('dialog.rr').dispatchEvent('pointermove');
const stop = async (x: Open) => { await wake(x.p); await tapIn(x.p)('Pause'); await x.p.getByRole('heading', { name: 'Ride paused' }).waitFor(); return x.p.evaluate(() => here.host.kept.get('["ride-in-progress","maya"]') as Paused); };
const both = async <T>(f: (which: Which) => Promise<T>) => { const [older, ours] = await Promise.all(BOTH.map(f)); return { older: older!, ours: ours! }; };

/* ---- by number ---- */
// (the plan allows nothing for a ride: only what's round the engine was to change, never what it works out. So it's the same to the last figure, not nearly the same)
for (const [id, dir, what] of [['riviera', 1, 'by the sea'], ['lake', -1, 'the other way round'], ['summit1', 1, 'up a mountain']] as const) test(`the same rider, trainer and road make the same ride, ${what}`, { skip, timeout: 400_000 }, async () => {
  const { older, ours } = await both(async (which) => {
    const x = await open(which, { route: { id, dir } }, { width: 640, height: 480 }), { p } = x; await pair(x); await setOff(x); for (let i = 0; i < 20; i++) await p.clock.runFor(1000); const kept = await stop(x);
    await pressIn(p)('Finish'); await p.getByRole('heading', { name: 'Finish ride' }).waitFor(); const said = (await p.locator('dialog[open]').last().innerText()).replace(/\s+/g, ' ').split('Connections')[0]!; await pressIn(p)('Save ride'); for (let i = 0; i < 100 && !await p.evaluate(() => here.host.saved.length); i++) await p.clock.runFor(100);
    const saved = await p.evaluate(() => here.host.saved.map((s) => s.ride as unknown as Record<string, unknown>)); await x.close(); return { kept, said, saved };
  });
  const s = ours.kept.ride.s, w = ours.kept.ride.world!; assert.ok(s.t.length >= 19 && w.metres > 40 && s.pwr.some((v) => v! > 300) && s.pwr.some((v) => v! < 200), 'it was ridden, and not at one power'); if (id === 'summit1') assert.ok(w.ascent > 3);
  for (const k of Object.keys(older.kept.ride.s) as (keyof typeof s)[]) assert.deepEqual(s[k], older.kept.ride.s[k], `${k}, at each second`);
  assert.deepEqual(w, older.kept.ride.world, 'how far, how high, how long, and all else that’s known of it'); assert.deepEqual(ours.saved, older.saved, 'what’s saved'); assert.equal(ours.saved.length, 1); assert.equal(ours.said.toLowerCase(), older.said.toLowerCase(), 'what they’re told at the end'); // (its labels were in capitals)
});

/** The picture of the road as it's now drawn, as 16 by 10 colours. It's kept nowhere. */
const drawn = (p: Page) => p.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>('canvas.al-road')!, to = document.createElement('canvas'); to.width = 160; to.height = 100; const g = to.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, 160, 100); const d = g.getImageData(0, 0, 160, 100).data, out: number[] = new Array(480).fill(0); for (let y = 0; y < 100; y++) for (let x = 0; x < 160; x++) for (let k = 0; k < 3; k++) out[(Math.floor(y / 10) * 16 + Math.floor(x / 10)) * 3 + k]! += d[(y * 160 + x) * 4 + k]! / 100; return out; });
const apart = (a: number[], b: number[]) => a.reduce((n, v, i) => n + Math.abs(v - b[i]!), 0) / a.length;
test('eight roads look as they did', { skip, timeout: 560_000 }, async () => {
  const seen: { id: string; older: number[]; ours: number[] }[] = [];
  for (const id of ['riviera', 'coastlands', 'glacier', 'volcano', 'summit1', 'moor', 'solara', 'lake']) seen.push({ id, ...await both(async (which) => {
    const x = await open(which, { route: { id, dir: 1 } }, { width: 400, height: 300 }, true), { p } = x; await pair(x); await setOff(x);
    // (what's further along is fetched and built in real time, so it's waited for now and then. The page draws it all itself, with no graphics card, so there aren't many)
    for (let i = 0; i < 8; i++) { await p.clock.fastForward(500); if (i < 3) await p.waitForTimeout(400); } for (let i = 0; i < 60 && Math.max(...await drawn(p)) < 20; i++) { await p.waitForTimeout(500); await p.clock.runFor(20); }
    await p.waitForTimeout(1000); await p.clock.runFor(40); const it = await drawn(p); await x.close(); return it; }) });
  // (the same road comes out within 2 or so, as the clouds and the trees are built as they arrive, and any other is a good deal further off)
  const off = seen.map((x) => ({ id: x.id, by: apart(x.older, x.ours), next: Math.min(...seen.filter((y) => y !== x).map((y) => apart(y.older, x.ours))) }));
  assert.deepEqual(off.flatMap((x) => x.by < 5 && x.by < x.next / 2 ? [] : [`${x.id}: ${x.by.toFixed(1)} from the older one’s, and ${x.next.toFixed(1)} from another road`]), []);
});

/* ---- by eye ---- */
/** What isn't as it was, and why: [what the older one had], [what's here in its place], the reason. Anything else that differs is a fault. */
const CHANGED: [string[], string[], string][] = [
  [['button Start ride'], ['button Ride'], 'it’s the one lime button, and says what it does'],
  [['select Ride type', 'select Ride type: 3D ride', 'select Ride type: Indoor', 'select Ride type: Outdoor'], [], 'it’s always Astra here: a ride outdoors, or with no road, is Record’s, in Fitness'],
  [['Solo', 'Friends · live', 'Virtual pace group', 'Race the peloton', 'Adaptive partner', 'Your digital twin'].map((x) => `select Ride with: ${x}`), ['On your own', 'With friends', 'Virtual race', 'A partner', 'Your twin', 'Pace group'].map((x) => `select Ride with: ${x}`), 'the same six, in plainer words'],
  [['input Broadcast to mutual friends'], ['input Let friends watch you live'], 'plainer words'],
  [['button Use planned route'], ['select Your routes', 'select Your routes: Choose one of your routes', 'select Your routes: Over the downs'], 'any route of theirs, not only the one that was planned'],
  [['summary Private road backup', 'summary Cloud setup', 'summary What’s saved', 'button Check again'], [], 'the garage and a road of their own are kept by themselves'],
  [['button Route handoff'], [], 'a route’s sent from the second screen’s page, and waits on Astra’s front one'],
  [['button Challenges & eventsExpeditions, races & career', 'button Events'], ['button Challenges & toursExpeditions, races & career'], 'events have pages of their own'],
  [['heading Companion', 'button Open Companion', 'input Share directions and live readings'], ['heading Second screen', 'input Show this ride on your phone'], 'it’s a page, opened on the phone itself'],
  [['picture Your position'], [], 'it’s only ever been inside the button that opens the map, whose own name is what’s heard'],
  [['select Conditions: InFlite Weather'], ['select Conditions: Weather outside'], 'plainer words'],
];
test('each screen has what the older one has, or it’s known why not', { skip, timeout: 400_000 }, async () => {
  const { older, ours } = await both(async (which) => {
    const x = await open(which, { route: { id: 'riviera', dir: 1 } }), { p } = x, press = pressIn(p), all: Record<string, string[]> = {}; let riding = false;
    // (all by the page's own clock, as above: by the machine's, a slow one's trainer was taken for lost partway, and the ride was put up again with its controls out)
    await p.clock.pauseAt(new Date('2026-06-10T10:01:00Z')); const tick = async (ms: number) => { for (let i = 0; i < ms; i += 100) await p.clock.runFor(100); };
    // (read once it's the same for a second, and has been laid out each time. While they're riding no time goes by for it, so both have ridden as long. How far they've got, and who's near by then, aren't compared here. What's fading out counts as gone: that's by the machine's time)
    const see = async (n: string, f?: () => Promise<unknown>, back = false) => {
      await f?.(); await tick(600); let is: string[] = []; for (let i = 0, same = 0; i < 100 && same < 8; i++) { await laidOut(p); await p.evaluate(() => document.getAnimations().forEach((a) => { if (a instanceof CSSTransition) a.finish(); })); const now = (await names(p)).map((y) => y.replace(/\d+(\.\d+)? k?m\b/g, 'so far').replace(/^(select Nearby cyclist: ).*/, '$1whoever is')); same = String(now) === String(is) ? same + 1 : 0; is = now; if (!riding) await tick(100); await p.waitForTimeout(120); }
      all[n] = is; if (back) { await p.keyboard.press('Escape'); await tick(300); } };
    // (put as it's wanted, not only pressed: each button says whether what it opens is out)
    const out = async (n: string | RegExp, want: boolean) => { const at = p.locator('dialog[open]').last().getByRole('button', { name: n, exact: typeof n === 'string' }).last(); if (await at.getAttribute('aria-expanded') !== String(want)) await tapIn(p)(n); await tick(200); assert.equal(await at.getAttribute('aria-expanded'), String(want), `${which}: ${n}`); };
    await see('Ride'); await see('Choose a route', () => press('Change route'), true); await see('3D preview', () => press(/^3D preview/)); await press('Done'); await see('Guided setup', () => press(/^Guided setup/)); await press('Skip guide');
    await see('Routes', () => press(/^Routes & GPX/)); await see('Challenges', () => press(/^Challenges/)); for (const n of ['Grand Tour', 'Climbs', 'Tours', 'Passport']) await see(n, () => press(n));
    const ways = p.locator('dialog[open] label').filter({ hasText: /^Ride with/ }).locator('select').first(); for (const v of (await ways.locator('option').evaluateAll((o) => o.map((e) => (e as HTMLOptionElement).value))).sort()) await see(`Ride with: ${v}`, () => ways.selectOption(v)); await ways.selectOption('solo');
    await see('Watch live', () => press(/^Watch live/)); await press('Back to ride');
    await see('Garage', async () => { await press('Garage'); await openAll(p); }); await see('Rider setup', async () => { await press('Rider setup'); await openAll(p); }); await see('Devices', async () => { await press('Devices'); await openAll(p); });
    await see('A trainer', async () => { await press(/^Smart trainer/); await p.getByText(/^Pretend trainer/).first().waitFor(); await openAll(p); }); await see('Display', async () => { await press('Display'); await openAll(p); });
    await see('Riding', async () => { await press(which === 'new' ? 'Ride' : 'Start ride'); await p.locator('dialog.rr-world').waitFor(); await tick(9000); await out('Ride controls', true); riding = true; }); assert.ok(all.Riding!.includes('button Pause'));
    await see('Ride controls', () => out('Ride controls', false)); await out('Ride controls', true);
    for (const [n, by] of [['Riders', 'Riders'], ['Keyboard shortcuts', 'Keyboard shortcuts'], ['Toggle route map', /^(Toggle route|Close) map$/]] as const) { await see(n, () => out(by, true)); await out(by, false); }
    riding = false; await see('Paused', () => stop(x)); await see('Finish', async () => { await press('Finish'); await openAll(p); }); await see('Discard', () => press('Discard ride')); await x.close(); return all;
  });
  assert.deepEqual(Object.keys(ours), Object.keys(older), 'the same screens, and the same ways to ride'); assert.ok(older.Ride!.length > 50 && older.Devices!.length > 100 && older.Finish!.length > 20);
  const where = (one: typeof ours, other: typeof ours, what: Set<string>) => Object.keys(one).flatMap((k) => one[k]!.filter((y) => what.has(y) && !other[k]!.includes(y) && !CHANGED.some((c) => c[0].includes(y) || c[1].includes(y))).map((y) => `${k}, ${y}`)).join('; ');
  const gone = new Set<string>(), more = new Set<string>(); for (const k of Object.keys(older)) { for (const y of older[k]!) if (!ours[k]!.includes(y)) gone.add(y); for (const y of ours[k]!) if (!older[k]!.includes(y)) more.add(y); }
  // (the ride's own button has the name of a part that was there already, so it's looked for by itself)
  const [was, is] = [0, 1].map((n) => CHANGED.flatMap((c) => c[n as 0 | 1]).sort()); assert.deepEqual([...gone].sort(), was, `nothing else has gone: ${where(older, ours, gone)}`); assert.deepEqual([...more].sort(), is!.filter((y) => y !== 'button Ride'), `nor come: ${where(ours, older, more)}`); assert.equal(ours.Ride!.filter((y) => y === 'button Ride').length, 2);
});

/** (by the machine's own clock, as it is for somebody) */
test('the rider and bike in the garage are tried again when they couldn’t be drawn at first', { timeout: 120_000 }, async () => {
  // (the browser says no to the first tries, as it may while its graphics are starting again. One with WebGPU makes two before anything's said; another makes one)
  for (const [gpu, no] of [[false, 1], [true, 2]] as const) {
    const x = await open('new'), { p } = x; await p.evaluate(([gpu, no]) => {
      if (!gpu) Object.defineProperty(navigator, 'gpu', { value: undefined }); const C = HTMLCanvasElement.prototype, was = C.getContext as (kind: string, how?: object) => unknown; let left = no;
      C.getContext = function (this: HTMLCanvasElement, kind: string, how?: object) { return kind === 'webgl2' && this.getAttribute('aria-label') === 'Your rider and bike' && left-- > 0 ? null : was.call(this, kind, how); } as typeof C.getContext;
    }, [gpu, no] as const);
    await pressIn(p)('Garage'); const at = p.locator('dialog[open]').last(); await at.getByRole('img', { name: 'Your rider and bike' }).waitFor({ timeout: 15_000 }); await at.getByRole('slider', { name: 'Rotate rider' }).waitFor(); await at.getByRole('button', { name: 'Full', exact: true }).waitFor(); await x.close();
  }
});

test('nothing in it is faint, cut off or too small to press, on a computer or a phone, light or dark', { skip, timeout: 400_000 }, async () => {
  const x = await open('new', { route: { id: 'riviera', dir: 1 } }), { p } = x, press = pressIn(p), wrong: string[] = [];
  // (the mark on a meter while riding is as wide as the meter and moved along it, and the meter cuts off all but the mark; and the name over somebody on the road leaves the picture as they do)
  const see = async (n: string, f?: () => Promise<unknown>) => { await f?.(); for (const size of ['wide', 'phone'] as const) wrong.push(...(await lookAt(p, size, n, dir)).wrong.filter((y) => !(n.startsWith('riding') && (y.includes('i.rh-at') || /sticks out sideways: span “\p{Lu}\S+ \p{Lu}\S+”$/u.test(y)))).map((y) => `${n}: ${y}`)); await p.setViewportSize({ width: 1366, height: 860 }); };
  await see('ride', async () => { await press(/^Routes & GPX/); await press(/^Challenges/); }); await see('choosing', () => press('Change route')); await p.keyboard.press('Escape'); await see('preview', () => press(/^3D preview/)); await press('Done'); await see('guide', () => press(/^Guided setup/)); await press('Skip guide');
  await see('watching', () => press(/^Watch live/)); await press('Back to ride'); await see('garage', async () => { await press('Garage'); await openAll(p); }); await see('rider', async () => { await press('Rider setup'); await openAll(p); }); await see('devices', async () => { await press('Devices'); await openAll(p); await press(/^Smart trainer/); await p.getByText(/^Pretend trainer/).first().waitFor(); }); await see('display', async () => { await press('Display'); await openAll(p); });
  await see('riding', async () => { await press('Ride'); await p.locator('dialog.rr-world').waitFor(); await p.waitForTimeout(6000); await wake(p); }); await see('riding, the map', async () => { await wake(p); await tapIn(p)('Toggle route map'); }); 
  // (a trainer that says nothing for a while and then does: the note's all there on the smallest phone, beside the map as well. All of it's timed and measured in the page: a slow machine took so long to
  // be told that it could speak again that the trainer had been let go, as it should be by then; and the note's only there for three seconds)
  await p.setViewportSize({ width: 320, height: 640 }); const [over, right, foot] = await p.evaluate(async () => {
    const told = () => [...document.querySelectorAll<HTMLElement>('.rh-pulse .rh-tx')].find((e) => e.textContent!.includes('Easing resistance') && e.checkVisibility()), until = async (is: () => unknown, ms: number) => { for (const end = performance.now() + ms; !is() && performance.now() < end;) await new Promise((ok) => setTimeout(ok, 40)); return is(); };
    for (let go = 0; go < 3; go++) {
      here.quiet = true; await until(() => document.querySelector('dialog.rr-world')!.textContent!.includes('Trainer data stale'), 8000); here.quiet = false;
      const e = await until(told, 6000) as HTMLElement | undefined; if (e) return [e.scrollWidth - e.clientWidth, Math.max(...[...e.children].map((y) => y.getBoundingClientRect().right)), document.querySelector('.al-hud .al-map')!.getBoundingClientRect().top - e.closest('.rh-pulse')!.getBoundingClientRect().bottom];
    }
    throw new Error(`a trainer that’s back wasn’t told of: ${document.querySelector('dialog.rr-world')!.textContent!.replace(/\s+/g, ' ').slice(0, 400)}`);
  });
  assert.ok(over! <= 0 && right! <= 320 && foot! >= 0, `cut off by ${over}px, as far as ${right}, and ${foot}px over the map’s button`); await p.setViewportSize({ width: 1366, height: 860 });
  await wake(p); await tapIn(p)(/^(Toggle route|Close) map$/); await see('paused', () => stop(x)); await see('finish', async () => { await press('Finish'); await openAll(p); }); await see('discard', () => press('Discard ride')); await x.close(); assert.deepEqual(wrong, []);
});
/** Every choice whose words don't fit in it, every word that's broken over two lines with no hyphen of its own, and whatever sticks out. */
const whole = (p: Page) => p.evaluate(() => {
  const top = [...document.querySelectorAll('dialog[open]')].at(-1)!, out: string[] = [], shown = (e: HTMLElement) => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 1, pen = document.createElement('canvas').getContext('2d')!;
  for (const e of top.querySelectorAll<HTMLElement>('select')) if (shown(e) && e.checkVisibility({ opacityProperty: true })) { const s = e as unknown as HTMLSelectElement & HTMLElement; const c = getComputedStyle(e), room = e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight), said = s.selectedOptions[0]?.text ?? ''; pen.font = c.font; const wide = pen.measureText(said).width; /* (as wide as all it's in, there's no more to be done for it: a browser never puts a choice on two lines) */ const by = e.closest('.rr-panel, .al-list, details')?.getBoundingClientRect(), all = by && e.getBoundingClientRect().width > by.width * .75; if (wide > room + 1 && !all) out.push(`“${said}” is cut off, ${Math.round(wide)} wide in ${Math.round(room)}`); }
  const walk = document.createTreeWalker(top, NodeFilter.SHOW_TEXT); for (let n = walk.nextNode(); n; n = walk.nextNode()) { const e = n.parentElement!; if (!shown(e) || e.closest('select, option, script, style, svg, .rh-sr, [aria-hidden=true]')) continue; for (const m of n.nodeValue!.matchAll(/[\p{L}\p{N}’]+/gu)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const lines = new Set([...r.getClientRects()].filter((y) => y.width > 1).map((y) => Math.round(y.top / 4))); if (lines.size > 1) out.push(`“${m[0]}” is broken, in “${n.nodeValue!.trim().slice(0, 40)}”`); } }
  const b = top.querySelector('.rr-body') ?? top; if (b.scrollWidth > b.clientWidth + 1) out.push(`it’s ${b.scrollWidth} wide in ${b.clientWidth}`); return out;
});
/** A picture of all of it, however long. */
const tall = async (p: Page, path: string) => { const size = p.viewportSize()!, h = await p.evaluate(() => { const b = [...document.querySelectorAll('dialog[open]')].at(-1)!.querySelector('.rr-body'); return (b?.scrollHeight ?? 0) + 400; }); await p.setViewportSize({ width: size.width, height: Math.min(Math.max(h, size.height), 12_000) }); await p.waitForTimeout(150); await p.screenshot({ path }); await p.setViewportSize(size); await p.waitForTimeout(100); };
test('with words at twice their size on a phone, each part of setting up has them all whole: no choice is cut off, and no word breaks in the middle', { timeout: 240_000 }, async () => {
  const x = await open('ours', { route: { id: 'riviera', dir: 1 } }, { width: 390, height: 844 }), { p } = x, press = pressIn(p), wrong: string[] = []; await p.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  const see = async (n: string, f: () => Promise<unknown>) => { await f(); await openAll(p); for (const width of [390, 320]) { await p.setViewportSize({ width, height: 844 }); await p.waitForTimeout(150); if (process.env.SHOTS) { await p.screenshot({ path: join(process.env.SHOTS, `astra-top-${n}-${width}.png`) }); await tall(p, join(process.env.SHOTS, `astra-big-${n}-${width}.png`)); } wrong.push(...(await whole(p)).map((y) => `${n}, ${width}: ${y}`)); } await p.setViewportSize({ width: 390, height: 844 }); };
  for (const part of ['Ride', 'Garage', 'Rider setup', 'Devices', 'Display']) await see(part, part === 'Ride' ? async () => {} : () => press(part));
  // (the map's buttons were white on a white strip by day)
  for (const colorScheme of ['light', 'dark'] as const) { await p.emulateMedia({ colorScheme }); const [ink, on] = await p.locator('.al-map-tools').evaluate((e) => [getComputedStyle(e.querySelector('button')!).color, getComputedStyle(e).backgroundColor]); assert.notEqual(ink, on, colorScheme); }
  await x.close(); assert.deepEqual([...new Set(wrong)], []);
});
test('on a phone the sheet of ride controls is as tall as what’s in it, and leaves the rider in view: it still opens out, and Riders has the room it needs', { timeout: 120_000 }, async () => {
  const x = await open('new', { route: { id: 'riviera', dir: 1 } }), { p } = x; await p.setViewportSize({ width: 390, height: 800 }); await setOff(x); const sheet = p.locator('.al-sheet.al-sheet-open'); if (!await sheet.count()) await tapIn(p)('Ride controls'); await sheet.waitFor();
  const is = () => p.evaluate(async () => { const e = document.querySelector('.al-sheet')!, b = e.querySelector('.al-sheet-body')!; /* (it knows how tall to be once it's been drawn, and a slow machine may not have drawn it for a second: so it's as it is when three pictures of it are alike) */ await new Promise((ok) => setTimeout(ok, 700)); for (let same = 0, was = -1, n = 0; same < 3 && n < 100; n++) { await new Promise(requestAnimationFrame); await Promise.all(e.getAnimations().map((y) => y.finished.catch(() => {}))); const h = e.getBoundingClientRect().height; same = h === was ? same + 1 : 0; was = h; } return { of: e.getBoundingClientRect().height / 800, foot: Math.round(e.getBoundingClientRect().bottom), hid: b.scrollHeight - b.clientHeight, snap: (e as HTMLElement).dataset.snap }; });
  const small = await is(); assert.ok(small.of > .12 && small.of < .35 && small.hid <= 1 && small.foot === 800, JSON.stringify(small));
  await tapIn(p)('Expand panel'); const full = await is(); assert.ok(full.snap === 'full' && full.of > .75, JSON.stringify(full)); await tapIn(p)('Shrink panel'); assert.ok(Math.abs((await is()).of - small.of) < .01);
  await tapIn(p)('Riders'); const riders = await is(); assert.ok(riders.of > small.of && (riders.hid <= 1 || riders.snap === 'full'), JSON.stringify(riders)); await tapIn(p)('Close panel'); await sheet.waitFor({ state: 'detached' }); await x.close();
});

/* ---- the way to it from Fitness ---- */
test('Astra’s only among the parts of Fitness while theirs is the older one', { timeout: 240_000 }, async () => {
  const app: Made = await made(), home = (is: string) => ({ home: is, since: null, kept: [], road: null, times: [], events: [] }), me = usual()['me.get'] as { has: object }, says = { 'fitness.get': { ...fitness, home: 'older', today: { ...fitness.today, day: TODAY } }, 'me.get': { ...me, has: { ...me.has, gen1: true } } };
  // (somebody on the way over, and anybody it isn't known for, still has the older one to go to)
  const all = ['/fitness', '/fitness?show=progress', '/fitness?show=routes', '/fitness/today'];
  for (const [astra, there, paths] of [[home('here'), false, all], [home('older'), true, all], [home('moving'), true, ['/fitness']], [no(503, 'busy'), true, ['/fitness']], [never, true, ['/fitness']]] as const) for (const phone of [false, true]) for (const path of paths) {
    const x = await fit(b, app, path, { ...says, 'astra.home': astra }, { phone }), named = `${path}, ${phone ? 'phone' : 'computer'}, ${JSON.stringify(astra)}`; if (phone) await x.p.getByRole('button', { name: 'Sections' }).click(); const parts = x.p.locator(phone ? '.i-title [role=menu]' : 'nav.i-parts');
    await parts.getByText('Progress', { exact: true }).first().waitFor(); await x.p.waitForTimeout(400); assert.equal(await parts.getByText('Astra', { exact: true }).count(), there ? 1 : 0, named); for (const n of ['Routes', 'All of Fitness']) assert.ok(await parts.getByText(n, { exact: true }).count() >= 1, `${n}: ${named}`);
    assert.deepEqual(x.errors, [], named); await x.close();
  }
});
