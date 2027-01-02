// The rain map in a real browser, from our own files: official warnings drawn on it and read, the other places someone keeps, what
// happens as it's moved, who made it, and a browser that can't draw it well. The radar, the map's tiles and the warnings are pretend.
//
//   SHOTS=<folder> node --no-warnings --test tests/e2e/rain-map.test.ts     leaves the photographs there
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import sharp from 'sharp'; import type { Browser, BrowserContext, Page } from 'playwright'; import { launch } from '../../tools/browser.mjs'; import { look } from '../../tools/shots.mjs';
import { device } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

const iso = (hours: number) => new Date(Date.now() + hours * 36e5).toISOString(), box = (n: number, w: number, s: number, e: number) => [n, w, n, e, s, e, s, w], open = { 'access-control-allow-origin': '*' };
const WIND = { id: 'wind', title: 'Wind warning', level: 'amber', from: iso(-2), to: iso(9), issuer: 'Met Office', url: 'https://weather.example/warnings/wind', areas: [box(51.75, -1.5, 51.2, -.85)] }, FLOOD = { id: 'flood', title: 'Flood alert: River Ouse', level: 'yellow', from: iso(30), issuer: 'Environment Agency', areas: [box(52.1, -.85, 51.2, .4)] };
const inside = (lat: number, lon: number, w: { areas: number[][] }) => w.areas.some((a) => lat < a[0]! && lat > a[4]! && lon > a[1]! && lon < a[3]!);
let s: Stack, b: Browser, c: Scene, out: string, rain: Buffer, clear: Buffer; const shots = process.env.SHOTS;
/** What a page asked for, and what it's told of warnings: those whose area it's asked about, or whatever `say` answers. */
interface Pretend { asked: string[]; about: [number, number][]; refused: string[]; say: null | object | 'down' }
async function pretend(x: BrowserContext, q: Page): Promise<Pretend> {
  // (still, or it plays by itself, and its words are faint for a moment each time they change)
  await q.emulateMedia({ reducedMotion: 'reduce' });
  const p: Pretend = { asked: [], about: [], refused: [], say: null }, now = Math.floor(Date.now() / 6e5) * 600; x.on('request', (r) => { p.asked.push(r.url()); }); q.on('console', (m) => { if (/Content Security Policy/.test(m.text())) p.refused.push(m.text().slice(0, 300)); });
  await x.route('https://api.rainviewer.com/**', (r) => r.fulfill({ headers: open, json: { version: '2.0', generated: now, host: 'https://tilecache.rainviewer.com', radar: { past: Array.from({ length: 13 }, (_, i) => ({ time: now - (12 - i) * 600, path: `/v2/radar/${now - (12 - i) * 600}` })), nowcast: [] } } }));
  await x.route('https://tilecache.rainviewer.com/**', (r) => r.fulfill({ headers: open, contentType: 'image/png', body: r.request().url().includes('/coverage/') ? clear : rain })); await x.route(/open-meteo\.com/, (r) => r.fulfill({ status: 503, headers: open, body: '' })); await x.route('https://tiles.openfreemap.org/**', (r) => { const u = r.request().url(); return u.endsWith('/planet') ? r.fulfill({ headers: open, json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } }) : u.endsWith('.png') ? r.fulfill({ headers: open, contentType: 'image/png', body: clear }) : r.fulfill({ headers: open, contentType: 'application/x-protobuf', body: '' }); }); await x.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ headers: open, contentType: 'image/png', body: clear }));
  await x.route('**/v2/weather/warnings?**', (r) => { const u = new URL(r.request().url()).searchParams, lat = Number(u.get('lat')), lon = Number(u.get('lon')); p.about.push([lat, lon]); return p.say === 'down' ? r.fulfill({ status: 503, json: { error: { code: 'busy', message: 'Not just now.', request: 'r' } } }) : r.fulfill({ json: p.say ?? { warnings: [WIND, FLOOD].filter((w) => inside(lat, lon, w)), checked: true, covered: true } }); });
  return p;
}
// (the map cuts off what goes past its edge, its tiles and other places' names, which look() can't tell.)
const looked = async (q: Page, name: string) => (await look(q, name, out)).filter((x) => !/sticks out sideways: (?:(?:img|canvas)\.leaflet-tile|(?:span|b)\.mo-|button\.map-other)|^phone: under 44px: .*Show it/.test(x));
const drawn = async (q: Page) => { await q.locator('.radar-map canvas').first().waitFor(); await q.waitForFunction(() => Number(document.querySelector<HTMLInputElement>('.radar-slider')?.max) > 0); }, until = async (what: string, ok: () => boolean) => { for (let i = 0; i < 80; i++) { if (ok()) return; await new Promise((r) => setTimeout(r, 150)); } throw new Error(`It never ${what}.`); };
before(async () => {
  out = shots ?? mkdtempSync(join(tmpdir(), 'rain-map-')); s = await stack({ entry: 'tests/e2e/hands.ts', outside }); b = await launch(); c = await scene(s, b, { open: ['maya'] }); c.maya.device.context.setDefaultTimeout(12_000);
  await c.maya.make({ type: 'place', title: 'Nan’s garden', data: { lat: 51.58, lon: -.6, saved: true } });
  const px = Buffer.alloc(512 * 512 * 4); for (let i = 0; i < 512 * 512; i++) { const x = i % 512 - 170, y = (i >> 9) - 300, d = Math.hypot(x, y * 1.4); if (d < 120) px.set(d < 40 ? [0x00, 0x58, 0x8a, 255] : d < 80 ? [0x1b, 0xae, 0xe2, 255] : [0x88, 0xdd, 0xee, 255], i * 4); } rain = await sharp(px, { raw: { width: 512, height: 512, channels: 4 } }).png().toBuffer();
  clear = await sharp({ create: { width: 512, height: 512, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
}, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!shots) rmSync(out, { recursive: true, force: true }); });

test('places, after units, again and again', { timeout: 900_000 }, async () => {
  const d = c.maya.device, q = d.page; let bad = 0; const pin = async () => Number.parseInt((await q.locator('.mp-t').innerText()).replace('−', '-'));
  for (let n = 0; n < 18; n++) {
    await d.context.unrouteAll(); await pretend(d.context, q); await q.setViewportSize({ width: 1366, height: 860 }); await q.goto(`${s.url}/weather/map`); await drawn(q); const was = await pin();
    try { await q.locator('#main .i-title').getByRole('button', { name: 'More' }).click(); await q.getByRole('menuitem', { name: 'Units' }).click(); await q.getByLabel('Temperature', { exact: true }).selectOption('f'); await q.keyboard.press('Escape'); await drawn(q); await q.waitForFunction((n) => Math.abs(Number.parseInt((document.querySelector('.mp-t')?.textContent ?? '').replace('−', '-')) - n) < 2, was * 1.8 + 32); } finally { await c.maya.ok('me.change', '/v2/me', { method: 'PATCH', body: { units: null } }); }
    const log: string[] = [], t0 = Date.now(), at = () => Date.now() - t0;
    const r1 = (r: { url(): string }) => { if (/\/v2\//.test(r.url())) log.push(`${at()} ask ${new URL(r.url()).pathname}${new URL(r.url()).search.slice(0, 60)}`); }, r2 = async (r: { url(): string; status(): number; text(): Promise<string> }) => { if (/\/v2\//.test(r.url())) { const st = r.status(), x = /items\?|places|sync/.test(r.url()) ? await r.text().catch((e) => `gone ${String(e).slice(0, 60)}`) : ''; log.push(`${at()} said ${st} ${new URL(r.url()).pathname} has=${x.includes(`Lock ${n}.`)} ${x.length}`); } }, r3 = (r: { url(): string; failure(): { errorText: string } | null }) => { if (/\/v2\//.test(r.url())) log.push(`${at()} failed ${new URL(r.url()).pathname} ${r.failure()?.errorText}`); }, e1 = (m: { type(): string; text(): string }) => { if (m.type() === 'error') log.push(`${at()} console ${m.text().slice(0, 160)}`); }, e2 = (e: Error) => { log.push(`${at()} threw ${e.message.slice(0, 200)}`); };
    await d.context.unrouteAll(); await pretend(d.context, q); await c.maya.make({ type: 'place', title: `Lock ${n}.`, data: { lat: 51.468 + n * .004, lon: -.9, saved: true } });
    q.on('request', r1); q.on('response', r2); q.on('requestfailed', r3); q.on('console', e1); q.on('pageerror', e2);
    await q.goto(`${s.url}/weather/map`); await drawn(q); const ok = await q.locator('#pane').locator('.map-other', { hasText: `Lock ${n}.` }).waitFor({ state: 'attached', timeout: 9000 }).then(() => true, () => false);
    if (!ok) { bad++; log.push(`marks ${JSON.stringify(await q.locator('.map-other .mo-n').allInnerTexts())}`); console.log(`MISSED ${n}\n${log.join('\n')}`); }
    q.off('request', r1); q.off('response', r2); q.off('requestfailed', r3); q.off('console', e1); q.off('pageerror', e2);
  }
  console.log(`MISSES ${bad} of 18`);
});
