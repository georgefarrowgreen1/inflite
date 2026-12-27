// The whole of InFlite with Astra in it, in a real browser, for astra-ride and astra-offline: the six Workers, the engine as it's sent, and someone whose Fitness and Astra are here.
import assert from 'node:assert/strict'; import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import type { Browser, Page } from 'playwright'; import type { AnswerOf } from '@inflite/contract'; import { launch } from '../../tools/browser.mjs'; import { run } from '../../tools/build.mjs';
import { outside } from './scene.ts'; import { stack, type Stack } from './stack.ts'; import { device, join as joins, type Device } from './people.ts';

export interface Astra { s: Stack; b: Browser; app: string; maya(o?: Parameters<typeof device>[2]): Promise<Maya>; stop(): Promise<void> }
export interface Maya extends Device { account: string; ask<T>(path: string): Promise<T> }
export async function astra(): Promise<Astra> {
  const kept = mkdtempSync(join(tmpdir(), 'astra-app-')), app = join(kept, 'app'); await run({ out: app, quick: true, entry: 'tests/e2e/hands.ts', say: () => {} });
  // (until Astra's front page is made nobody's sent to the new Astra at all, so there's an empty one here. Nothing's done once there's a real one)
  const stub = readdirSync(join(app, 'assets')).filter((f) => /^home-\w+\.js$/.test(f)).map((f) => join(app, 'assets', f)).find((f) => /var Home = null;/.test(readFileSync(f, 'utf8'))); if (stub) writeFileSync(stub, readFileSync(stub, 'utf8').replace('var Home = null;', 'var Home = () => null;'));
  const [s, b] = await Promise.all([stack({ app, outside }), launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })]);
  return {
    s, b, app, async stop() { await b.close(); await s.stop(); rmSync(kept, { recursive: true, force: true }); },
    async maya(o) {
      const d = await device(b, s, { reducedMotion: 'reduce', ...o }), { account } = await joins(d, await s.invite(), 'Maya'), db = await s.db('core'); d.context.setDefaultTimeout(30_000);
      await db.batch([db.prepare("INSERT INTO homes (account, part, at) VALUES (?1, 'gen1-fitness', 1)").bind(account), db.prepare("INSERT INTO crossings (account, area, state, started, switched) VALUES (?1, 'astra', 'on', 1, 2)").bind(account)]); await d.page.reload(); await d.page.waitForFunction(() => !!globalThis.hands && hands.data.state.value === 'in');
      // (as Astra's front page asks them: one who hasn't said is shown round by the engine first)
      await d.page.evaluate(() => hands.data.call('fitness.number.set', { params: { what: 'weight', day: new Date().toISOString().slice(0, 10) }, body: { value: 64 } }));
      return { ...d, account, ask: async <T>(path: string) => { const r = await d.context.request.get(s.url + path); assert.equal(r.status(), 200, `${path}: ${await r.text()}`); return await r.json() as T; } };
    },
  };
}
export const go = (p: Page, to: string) => p.evaluate((to) => hands.router.go(to), to);
/** The engine's own buttons: the last by that name is in the dialog that's on top. */
export async function press(p: Page, name: string): Promise<void> {
  try { await p.locator('dialog').getByRole('button', { name, exact: true }).last().click(); } catch (e) { throw new Error(`${name} couldn’t be pressed at ${await p.evaluate(() => `${location.pathname}, with ${document.querySelector('dialog') ? 'Astra' : 'InFlite'} saying: ${document.body.innerText.slice(0, 700)}`)}`, { cause: e }); }
}
export const heading = (p: Page, name: string) => p.locator('dialog').getByRole('heading', { name }).waitFor({ timeout: 90_000 });
/** Started, and this many seconds of it ridden from here on by Astra's own clock: one that's held up for longer than five leaves them out of the ride. */
export async function ridden(p: Page, secs = 5): Promise<void> {
  await p.locator('dialog').getByRole('button', { name: 'Pause', exact: true }).last().waitFor({ timeout: 120_000 }); const clock = () => p.locator('dialog [data-k="time"] .rh-sr').last().evaluate((b) => { const [s = NaN, m = 0, h = 0] = (b.textContent ?? '').split(':').reverse().map(Number); return h * 3600 + m * 60 + s; });
  const from = await until(clock, (n) => n >= 0, 60_000); await until(clock, (n) => n >= from + secs, 60_000);
}
/** Nothing of the engine is left on the page, and nothing's held. */
export async function clear(p: Page): Promise<void> { const left = () => p.evaluate(async () => [document.querySelectorAll('dialog, canvas').length, (await navigator.locks.query()).held!.filter((l) => l.name!.startsWith('fitness:ride:')).length]); for (let i = 0; i < 100 && (p.workers().length || String(await left()) !== '0,0'); i++) await p.waitForTimeout(100); assert.deepEqual([await left(), p.workers().length], [[0, 0], 0]); }
/** What Astra has kept in this browser, by name. */
export const kept = (p: Page) => p.evaluate(() => new Promise<Record<string, any>>((ok, no) => {
  const r = indexedDB.open('inflite2-astra'); r.onerror = () => no(r.error); r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains('kept')) { d.close(); return ok({}); } const s = d.transaction('kept').objectStore('kept'), k = s.getAllKeys(), v = s.getAll(); v.onsuccess = () => { d.close(); ok(Object.fromEntries((k.result as string[][]).map((x, i) => [x[0], v.result[i]]))); }; };
}));
export const rides = async (m: Maya) => (await m.ask<AnswerOf<'fitness.activities'>>('/v2/fitness/activities')).activities;
export async function until<T>(f: () => Promise<T>, good: (x: T) => boolean, ms = 20_000): Promise<T> { let x = await f(); for (const end = Date.now() + ms; Date.now() < end && !good(x);) { await new Promise((r) => setTimeout(r, 100)); x = await f(); } assert.ok(good(x), `it stayed as ${JSON.stringify(x)?.slice(0, 400)}`); return x; }
