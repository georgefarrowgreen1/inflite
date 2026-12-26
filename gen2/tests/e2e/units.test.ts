// The units someone reads, in a real browser against the six real Workers: chosen once and everywhere, on their other devices too;
// a device's own given to the account when they sign in; and no address or request that says more exactly than a kilometre where someone is.
//
//   SHOTS=<folder> node --no-warnings --test tests/e2e/units.test.ts     leaves the photographs there
import { after, afterEach, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import type { Browser, Page } from 'playwright'; import { Response as Said } from 'miniflare'; import type { UnitsKept } from '@inflite/contract'; import { launch } from '../../tools/browser.mjs'; import { look, still } from '../../tools/shots.mjs';
import { addDays } from '../../app/src/parts/words.ts'; import { device } from './people.ts'; import { outside, scene, type Scene } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import type {} from './hands.ts';

let s: Stack, b: Browser, c: Scene, p: Page, out: string; const US: UnitsKept = { temp: 'f', speed: 'mph', rain: 'in', distance: 'mi', pressure: 'inhg' };
/** The internet as the household knows it, but that places are found as exactly as they really are, and one is by the sea. */
const PLACES = [{ name: 'Lisbon', country: 'Portugal', latitude: 38.72231, longitude: -9.13934 }, { name: 'Whitby', country: 'United Kingdom', latitude: 54.48625, longitude: -.61347 }];
function world(u: URL): Said {
  if (u.hostname === 'geocoding-api.open-meteo.com') return Said.json({ results: PLACES.filter((x) => x.name.toLowerCase().startsWith((u.searchParams.get('name') ?? '').toLowerCase())) });
  if (u.hostname === 'marine-api.open-meteo.com' && Number(u.searchParams.get('latitude')) > 54) { const t = Math.floor(Date.now() / 36e5) * 3600 - 7200, one = (v: number) => Array(48).fill(v) as number[]; return Said.json({ latitude: 54.5, longitude: -.55, hourly: { time: one(0).map((_, i) => t + i * 3600), sea_surface_temperature: one(9.2), wave_height: one(1.6), sea_level_height_msl: one(0).map((_, i) => Math.sin(i / 12.4 * 2 * Math.PI)) } }); }
  return outside(u);
}
before(async () => { out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'units-')); s = await stack({ entry: 'tests/e2e/hands.ts', outside: world }); b = await launch(); c = await scene(s, b, { open: ['maya'] }); p = c.maya.device.page; c.maya.device.context.setDefaultTimeout(20_000); }, { timeout: 120_000 });
after(async () => { await b?.close(); await s?.stop(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

const put = (units: UnitsKept | null) => c.maya.ok('me.change', '/v2/me', { method: 'PATCH', body: { units } }), theirs = async () => (await c.maya.ok('me.get', '/v2/me')).units;
const open = async (page: Page, path: string) => { await page.goto(s.url + path); await page.waitForFunction(() => globalThis.hands && hands.data.state.value !== 'opening'); await still(page); }, main = (page: Page) => page.locator('#main');
const choose = async (page: Page) => { await page.locator('#main .i-title').getByRole('button', { name: 'More' }).click(); await page.getByRole('menuitem', { name: 'Units' }).click(); const sheet = page.getByRole('dialog'); await sheet.getByLabel('Temperature', { exact: true }).waitFor(); return sheet; };
/** Another device of Maya's, once it's told so: signed out until then. */
const another = async (path = '/weather') => { const d = await device(b, s, { path }); d.context.setDefaultTimeout(20_000); return { ...d, signIn: async () => { await d.context.addCookies(await c.maya.device.context.cookies()); await open(d.page, '/settings'); await d.page.waitForFunction(() => hands.data.me.value); } }; };
afterEach(async () => { await c.maya.device.context.setOffline(false); await put(null); await open(p, '/settings'); await p.waitForFunction(() => hands.data.me.value?.units === null); });

test('chosen once, they’re everywhere: on every screen, in what InFlite writes, and on another device that’s open', { timeout: 180_000 }, async () => {
  const other = await another(); await other.signIn(); await open(other.page, '/weather'); await other.page.getByText(/Feels like/).first().waitFor(); const far = await other.page.getByText(/Feels like/).first().innerText();
  await open(p, '/weather'); const sheet = await choose(p); assert.deepEqual(await sheet.getByRole('combobox').evaluateAll((all) => all.map((x) => (x as unknown as HTMLSelectElement).value)), ['c', 'kmh', 'mm', 'km', 'hpa']);
  assert.deepEqual(await look(p, 'units', out), []); await p.setViewportSize({ width: 320, height: 640 }); await p.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await still(p); await p.screenshot({ path: join(out, 'units-big.png') });
  assert.deepEqual(await sheet.evaluate((e) => [...e.querySelectorAll('select, p')].filter((x) => { const r = x.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth; }).length), 0, 'on the narrowest phone, at twice the size'); await p.evaluate(() => { document.documentElement.style.fontSize = ''; }); await p.setViewportSize({ width: 1366, height: 860 });
  for (const [label, value] of [['Temperature', 'f'], ['Wind', 'mph'], ['Rain', 'in'], ['Distance', 'mi'], ['Pressure', 'inhg']] as const) await sheet.getByLabel(label, { exact: true }).selectOption(value);
  await p.waitForFunction(() => hands.data.me.value?.units?.pressure === 'inhg'); assert.deepEqual(await theirs(), US); assert.equal(await p.evaluate(() => localStorage.getItem('weather-units')), null, 'they’re the account’s, not this device’s'); await p.keyboard.press('Escape');
  // (the other device is told, and what it asked core for is asked for again)
  await other.page.waitForFunction(() => hands.data.me.value?.units?.temp === 'f'); await other.page.waitForFunction((was) => { const t = [...document.querySelectorAll('#main *')].find((e) => !e.children.length && /Feels like/.test(e.textContent ?? ''))?.textContent; return !!t && t !== was; }, far); await main(other.page).getByText(/\d+ mph/).first().waitFor(); await main(other.page).getByText(/km\/h/).first().waitFor({ state: 'detached' }); assert.doesNotMatch(await main(other.page).innerText(), /km\/h/); await other.close();
  await c.maya.make({ type: 'activity', title: 'Lunch loop', starts: new Date(Date.now() - 3 * 36e5).toISOString(), data: { sport: 'ride', planned: false, minutes: 60, distance: 24_140, climb: 210 } });
  await open(p, '/fitness'); await main(p).getByText(/\d+ miles/).first().waitFor(); assert.doesNotMatch(await main(p).innerText(), /\d km\b|km\/h/); assert.deepEqual(await look(p, 'units-fitness', out), []); await p.setViewportSize({ width: 1366, height: 860 });
  await open(p, '/settings/look'); await p.getByLabel('Pressure', { exact: true }).waitFor(); assert.deepEqual(await look(p, 'units-look', out, { long: true }), []); await p.setViewportSize({ width: 1366, height: 860 });
  await open(p, '/library'); await main(p).getByText(/30 miles, [\d,]+ ft climbing/).first().waitFor();
  await open(p, '/'); const said = (await c.maya.ok('day.get', `/v2/day?from=${c.today}`)).days[0]!.weather!.say; await main(p).getByRole('img', { name: said }).first().waitFor(); await main(p).getByRole('link', { name: /^Weather, −?\d+°$/ }).waitFor(); const high = /(?:High|Down to) (−?\d+)°/.exec(said); assert.ok(high && Number(high[1]!.replace('−', '-')) > 32, said);
});
test('a device’s own are the account’s once they sign in, and then aren’t kept on it', { timeout: 120_000 }, async () => {
  const d = await another('/weather?lat=51.45&lon=-0.97&label=Reading'), q = d.page; const sheet = await choose(q); await sheet.getByText('Kept on this device', { exact: false }).waitFor(); assert.deepEqual(await look(q, 'units-out', out), []); await sheet.getByLabel('Temperature', { exact: true }).selectOption('f'); await sheet.getByLabel('Wind', { exact: true }).selectOption('kn'); await q.keyboard.press('Escape');
  await main(q).getByText(/\d+ knots/).first().waitFor(); await q.reload(); await still(q); await main(q).getByText(/\d+ knots/).first().waitFor(); assert.equal(await theirs(), null);
  await d.signIn(); await open(q, '/weather'); await q.waitForFunction(() => hands.data.me.value?.units?.speed === 'kn'); assert.deepEqual(await theirs(), { temp: 'f', speed: 'kn', rain: 'mm', distance: 'km', pressure: 'hpa' }); await q.waitForFunction(() => localStorage.getItem('weather-units') === null); await p.waitForFunction(() => hands.data.me.value?.units?.speed === 'kn'); assert.deepEqual(d.errors, []); await d.close();
});
test('with no connection they can’t be changed, and it says so; what was chosen still stands', { timeout: 120_000 }, async () => {
  await put(US); await p.waitForFunction(() => hands.data.me.value?.units?.temp === 'f'); await open(p, '/weather'); await main(p).getByText(/\d+ mph/).first().waitFor(); await c.maya.device.context.setOffline(true); await p.waitForFunction(() => !hands.data.online.value);
  const sheet = await choose(p); await sheet.getByText('Changing these needs a connection.').waitFor(); assert.deepEqual(await look(p, 'units-offline', out), []); await p.keyboard.press('Escape'); await main(p).getByText(/\d+ mph/).first().waitFor();
});
test('no address and no request says more exactly than a kilometre where a trip is, or a place that’s looked up; and its pressure and its sea are in theirs', { timeout: 120_000 }, async () => {
  const asked: string[] = [], note = (r: { url(): string }) => { if (r.url().startsWith(s.url)) asked.push(r.url()); }; p.on('request', note);
  try {
    await put(US); const trip = await c.maya.make({ type: 'trip', title: 'Lisbon weekend', allDay: addDays(c.today, 3), allDayUntil: addDays(c.today, 5), data: { place: 'Lisbon', parts: [] } }); await open(p, `/trip/${trip.id}`); await p.waitForFunction(() => performance.getEntriesByType('resource').some((r) => /\/v2\/weather\?.*lat=38\.72&/.test(r.name)));
    await open(p, '/weather'); await p.getByRole('button', { name: 'Places', exact: true }).click(); const sheet = p.getByRole('dialog'); await sheet.getByLabel('Find a place').fill('Whitby'); await sheet.getByRole('button', { name: 'Whitby' }).click(); await sheet.waitFor({ state: 'detached' });
    await main(p).getByText(/^\d\d\.\d\d inHg\b/).waitFor(); await main(p).getByText('49° in the water and waves of 5.2 ft', { exact: false }).waitFor(); assert.doesNotMatch(await main(p).innerText(), /hPa|waves of [\d.]+ m\b/); assert.match(p.url(), /[?&]lat=54\.49&lon=-0\.61(?:&|$)/);
    const where = asked.filter((u) => /[?&]lat=/.test(u)); assert.ok(where.some((u) => u.includes('lat=38.72')) && where.some((u) => u.includes('lat=54.49')), where.join('\n')); assert.deepEqual(where.filter((u) => /[?&]l(?:at|on)=-?\d+\.\d{3}/.test(u)), []);
  } finally { p.off('request', note); }
});
