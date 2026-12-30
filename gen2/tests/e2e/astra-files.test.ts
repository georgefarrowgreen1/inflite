// Astra as it's sent: its own files, made by tools/astra.mjs, under the front door's own policy and the app's own service worker, in a real browser with the pretend host. How it looks either
// side of a ride, at three sizes; and that once it's been opened it opens again with nothing there to ask. With the app round it, that's astra-offline.test.ts.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { createServer, type Server } from 'node:http'; import { mkdtempSync, readFileSync, rmSync } from 'node:fs'; import type { AddressInfo } from 'node:net'; import { tmpdir } from 'node:os'; import { join, resolve } from 'node:path';
import { build } from 'esbuild'; import type { Browser, Page } from 'playwright'; import { astra } from '../../tools/astra.mjs'; import { launch } from '../../tools/browser.mjs'; import { look } from '../../tools/shots.mjs'; import { styles } from '../../tools/styles.mjs';
import { pagePolicy, policyOf } from '../../services/web/src/headers.ts'; import type { Handle, Options, openAstra } from '@inflite/astra'; import type { PretendHost } from '../../packages/astra/test/pretend.js';
type Files = Awaited<ReturnType<typeof astra>>; type There = typeof globalThis & { host: PretendHost; astra: { openAstra: typeof openAstra; BUILD: string }; ride: Handle }; declare const here: There;
const root = resolve(import.meta.dirname, '../..'), tmp = mkdtempSync(join(tmpdir(), 'astra-files-')), out = process.env.SHOTS ?? join(tmp, 'shots'), wrong: string[] = []; let b: Browser, server: Server, at: string, files: Files, up = true; const asked: string[] = [];
before(async () => {
  files = await astra({ out: tmp }); const pretend = await build({ entryPoints: [join(root, 'packages/astra/test/pretend.js')], bundle: true, format: 'esm', write: false }), ui = await build({ stdin: styles(), bundle: true, write: false, logLevel: 'error' });
  const sw = readFileSync(join(root, 'app/public/sw.js'), 'utf8').replace("'__VERSION__'", '"one"').replace('__CHAT__', '/chat.js').replace("'__APP__'", '"InFlite"').replace("'__FIRST__'", '/^(inflite-shell-set-|today-app-|roof-)/').replace('__FILES__', JSON.stringify(['/', '/pretend.js', '/ui.css']));
  const own = new Map<string, string | Uint8Array>([['/', '<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Astra</title><link rel="stylesheet" href="/ui.css"><body>'], ['/pretend.js', pretend.outputFiles[0]!.text], ['/ui.css', ui.outputFiles[0]!.text], ['/sw.js', sw], ['/chat.js', '/* what reads a chat’s notice: none comes here */']]);
  server = createServer((q, r) => {
    const path = new URL(q.url!, at).pathname; asked.push(path); if (!up) { r.destroy(); return; } const f = own.get(path) ?? (files.all.includes(path) ? readFileSync(join(tmp, path)) : null); if (!f) { if (path !== '/favicon.ico') wrong.push(`asked for ${path}`); r.writeHead(404).end(); return; }
    r.writeHead(200, { 'content-type': { js: 'text/javascript', css: 'text/css', webp: 'image/webp' }[path.split('.').at(-1)!] ?? 'text/html', 'content-security-policy': policyOf(path) ?? pagePolicy(at, { scripts: [], styles: [] }), 'x-content-type-options': 'nosniff' }).end(f);
  }).listen(0, '127.0.0.1'); await new Promise((ok) => server.once('listening', ok)); at = `http://localhost:${(server.address() as AddressInfo).port}`; b = await launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
}, { timeout: 120_000 });
after(async () => { await b?.close(); server?.closeAllConnections(); server?.close(); rmSync(tmp, { recursive: true, force: true }); });

/** The page with a pretend host in it, as someone's own device: it asks for less movement, so that a photograph is of what stays. */
async function page(): Promise<Page> {
  const p = await (await b.newContext({ viewport: { width: 1366, height: 860 }, locale: 'en-GB', timezoneId: 'Europe/London', reducedMotion: 'reduce', colorScheme: 'light' })).newPage(); p.setDefaultTimeout(20_000); p.on('pageerror', (e) => wrong.push(e.stack ?? e.message)); p.on('console', (m) => { if (/Content Security Policy|MIME/.test(m.text())) wrong.push(m.text()); }); await p.goto(at); return p;
}
const ready = (p: Page) => p.evaluate(async (files) => { const g = globalThis as There & { here: There }, { pretendHost } = await import('/pretend.js' as string) as { pretendHost: typeof import('../../packages/astra/test/pretend.js').pretendHost }; g.here = g; g.astra = await import(files.entry); g.host = pretendHost({ files }); return g.astra.BUILD; }, files);
const open = (p: Page, o: Options = {}) => p.evaluate(async (o) => { here.ride = await here.astra.openAstra(here.host as never, o); return here.ride.phase(); }, o), press = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: true }).last().click();
const tab = (p: Page, name: string) => p.getByRole('group', { name: 'Ride settings' }).getByRole('button', { name, exact: true }).click(), riding = (p: Page) => p.waitForFunction(() => here.ride.phase() === 'recording', null, { timeout: 60_000 });
/** What isn't InFlite's: a size or a font that isn't one of its own, a button that's lime and shouldn't be, or a screen that's light over the road or dark on either side of a ride (these devices are light). */
const odd = (p: Page) => p.evaluate(() => {
  const all = new Set<string>(), sizes = ['13px', '14px', '15px', '17px', '21px', '27px', '40px'], top = [...document.querySelectorAll('dialog[open]')].at(-1)!, seen = (e: Element) => e.checkVisibility({ visibilityProperty: true }), names = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  while (names.nextNode()) { const e = names.currentNode.parentElement!, text = names.currentNode.textContent!.trim(); if (!text || !seen(e) || e.closest('svg, canvas, option')) continue; const s = getComputedStyle(e); if (!sizes.includes(s.fontSize)) all.add(`${s.fontSize}: ${e.className || e.parentElement!.className} “${text.slice(0, 24)}”`); if (!s.fontFamily.startsWith('Inter')) all.add(`${s.fontFamily}: “${text.slice(0, 24)}”`); }
  for (const e of top.querySelectorAll('select, input:not([type=range], [type=checkbox])')) if (seen(e) && parseFloat(getComputedStyle(e).fontSize) < 16) all.add(`a field an iPhone would zoom in to: ${(e as HTMLInputElement).labels?.[0]?.textContent}`);
  const lime = [...top.querySelectorAll('button')].filter((e) => seen(e) && getComputedStyle(e).backgroundColor === 'rgb(176, 229, 47)').length; if (lime > 1) all.add(`${lime} lime buttons`); const dark = getComputedStyle(top).colorScheme === 'dark', side = !!top.closest('.as-studio, .as-route-browser'); if (dark === side) all.add(dark ? 'dark, on a device that’s light' : 'light'); return [...all];
});
/** (the engine has a header in each of its dialogs, one over another: that's its own markup) */
const fine = async (p: Page, name: string) => { for (const [size, width, height] of [['wide', 1366, 860], ['phone', 390, 844], ['the smallest', 320, 568]] as const) { await p.setViewportSize({ width, height }); await p.waitForTimeout(200); assert.deepEqual(await odd(p), [], `${name}, ${size}`); } assert.deepEqual((await look(p, `astra-${name}`, out) as string[]).filter((x) => !x.includes('landmark-')), []); };

test('setup is InFlite’s: its font, its sizes, solid, light or dark as the device is, and one lime button', { timeout: 300_000 }, async () => {
  const p = await page(); assert.ok(files.entry.endsWith(`-${await ready(p)}.js`), 'the engine is the one that was asked for'); assert.equal(await open(p, { route: { id: 'lake', dir: 1 } }), 'setup'); await fine(p, 'ride');
  const ride = p.locator('.rr-foot').getByRole('button', { name: 'Ride' }); assert.deepEqual(await ride.evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e).backgroundImage]), ['rgb(176, 229, 47)', 'none']); assert.deepEqual(await p.locator('.as-basics').first().evaluate((e) => { const s = getComputedStyle(e); return [s.backgroundColor, s.backdropFilter]; }), ['rgb(255, 255, 255)', 'none']);
  await p.keyboard.press('Tab'); assert.deepEqual(await p.evaluate(() => { const s = getComputedStyle(document.activeElement!); return [s.outlineColor, s.outlineWidth]; }), ['rgb(90, 139, 255)', '3px']);
  // (what marks the chosen part is placed in its row, which on a screen this short nothing else would hold it to)
  await p.setViewportSize({ width: 844, height: 390 }); assert.match(await p.locator('.as-nav').evaluate((e) => getComputedStyle(e).contain), /layout/); assert.deepEqual(await odd(p), []);
  await tab(p, 'Garage'); await fine(p, 'garage'); await tab(p, 'Devices'); await fine(p, 'devices'); await tab(p, 'Display'); await fine(p, 'display'); await tab(p, 'Ride'); await press(p, /^Challenges & tours/); await press(p, 'Career'); await fine(p, 'career');
  await press(p, 'Change route'); await fine(p, 'routes'); await press(p, 'Plan by time'); await fine(p, 'by-time'); await p.evaluate(() => here.ride.leave()); assert.deepEqual(wrong.splice(0), []); await p.context().close();
});
test('on a phone the map’s closed until it’s opened, and is the Ride part’s alone: each of the others opens at what it’s for', { timeout: 120_000 }, async () => {
  const p = await page(); await ready(p); await open(p, { route: { id: 'lake', dir: 1 } }); const road = p.locator('.al-course'), map = p.locator('.al-atlas'), under = () => p.evaluate(() => { const nav = document.querySelector('.as-nav')!.getBoundingClientRect().bottom, first = [...document.querySelectorAll('.al-course, .al-equipment > :not([hidden])')].find((e) => e.checkVisibility())!; return Math.round(first.getBoundingClientRect().top - nav); });
  const seen = async (width: number, name: string) => { if (width === 390 && process.env.SHOTS) await p.screenshot({ path: join(out, `tab-${name}.png`) }); };
  for (const [width, height] of [[390, 844], [320, 568], [768, 1024]] as const) {
    await p.setViewportSize({ width, height }); await tab(p, 'Ride'); const at = `${width} by ${height}`; assert.equal(await road.isVisible(), true, at); assert.equal(await map.isVisible(), false, `${at}: closed to begin with`); await seen(width, 'Ride'); await press(p, 'Explore route map'); await map.waitFor(); const tall = (await map.boundingBox())!.height; assert.ok(tall <= Math.max(200, height * .34), `${at}: the map is ${tall}px tall`); await seen(width, 'Map');
    for (const name of ['Garage', 'Devices', 'Display']) { await tab(p, name); assert.equal(await road.isVisible(), false, `${name}, ${at}`); const far = await under(); assert.ok(far >= 0 && far < 40, `${name}, ${at}: it begins ${far}px down`); await seen(width, name); }
    // (open or closed as they left it)
    await tab(p, 'Ride'); assert.equal(await map.isVisible(), true, at); await press(p, 'Hide map');
  }
  // (with room for two columns it's beside them)
  await p.setViewportSize({ width: 1366, height: 860 }); await tab(p, 'Ride'); assert.equal(await map.isVisible(), true); assert.deepEqual(wrong.splice(0), []); await p.context().close();
});
test('with words twice the size, setting up on a phone has them all twice the size and whole, and the road’s name is over the dark of its picture', { timeout: 120_000 }, async () => {
  const p = await page(); await ready(p); await open(p); await p.setViewportSize({ width: 320, height: 640 }); const said: string[] = [];
  const sizes = () => p.evaluate(() => [...document.querySelectorAll('dialog.rr *')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && !e.closest('[aria-hidden="true"], option') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())).map((e) => parseFloat(getComputedStyle(e).fontSize))), letters = (size: string) => p.evaluate((x) => { document.documentElement.style.fontSize = x; }, size);
  for (const at of ['Ride', 'Garage', 'Devices', 'Display']) {
    await letters(''); await tab(p, at); await p.evaluate(() => { for (const d of document.querySelectorAll('dialog.rr details')) (d as HTMLDetailsElement).open = true; }); let was = await sizes(); await letters('200%'); let now = await sizes();
    // (what was still on its way as they were counted is there the next time: they're the same words, or there's nothing to hold them against)
    for (let i = 0; i < 10 && now.length !== was.length; i++) { await letters(''); await p.waitForTimeout(300); was = await sizes(); await letters('200%'); now = await sizes(); }
    const small = now.filter((x, i) => x < was[i]! * 1.7).length; if (now.length !== was.length || small) said.push(`${at}: ${small} of ${was.length} are no bigger`);
    said.push(...await p.evaluate((at) => {
      const wrong: string[] = [], words = (e: Element) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
      for (const e of document.querySelectorAll('.as-nav button, .ag-views button, .ag-builds strong')) if (e.checkVisibility()) { const w = words(e), b = e.closest('button')!.getBoundingClientRect(); if (w.left < b.left - 1 || w.right > b.right + 1) wrong.push(`${at}: ${e.textContent} runs out of its own button`); }
      const row = document.querySelector('.as-route-row > span')!, r = document.createRange(); if (row.checkVisibility()) { r.selectNode(row.firstChild!); if (r.getClientRects().length !== 1) wrong.push(`${at}: the route’s row is on ${r.getClientRects().length} lines`); }
      const loud = document.querySelector('.al-volume input')!; if (loud.checkVisibility() && loud.clientWidth < 100) wrong.push(`${at}: the volume is ${loud.clientWidth}px long`);
      // (what's dark behind the words goes as far up as they do, whatever their size, and is under what's pressed)
      const tour = document.querySelector('.al-course > .al-tour')!, cover = getComputedStyle(tour.querySelector('.as-place')!, '::before'), dark = Number(/([\d.]+)px, rgb/.exec(cover.backgroundImage)?.[1]) + parseFloat(cover.top); if (!(dark <= 0) || !cover.backgroundImage.startsWith('linear-gradient')) wrong.push(`${at}: the dark begins ${dark}px below the top of the words`);
      if (![...tour.querySelectorAll(':scope > button')].filter((e) => e.checkVisibility()).every((e) => Number(getComputedStyle(e).zIndex) > 0)) wrong.push(`${at}: the map’s button is under the dark`); return wrong; }, at));
  }
  assert.deepEqual([...said, ...wrong.splice(0)], []); await p.context().close();
});
test('an event, a course’s times and a race’s finish are InFlite’s too, and every result can be read', { timeout: 300_000 }, async () => {
  const p = await page(); await ready(p); await p.evaluate(() => {
    const row = (account: string, name: string, team: number, finish: number | null) => ({ account, name, me: account === 'maya', team, metres: 21_800, finish, sensor: true, ruling: null });
    here.host.net.ask = (async (op: string) => op === 'results' ? { now: Date.now(), plan: 'Hold the wheel', rows: [row('maya', 'Maya', 1, null), row('tom', 'Tom', 2, 1_801_000), row('ada', 'Ada', 1, 1_822_000)] } : { times: [{ account: 'tom', name: 'Tom', me: false, seconds: 1950 }] }) as never;
  });
  const event = (kind: string, inMs: number) => ({ id: 'one', title: 'Sunday hill climb', kind, course: 'lake', starts: new Date(Date.now() + inMs).toISOString() });
  await open(p, { event: event('team', 90_000) }); await p.getByText('P2 · Ada').waitFor(); await fine(p, 'event'); assert.ok(await p.locator('.ax-results').evaluate((e) => e.scrollHeight <= e.clientHeight), 'none of it is in a box of its own'); await p.evaluate(() => here.ride.leave());
  await open(p); await p.setViewportSize({ width: 320, height: 568 }); await press(p, 'Explore route map'); await p.locator('.al-first').scrollIntoViewIfNeeded(); assert.deepEqual(await odd(p), []);
  assert.deepEqual(await p.locator('.al-first .ac-slope').evaluateAll((a) => a.map((e) => [e.textContent!.trim(), e.scrollWidth <= e.clientWidth && [...e.children].every((x) => x.scrollWidth <= x.clientWidth)])), ['5.0% max', '1.7% max', 'Flat', '5.7% max'].map((t) => [t, true]), 'a road’s slope is said whole'); await p.setViewportSize({ width: 1366, height: 860 });
  await press(p, /^Challenges & tours/); await press(p, 'Tours'); await fine(p, 'tours'); await press(p, 'Climbs'); await press(p, 'Times'); await p.getByText('1 · Tom').waitFor(); await fine(p, 'times');
  assert.deepEqual(await p.locator('.ax-board').evaluate((e) => { const s = getComputedStyle(e); return [s.backgroundColor, s.backdropFilter, getComputedStyle(e, '::backdrop').backdropFilter]; }), ['rgb(255, 255, 255)', 'none', 'none']); await press(p, 'Close'); await p.evaluate(() => here.ride.leave());
  await open(p, { event: event('race', -30_000) }); await p.getByText('Ready to ride').waitFor(); await press(p, 'Ride'); await riding(p); await p.waitForTimeout(3000); await p.evaluate(() => here.ride.suspend()); await press(p, 'Finish'); await p.locator('.ax-podium').waitFor(); await fine(p, 'race-finished'); assert.deepEqual(wrong.splice(0), []); await p.context().close();
});
test('once it’s been opened it opens with no connection, rides, and finishes', { timeout: 300_000 }, async () => {
  const p = await page(); await p.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise((ok) => navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true })); });
  assert.equal(await p.evaluate(() => caches.has('inflite2-astra')), false, 'and none of it’s kept until then'); asked.length = 0; await p.reload(); assert.deepEqual(asked.filter((f) => f.includes('astra')), []);
  await p.evaluate((all) => { navigator.serviceWorker.controller!.postMessage({ t: 'astra', files: all }); }, files.all); 
  // (asked again and again from here: waitForFunction takes an async answer for a yes, before it's come)
  const kept = () => p.evaluate(async () => (await (await caches.open('inflite2-astra')).keys()).map((r) => new URL(r.url).pathname).sort());
  for (const till = Date.now() + 60_000; (await kept()).length < files.all.length && Date.now() < till;) await p.waitForTimeout(50); assert.deepEqual(await kept(), [...files.all].sort());
  up = false; server.closeAllConnections(); try {
    await p.reload(); await ready(p); assert.equal(await open(p), 'setup'); assert.deepEqual(await odd(p), []); assert.ok(await p.evaluate(async (f) => (await createImageBitmap(await (await fetch(f)).blob())).width, files.coast) > 1000);
    await press(p, 'Ride'); await riding(p); await p.waitForFunction(() => !/Building Astra/.test(document.querySelector('dialog')!.innerText), null, { timeout: 120_000 }); assert.ok(p.workers().length >= 1); await p.waitForTimeout(4000); assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.rh-bar')!).position), 'absolute');
    assert.equal(await p.evaluate(() => here.ride.suspend()), true); await fine(p, 'paused'); await press(p, 'Finish'); await p.waitForFunction(() => here.ride.phase() === 'finished'); await fine(p, 'finished'); await press(p, 'Save ride'); await p.waitForFunction(() => here.host.saved.length === 1);
  } finally { up = true; } assert.deepEqual(wrong.splice(0), []); await p.context().close();
});
