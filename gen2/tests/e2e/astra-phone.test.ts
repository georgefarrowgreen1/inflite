// A phone beside a ride: the real screen, in a browser of its own, talking to the real thing in the middle (services/live/src/pair.ts) with a pretend ride at the other end,
// whose moments are made by Astra's own engine. How it looks in every state, at each width, light and dark. SHOTS=<folder> keeps the photographs.
import { after, afterEach, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
import { build, type Plugin } from 'esbuild'; import type { Browser, Page, WebSocketRoute } from 'playwright';
import type { Actor } from '@inflite/contract'; import { tester } from '@inflite/server/testing.ts'; import type { Command, FromPhone, ToPhone, ToRide } from '@inflite/astra/rules/pair.js';
import { Pair, pairHandlers } from '../../services/live/src/pair.ts'; import { handlers } from '../../services/live/src/handlers.ts'; import type { Deps, Rooms } from '../../services/live/src/types.ts'; import { browser, world } from '../../services/live/test/stand.ts';
import { launch } from '../../tools/browser.mjs'; import { look, still } from '../../tools/shots.mjs'; import { styles } from '../../tools/styles.mjs'; import { astra } from '../../tools/astra.mjs';

const root = resolve(import.meta.dirname, '../..'), HOME = 'https://in.example', dir = mkdtempSync(join(tmpdir(), 'astra-phone-')), out = process.env.SHOTS ?? join(dir, 'shots'), pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const engine = async (f: string) => await import(pathToFileURL(`${root}/packages/astra/engine/${f}.js`).href) as Record<string, (...a: unknown[]) => unknown>, club = await engine('astra-club'), course = await engine('alpine-course');
let b: Browser, files: Map<string, Uint8Array>, html = '';
const facts: Plugin = { name: 'facts', setup(x) { x.onLoad({ filter: /packages[\\/]client[\\/]src[\\/]facts\.ts$/ }, async ({ path }) => { const f = await import(pathToFileURL(path).href) as Record<string, object>; return { loader: 'js', contents: Object.entries(f).map(([k, v]) => `export const ${k} = ${JSON.stringify(v)};`).join('\n') }; }); } };
/** What others are still making: Astra's front page, without which none of its screens are shown, and the phone's having the whole screen (router.ts). Once both are there this changes nothing. */
const ahead: Plugin = { name: 'ahead', setup(x) {
  x.onLoad({ filter: /screens[\\/]astra[\\/]home\.tsx$/ }, ({ path }) => { const s = readFileSync(path, 'utf8'); return { loader: 'tsx', contents: /\| null = null/.test(s) ? `import { Stack, Title } from '@inflite/ui'; export default () => <Stack><Title title="Astra" /></Stack>;` : s }; });
  x.onLoad({ filter: /app[\\/]src[\\/]router\.ts$/ }, ({ path }) => { const s = readFileSync(path, 'utf8'), one = "['phone', 'Second screen']", among = `${one}, ['mac'`; return { loader: 'ts', contents: s.includes(among) ? s.replace(among, "['mac'").replace("['garage', 'Garage']]", `['garage', 'Garage'], ${one}]`) : s }; });
} };
before(async () => {
  mkdirSync(out, { recursive: true }); const made = await astra({ out: join(dir, 'astra') }) as unknown as Record<string, unknown>, at = (made.files ?? made) as Record<string, unknown>;
  const [js, css] = await Promise.all([build({ absWorkingDir: root, stdin: { contents: `import * as data from './app/src/data.ts'; globalThis.st = { data }; await import('./app/src/main.tsx');`, resolveDir: root, loader: 'ts' }, bundle: true, splitting: true, format: 'esm', target: 'es2022', jsx: 'automatic', jsxImportSource: 'preact', define: { INFLITE_ALONE: '""', INFLITE_VERSION: '"0"', INFLITE_RADAR: '"/v/"', ASTRA_FILES: JSON.stringify(JSON.stringify(at)) }, outdir: '/a', write: false, plugins: [facts, ahead], external: ['/hive/*', '/chats/*', '/gen1/*'], logLevel: 'error' }), build({ stdin: styles() as never, bundle: true, write: false, logLevel: 'error' })]);
  files = new Map(js.outputFiles.map((f) => [f.path, f.contents])); html = `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>InFlite</title><style>${css.outputFiles[0]!.text}</style></head><body><div id="app"></div><script type="module" src="/a/stdin.js"></script></body></html>`; b = await launch();
}, { timeout: 180_000 });
after(async () => { await b?.close(); rmSync(dir, { recursive: true, force: true }); });

/* ---- the middle, and a ride ---- */
/** What's still going when a test ends, however it ends. */
const going = new Set<() => unknown>(); afterEach(async () => { for (const f of going) await f(); going.clear(); });
class Wire<S extends { t: string }> {
  closed: number | null = null; seat: unknown; to: (s: S) => void; ended: (n: number) => void; constructor(to: (s: S) => void, ended: (n: number) => void = () => {}) { this.to = to; this.ended = ended; }
  send(s: string) { if (this.closed !== null) throw new Error('closed'); this.to(JSON.parse(s) as S); } close(n = 1000) { this.closed = n; this.ended(n); } serializeAttachment(x: unknown) { this.seat = structuredClone(x); } deserializeAttachment() { return structuredClone(this.seat); }
}
async function middle() {
  const w = await world({ at: new Date().toISOString(), core: { 'astra.company': () => ({ name: 'Ada', with: [] }) } }), deps: Deps = { ...w.deps, now: Date.now }, store = new Map<string, unknown>(), lines: Wire<never>[] = [], timers = new Set<ReturnType<typeof setTimeout>>();
  const ctx = { getWebSockets: () => lines.filter((l) => l.closed === null), acceptWebSocket: (l: Wire<never>) => { lines.push(l); }, storage: { kv: { get: (k: string) => structuredClone(store.get(k)), put: (k: string, v: unknown) => { store.set(k, structuredClone(v)); }, delete: (k: string) => store.delete(k), list: ({ prefix = '' } = {}) => [...store].filter(([k]) => k.startsWith(prefix)).sort().map((x) => structuredClone(x)) }, setAlarm: async () => {}, deleteAlarm: async () => {}, deleteAll: async () => { store.clear(); } } };
  const me = new Pair(ctx as unknown as ConstructorParameters<typeof Pair>[0], w.env, deps, (ms, f) => { timers.add(setTimeout(f, ms)); });
  (w.env as { PAIR?: Rooms }).PAIR = { idFromName: (n) => n as unknown as DurableObjectId, get: () => ({ fetch: (r) => me.fetch(r) }) }; const t = tester('live', { ...handlers(deps), ...pairHandlers(deps) }, w.env);
  const line = { hear: (l: unknown, x: unknown) => me.hear(l as WebSocket, typeof x === 'string' ? x : JSON.stringify(x)), left: (l: Wire<never>, n: number) => { l.closed ??= n; return me.left(l as unknown as WebSocket, n); }, async sit<S extends ToRide | ToPhone>(as: 'ride' | 'phone', access: string, l: Wire<S>) { assert.equal(await me.sit(l as unknown as WebSocket, { as, account: 'acc_ada', access }), true); return l; } };
  going.add(() => { for (const x of timers) clearTimeout(x); }); return { w, t, line, lines, phone: { ...w.ada, access: 'ses_2' } as Actor, pushes: () => w.queue.flatMap(({ job }) => job.do === 'push' ? [job] : []) };
}
type Middle = Awaited<ReturnType<typeof middle>>;
const road = course.spawn as unknown as (name: string) => { edge: number; dir: 1 | -1; pick: number; s: number } & Record<string, unknown>;
/** Somebody riding, on another screen: a frame four times a second, and whatever's asked is done. */
async function ride(m: Middle, more: object = {}, seconds = 754) {
  const st = { ...road('free'), speed: 8.4, seconds, metres: 6120, climb: 84 }, done: Command[] = [], r = { st, more, done, does: true, moving: true, go: true, wire: null as unknown as Wire<ToRide>, show: () => m.line.hear(r.wire, { t: 'f', data: { ...club.rideScreen!(st, { pwr: 211, hr: 148, cad: 88 }, { mode: 'solo', turns: true }) as object, ...r.more } }), async end() { clearInterval(tick); await m.line.left(r.wire as Wire<never>, 1000); }, async lost() { clearInterval(tick); await m.line.left(r.wire as Wire<never>, 1006); } };
  r.wire = await m.line.sit<ToRide>('ride', 'ses_1', new Wire((x) => { if (x.t !== 'do') return; const { t: _, n, age: __, ...c } = x; done.push(c as Command); if (!r.does) return void queueMicrotask(() => m.line.hear(r.wire, { t: 'no', n })); if (c.kind === 'turn') st.pick = c.pick; if (c.kind === 'pause') r.go = false; if (c.kind === 'shift') r.more = { ...r.more, gear: c.gear + c.delta }; queueMicrotask(() => m.line.hear(r.wire, { t: 'did', n })); }));
  await r.show(); const tick = setInterval(() => { if (!r.go) return; if (r.moving) st.seconds += .25; void r.show(); }, 250); going.add(() => clearInterval(tick)); return r;
}
interface Seen { m: Middle; p: Page; errors: string[]; /** what this phone hears is held back until it's let go */ hold(on: boolean): void; cut(on: boolean): Promise<void>; asked: FromPhone[]; done(): Promise<void> }
const me = { account: 'acc_ada', name: 'Ada', role: 'member', email: null, zone: 'Europe/London', home: null, theme: 'auto', morning: null, pinned: [], units: null, quiet: null, off: [], ride: null, setup: { shut: true }, emailProved: false, has: { password: false, passkeys: 1, recovery: true, trusted: 0, gen1: false }, fresh: false, created: '2026-12-01T09:00:00Z', epoch: 1 };
/** Ada's phone, with the screen open. */
async function phone(m: Middle, { width = 390, height = 844, scale = 1 } = {}): Promise<Seen> {
  const c = await b.newContext({ viewport: { width, height }, hasTouch: true, locale: 'en-GB', timezoneId: 'Europe/London' }); going.add(() => c.close()); const errors: string[] = [], asked: FromPhone[] = []; let holding = false, cut = false, held: string[] = [], now: WebSocketRoute | null = null;
  const push = await browser('https://fcm.googleapis.com/fcm/send/ada');
  await c.addInitScript(({ sub, scale }) => {
    const g = globalThis as never as Record<string, unknown>; g.buzzed = []; g.asked = 0; g.lit = 0; g.dark = 0; Object.defineProperty(navigator, 'vibrate', { value: (x: unknown) => { (g.buzzed as unknown[]).push(x); return true; } });
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { g.lit = (g.lit as number) + 1; return { release: async () => { g.dark = (g.dark as number) + 1; } }; } } });
    let may = 'default', s: object | null = null; const raw = (x: string) => Uint8Array.from(atob(x.replace(/-/g, '+').replace(/_/g, '/')), (x) => x.charCodeAt(0)).buffer, mine = (key: ArrayBuffer) => ({ endpoint: sub.endpoint, options: { applicationServerKey: key }, getKey: (k: 'p256dh' | 'auth') => raw(sub.keys[k]), unsubscribe: async () => { s = null; } });
    Object.defineProperty(g, 'Notification', { value: class { static get permission() { return may; } static async requestPermission() { g.asked = (g.asked as number) + 1; return may = (g.answer as string) ?? 'granted'; } } }); g.PushManager ??= class {};
    Object.defineProperty(navigator, 'serviceWorker', { value: Object.assign(new EventTarget(), { controller: null, register: async () => ({}), ready: new Promise(() => {}), getRegistration: async () => ({ active: {}, pushManager: { getSubscription: async () => s, subscribe: async (o: { applicationServerKey: Uint8Array }) => (s = mine(o.applicationServerKey.buffer as ArrayBuffer)) } }) }) });
    if (scale !== 1) document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${scale * 100}%`; });
  }, { sub: push.sub, scale });
  const json = (status: number, x: unknown) => ({ status, contentType: 'application/json', body: JSON.stringify(x) });
  await c.route('**/*', async (r) => {
    const q = r.request(), u = new URL(q.url()); if (u.origin !== HOME) return r.abort(); const f = files.get(u.pathname); if (f) return r.fulfill({ contentType: 'text/javascript', body: Buffer.from(f) });
    if (/\.(js|css|webp|jpg|avif)$/.test(u.pathname) && !u.pathname.startsWith('/v2/')) { try { return await r.fulfill({ contentType: u.pathname.endsWith('.js') ? 'text/javascript' : undefined, body: readFileSync(join(dir, 'astra', u.pathname)) }); } catch { return r.fulfill({ status: 404 }); } }
    if (!u.pathname.startsWith('/v2/')) return r.fulfill({ contentType: 'text/html', body: html }); if (cut) return r.abort('connectionrefused');
    const real = ({ 'GET /v2/astra/next': 'astra.next', 'PUT /v2/astra/next': 'astra.next.send', 'GET /v2/push/key': 'push.key', 'PUT /v2/push': 'push.on', 'GET /v2/push': 'push.list' } as const)[`${q.method()} ${u.pathname}` as 'GET /v2/astra/next'];
    if (real) { const a = await m.t.call(m.phone, real, (q.postData() ? { body: q.postDataJSON() } : {}) as never); return r.fulfill(a.ok ? json(200, a.body) : json(409, { error: { ...a.error, request: 'r' } })); }
    const all: Record<string, unknown> = { '/v2/me': me, '/v2/spaces': { spaces: [] }, '/v2/connections': { connections: [] }, '/v2/astra': { home: 'here', since: null, kept: [], road: null, times: [], events: [] } }, a = all[u.pathname]; return r.fulfill(a ? json(200, a) : json(503, { error: { code: 'busy', message: 'Not just now.', request: 'r' } }));
  });
  await c.routeWebSocket('**/*', async (ws) => {
    if (!ws.url().includes('/v2/astra/pair')) return; if (cut) return void ws.close({ code: 4999 }); now = ws; const early: string[] = [];
    const l = new Wire<ToPhone>((x) => { const s = JSON.stringify(x); if (holding) held.push(s); else ws.send(s); }, (n) => { void ws.close({ code: n >= 3000 ? n : 4000 }); }); let ready = false;
    ws.onMessage((s) => { asked.push(JSON.parse(String(s)) as FromPhone); if (ready) void m.line.hear(l, String(s)); else early.push(String(s)); }); ws.onClose((n) => { void m.line.left(l as Wire<never>, n ?? 1000); });
    await m.line.sit<ToPhone>('phone', 'ses_2', l); ready = true; for (const s of early) await m.line.hear(l, s);
  });
  const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(`${HOME}/astra/phone`); await p.waitForFunction(() => (globalThis as never as { st?: { data: { state: { value: string } } } }).st?.data.state.value === 'in');
  return { m, p, errors, asked, hold(on) { holding = on; if (!on) { for (const s of held) now?.send(s); held = []; } }, async cut(on) { cut = on; if (on) await now?.close({ code: 4999 }); }, async done() { assert.deepEqual(errors, []); await c.close(); } };
}
const says = (p: Page, words: string | RegExp) => p.getByText(words).filter({ visible: true }).first().waitFor().catch(async () => assert.fail(`${words} isn’t there: ${(await p.locator('body').innerText()).slice(0, 900)}`)), button = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
const until = async (f: () => unknown, why: string) => { for (let i = 0; i < 160; i++) { if (await f()) return; await pause(50); } assert.fail(why); };
/** The page is put away, or taken out again, as a phone's lock does it. */
const away = (p: Page, on: boolean) => p.evaluate((on) => { Object.defineProperty(document, 'visibilityState', { value: on ? 'hidden' : 'visible', configurable: true }); Object.defineProperty(document, 'hidden', { value: on, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, on);

/* ---- what it does ---- */
test('it waits, the ride shows up by itself, and the phone turns it left', async () => {
  const s = await phone(await middle()), { p, m } = s; await says(p, 'Waiting for your ride.'); await says(p, 'Open Astra on your computer and it’ll show up here.');
  const r = await ride(m), ways = p.getByRole('group', { name: 'Which way next' }); await p.locator('.i-ride').waitFor(); await says(p, /211 watts/); await ways.waitFor();
  assert.deepEqual(await ways.getByRole('button').evaluateAll((all) => all.map((x) => x.querySelector('b')!.textContent)), ['Left onto Monte Fiamma', 'Left onto Opal Bay', 'Straight on, Alba Marina', 'Right onto Orchard hills']); assert.equal(await ways.getByRole('button', { pressed: true }).count(), 1);
  const left = ways.getByRole('button', { name: /^Left onto Monte Fiamma/ }); assert.match(await left.innerText(), /14 km, 199 m up/); assert.ok((await left.boundingBox())!.height >= 64); await left.click(); await says(p, 'Left onto Monte Fiamma. That’s set.');
  assert.deepEqual(r.done, [{ kind: 'turn', edge: r.st.edge, dir: r.st.dir, pick: 3 }]); await until(() => left.getAttribute('aria-pressed').then((x) => x === 'true'), 'and it’s the one that’s chosen'); assert.equal(await p.evaluate(() => (globalThis as never as { lit: number }).lit), 1, 'it keeps the screen awake');
  await r.end(); await s.done();
});
test('a junction that’s gone by is refused, in words, and so is what the ride couldn’t do', async () => {
  const s = await phone(await middle()), { p, m } = s, r = await ride(m), way = p.getByRole('button', { name: /onto Orchard hills/ }); await way.waitFor(); await until(() => way.isEnabled(), 'it can be pressed');
  s.hold(true); r.st.edge = 2; r.st.pick = 0; await pause(400); await way.click(); s.hold(false); await says(p, 'You’ve passed that junction.'); assert.deepEqual(r.done, []);
  r.does = false; const lap = button(p, 'Lap'); await until(() => lap.isEnabled(), 'Lap can be pressed'); await lap.click(); await says(p, /couldn’t/); await r.end(); await s.done();
});
test('lap, pause, gears and the things to say', async () => {
  const s = await phone(await middle()), { p, m } = s, r = await ride(m, { shifting: true, gear: 9, social: true }); await button(p, 'Lap').click(); await says(p, /^Lap 1: /);
  await button(p, 'Harder gear').click(); await until(() => (r.more as { gear: number }).gear === 10, 'it shifts'); await p.locator('.i-ride-foot').getByText('10', { exact: true }).waitFor(); await button(p, 'Easier gear').click(); await until(() => (r.more as { gear: number }).gear === 9, 'and back');
  const speak = button(p, 'Say something'); await until(() => speak.isEnabled(), 'it can be pressed'); await speak.click(); await p.getByRole('dialog', { name: 'Say something' }).getByRole('button', { name: 'Regroup' }).click(); await says(p, 'Said: Regroup');
  const stop = button(p, 'Pause'); await until(() => stop.isEnabled(), 'it can be pressed'); await stop.click(); await says(p, 'Paused. Carry on from the screen you’re riding on.'); assert.equal(await stop.isDisabled(), true); assert.deepEqual(r.done.map((c) => c.kind), ['lap', 'shift', 'shift', 'regroup', 'pause']);
  await pause(3500); await says(p, 'Paused. Carry on from the screen you’re riding on.'); r.go = true; await until(() => stop.isEnabled(), 'and it goes on by itself'); assert.equal(await p.getByText('Paused. Carry on').count(), 0); await r.end(); await s.done();
});
test('by keyboard, whatever was pressed can be pressed again', async () => {
  const s = await phone(await middle()), { p, m } = s, r = await ride(m, { shifting: true, gear: 10 }), up = button(p, 'Harder gear'), gear = () => (r.more as { gear: number }).gear, here = () => up.evaluate((x) => x === document.activeElement); await until(() => up.isEnabled(), 'it can be pressed'); await up.focus();
  await p.keyboard.press('Enter'); await until(() => gear() === 11, 'it shifts'); await until(async () => await up.isEnabled() && await here() && await p.locator('.i-ride-foot').getByText('11', { exact: true }).count(), 'and the cursor’s still on it'); await p.keyboard.press('Enter'); await until(() => gear() === 12, 'so it shifts again'); await pause(600); assert.equal(await up.isDisabled(), true, 'there’s no gear after the last');
  await r.end(); await s.done();
});
test('a ride that’s stopped from here is said to be, once its own screen has let go', async () => {
  const s = await phone(await middle()), { p, m } = s, r = await ride(m), stop = button(p, 'Pause'); await until(() => stop.isEnabled(), 'it can be pressed'); await stop.click(); await says(p, 'Paused. Carry on from the screen you’re riding on.'); await r.end(); await says(p, 'You paused your ride.'); assert.equal(await p.getByText('Your ride’s ended').count(), 0);
  const on = await ride(m, {}, r.st.seconds); await p.locator('.i-ride').waitFor(); await until(() => stop.isEnabled(), 'and carried on, it’s here again'); await on.end(); await says(p, /Your ride’s ended/); await s.done();
});
test('gears and things to say are only there when they can be used', async () => {
  const s = await phone(await middle()), { p, m } = s, r = await ride(m, { gear: 9 }); await says(p, /211 watts/); assert.deepEqual([await button(p, 'Harder gear').count(), await button(p, 'Say something').count()], [0, 0]); await p.getByText('Gear 9').first().waitFor({ state: 'attached' }); await r.end(); await s.done();
});
test('one that goes quiet says so, and one that’s gone says that; then it’s there again by itself', async () => {
  const s = await phone(await middle()), { p, m } = s, r = await ride(m); await says(p, /211 watts/); r.go = false; await says(p, 'Catching up…'); assert.equal(await button(p, 'Lap').isDisabled(), true); assert.equal(await button(p, 'Pause').isDisabled(), true); assert.equal(await p.locator('.i-ride').getAttribute('data-late'), 'true');
  r.go = true; await until(() => button(p, 'Lap').isEnabled(), 'it caught up'); await button(p, 'Lap').click(); await says(p, /^Lap 1: /); await r.end(); await says(p, 'Your ride’s ended, or lost its connection.'); const again = await ride(m, {}, r.st.seconds); await p.locator('.i-ride').waitFor(); await until(() => button(p, 'Lap').isEnabled(), 'it’s back'); await button(p, 'Lap').click(); await says(p, /^Lap 2: /); await again.lost(); await p.waitForTimeout(9500); await p.getByText('Your ride’s ended, or lost its connection.').waitFor({ timeout: 6000 }); await s.done();
});
test('with its screen locked it tells them, once they’ve asked for that and not before', async () => {
  const s = await phone(await middle()), { p, m } = s, asked = () => p.evaluate(() => (globalThis as never as { asked: number }).asked), tell = p.getByRole('switch', { name: 'Tell me when this phone’s locked' }); await tell.waitFor(); await until(() => tell.isEnabled(), 'it’s known how notices stand'); assert.equal(await asked(), 0);
  const alert = { id: 'junction:9', kind: 'junction', title: 'Junction in 250 m', body: 'Left Monte Fiamma\nStraight Alba Marina' }, r = await ride(m); await p.locator('.i-ride').waitFor(); await away(p, true); await until(() => m.lines.filter((l) => l.closed === null).length === 1, 'put away with it off, it lets go'); r.more = { alert }; await pause(600); assert.equal(m.pushes().length, 0); r.more = {}; await away(p, false); await until(() => button(p, 'Lap').isEnabled(), 'it’s back');
  await button(p, 'This phone').click(); const sheet = p.getByRole('dialog', { name: 'This phone' }), on = sheet.getByRole('switch', { name: 'Tell me when this phone’s locked' }); await on.click(); await says(p, 'Climbs and junctions come as notifications while you ride.'); assert.equal(await on.isChecked(), true); assert.equal(await asked(), 1);
  await away(p, true); await until(() => s.asked.some((x) => x.t === 'away' && x.on), 'it says it’s away'); r.more = { alert: { ...alert, id: 'junction:10' } }; await until(() => m.pushes().length === 1, 'and there’s a notice'); assert.match(JSON.stringify(m.pushes()[0]), /Junction in 250 m/); assert.equal(await p.evaluate(() => (globalThis as never as { dark: number }).dark) >= 1, true, 'it lets the screen go dark');
  await away(p, false); await until(() => { const l = s.asked.filter((x) => x.t === 'away').at(-1); return l?.t === 'away' && !l.on; }, 'and it’s looking again'); await r.end(); await s.done();
});
test('notices that were turned down before say how to have them', async () => {
  const s = await phone(await middle()), { p } = s; await p.evaluate(() => { (globalThis as never as { answer: string }).answer = 'denied'; }); const tell = p.getByRole('switch', { name: 'Tell me when this phone’s locked' }); await until(() => tell.isEnabled(), 'ready'); await tell.click(); await says(p, /Turned off in this browser’s settings/); assert.equal(await tell.count(), 0); await s.done();
});
test('a route’s sent to the ride, and one that’s waiting already isn’t put out without asking', async () => {
  const s = await phone(await middle()), { p, m } = s, send = () => p.getByRole('button', { name: 'Send a route to your ride' }).click(), sheet = p.getByRole('dialog', { name: 'Send a route to your ride' }); await send(); await sheet.getByRole('button', { name: 'Lake Alba' }).click(); await says(p, 'Sent. It’s waiting on your other screens for 10 minutes.');
  const next = async () => ((await m.t.ok(m.phone, 'astra.next')) as { next: { route: string } | null }).next?.route; assert.equal(await next(), 'lake'); await sheet.getByRole('button', { name: 'Done' }).click(); await send(); await sheet.getByRole('button', { name: 'Neon circuit' }).click(); await says(p, 'Another route’s waiting already. Send this one instead?'); assert.equal(await next(), 'lake');
  await sheet.getByRole('button', { name: 'Send Neon circuit' }).click(); await says(p, 'Sent. It’s waiting on your other screens for 10 minutes.'); assert.equal(await next(), 'skyline'); await s.done();
});
test('it buzzes before a junction, once each time, unless that’s turned off', async () => {
  const s = await phone(await middle()), { p, m } = s, r = await ride(m, { remaining: 400 }), buzzed = () => p.evaluate(() => (globalThis as never as { buzzed: unknown[] }).buzzed); await says(p, 'Next junction in 400 m'); assert.deepEqual(await buzzed(), []); r.more = { remaining: 140 }; await until(async () => (await buzzed()).length === 1, 'it buzzes'); await pause(700); assert.equal((await buzzed()).length, 1);
  await button(p, 'This phone').click(); await p.getByRole('switch', { name: 'Buzz before a junction' }).click(); r.more = { remaining: 30 }; await pause(900); assert.equal((await buzzed()).length, 1); await r.end(); await s.done();
});
test('without a connection it says the ride goes on, and it’s back by itself', async () => {
  const s = await phone(await middle()), { p, m } = s, r = await ride(m); await says(p, /211 watts/); await s.cut(true); await says(p, 'Catching up…'); await p.getByText(/InFlite can’t be reached|You’re offline/).waitFor({ timeout: 20_000 }); await says(p, /Your ride goes on without this phone/); await s.cut(false); await p.locator('.i-ride').waitFor({ timeout: 20_000 }); await until(() => button(p, 'Lap').isEnabled(), 'and works'); await r.end(); await s.done();
});
test('one that was let go for others can be used again, and one that’s signed out can’t', async () => {
  const s = await phone(await middle()), { p, m } = s, r = await ride(m); await says(p, /211 watts/); const mine = () => m.lines.filter((l) => l.closed === null && (l.seat as { as: string }).as === 'phone'); mine()[0]!.send(JSON.stringify({ t: 'bye', why: 'many' })); mine()[0]!.close(4000);
  await says(p, 'This phone was let go'); await pause(1500); assert.equal(mine().length, 0, 'it doesn’t take it back by itself'); await p.evaluate(() => { dispatchEvent(new Event('offline')); }); await pause(200); await p.evaluate(() => { dispatchEvent(new Event('online')); }); await pause(500); assert.equal(mine().length, 0, 'nor when its connection comes back'); await button(p, 'Use this one').click(); await p.locator('.i-ride').waitFor(); await until(() => button(p, 'Lap').isEnabled(), 'it works');
  mine()[0]!.send(JSON.stringify({ t: 'bye', why: 'signed-out' })); mine()[0]!.close(4001); await says(p, 'You’re signed out'); await r.end(); await s.done();
});
test('whatever it’s given from the ride, its roads are what the screen expects of them', async () => {
  const side = await engine('phone') as unknown as import('../../app/src/screens/astra/phone-say.ts').PhoneSide, f = club.rideScreen!({ ...road('free'), speed: 8, seconds: 1, metres: 1 }, { pwr: 200 }, { mode: 'solo', turns: true }) as never, j = side.junction(f)!;
  assert.deepEqual([j.kind, j.open, j.ways.map((w) => w.hint)], ['turn', true, ['Left', 'Left', 'Straight', 'Right']]); assert.equal(side.heights(f).length, 41); assert.equal(typeof side.roadName(f), 'string'); assert.ok(side.routes.length > 30 && side.routes.every((r) => r.name && r.kind)); assert.equal(side.routeName('lake'), 'Lake Alba'); assert.equal(side.routeName('nowhere'), null);
  const earth = side.junction({ ...f as object, edge: 24, turns: true, earth: { id: 0, pick: 1, distance: 300, angles: [.6, -.7], options: [{ length: 900, gain: 12, grade: 4 }, { length: 1200, gain: 40, grade: 7 }] } } as never)!; assert.deepEqual([earth.kind, earth.open, earth.ways.map((w) => w.pick)], ['earth', false, [1, 0]]); assert.equal(side.junction({ ...f as object, turns: false } as never), null); assert.equal(side.lapOf(f), null); assert.deepEqual(side.lapOf({ ...f as object, metres: 800, pack: { mode: 'track', count: 1, wheels: [] } } as never)!.lap > 1, true);
});

/* ---- how it looks ---- */
const CUE = { kind: 'work', secs: 480, target: 235, left: 252, step: 4, total: 9, unit: 'W', scale: 100, cad: [85, 95], next: { kind: 'rest', secs: 120, target: 130 } }, PACK = { mode: 'race', count: 5, place: 2, left: 8400, wheels: [{ gap: 14, speed: 9 }, { gap: -32, speed: 8 }] };
const HILL = Array.from({ length: 41 }, (_, i) => [Math.sin(i / 7) * 60, i * 24, i * i * .045]);
test('how it looks, in every state', { timeout: 500_000 }, async () => {
  const only = process.env.PART, wrong: string[] = [], shot = async (p: Page, name: string) => { wrong.push(...(await look(p, `phone-${name}`, out)).map((x: string) => `${name}: ${x}`)); }, want = (n: string) => !only || n === only;
  if (want('waiting')) { const s = await phone(await middle()); await says(s.p, 'Waiting for your ride.'); await shot(s.p, 'waiting'); await s.done(); }
  if (want('send')) { const s = await phone(await middle()); await s.p.getByRole('button', { name: 'Send a route to your ride' }).click(); await says(s.p, 'Lake Alba'); await shot(s.p, 'send'); await s.done(); }
  const states: Record<string, object> = { riding: {}, everything: { cue: CUE, pack: PACK, shifting: true, gear: 9, social: true, ahead: HILL }, step: { cue: CUE, turns: false, ahead: HILL, pacing: { remaining: 640, gap: -4 } }, own: { edge: 24, turns: false, ahead: HILL }, home: { homeGuide: { minutes: 40, budget: 45, options: [{ pick: 0, minutes: 24 }, { pick: 1, minutes: 38 }, { pick: 2, minutes: 31 }, { pick: 3, minutes: 71 }] } }, bare: { pwr: undefined, hr: undefined, cad: undefined } };
  for (const [name, more] of Object.entries(states)) if (want(name)) { const s = await phone(await middle()), r = await ride(s.m, more); await s.p.locator('.i-ride-climb').waitFor(); await shot(s.p, name); await r.end(); await s.done(); }
  if (want('map')) { const s = await phone(await middle()), r = await ride(s.m); await button(s.p, 'Page 2 of 2').last().click(); await s.p.waitForTimeout(700); await shot(s.p, 'map'); await button(s.p, 'All of it').click(); await shot(s.p, 'map-all'); await r.end(); await s.done(); }
  if (want('late')) { const s = await phone(await middle()), r = await ride(s.m); await s.p.locator('.i-ride-climb').waitFor(); await button(s.p, 'Pause').click(); await says(s.p, /^Paused\. Carry on/); await shot(s.p, 'paused'); await button(s.p, 'This phone').click(); await shot(s.p, 'settings'); await r.end(); await s.done(); }
  if (want('gone')) { const s = await phone(await middle()), r = await ride(s.m); await says(s.p, /211 watts/); await r.end(); await says(s.p, /Your ride’s ended/); await shot(s.p, 'gone'); await s.done(); }
  assert.deepEqual(wrong, []);
});
test('every road to choose can be pressed without looking for it, on a phone and larger', async () => {
  for (const [name, size, more] of [['a phone', { width: 390, height: 844 }, {}], ['a phone with an interval and gears', { width: 390, height: 844 }, { cue: CUE, shifting: true, gear: 9, social: true }], ['a tablet', { width: 820, height: 1180 }, {}], ['a tablet on its side', { width: 1180, height: 820 }, { cue: CUE }]] as const) {
    const s = await phone(await middle(), size), r = await ride(s.m, more); await s.p.locator('.i-ways').waitFor(); await still(s.p); const foot = (await s.p.locator('.i-ride-foot').boundingBox())!;
    for (const w of await s.p.locator('.i-ways button').all()) { const x = (await w.boundingBox())!; assert.ok(x.height >= 64 && x.width >= 100 && x.y >= 0 && x.y + x.height <= foot.y + 1, `${name}: ${await w.innerText()}: ${JSON.stringify([x, foot])}`); } assert.ok(foot.y + foot.height <= size.height, name); await r.end(); await s.done();
  }
});
test('on its side, on a small phone and with large words nothing’s cut off', async () => {
  for (const [name, size] of Object.entries({ side: { width: 844, height: 390 }, small: { width: 320, height: 568 }, words: { width: 390, height: 844, scale: 1.6 } })) {
    const s = await phone(await middle(), size), r = await ride(s.m, { shifting: true, gear: 9, social: true }); await s.p.locator('.i-ways').waitFor(); await still(s.p);
    assert.equal(await s.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, `${name}: it’s no wider than the screen`); const pause = (await button(s.p, 'Pause').boundingBox())!; assert.ok(pause.y + pause.height <= size.height && pause.height >= 60, `${name}: Pause can be reached`);
    await s.p.locator('.i-ways button').last().scrollIntoViewIfNeeded(); const last = (await s.p.locator('.i-ways button').last().boundingBox())!, foot = (await s.p.locator('.i-ride-foot').boundingBox())!; assert.ok(last.y + 24 <= foot.y, `${name}: every road can be reached`); await r.end(); await s.done();
  }
});
