// What Fitness's lists say on a phone: all of it, with nothing cut off, at the usual size and with words twice as large. What InFlite answers is
// pretended. SHOTS=<folder> keeps the photographs.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync } from 'node:fs'; import { join, resolve } from 'node:path';
import { build } from 'esbuild'; import type { Browser, Page } from 'playwright';
import { facts } from '../../tools/build.mjs'; import { launch } from '../../tools/browser.mjs'; import { styles } from '../../tools/styles.mjs';
import { TODAY, answers, at, brief, fitness, on } from '../../app/test/fit-answers.ts';
import type * as Data from '../../app/src/data.ts'; import type * as Router from '../../app/src/router.ts'; import type * as Rides from '../../app/src/parts/rides.ts';

declare global { var rows: { data: typeof Data; router: typeof Router; rides: typeof Rides } }
const root = resolve(import.meta.dirname, '../..'), HOME = 'https://in.example', out = process.env.SHOTS;
let b: Browser, files: Map<string, Uint8Array>, html = '';
before(async () => {
  const ENTRY = `import * as data from './app/src/data.ts'; import * as router from './app/src/router.ts'; import * as rides from './app/src/parts/rides.ts'; globalThis.rows = { data, router, rides }; await import('./app/src/main.tsx');`;
  const [js, css] = await Promise.all([build({ absWorkingDir: root, bundle: true, format: 'esm', target: 'es2022', write: false, logLevel: 'error', plugins: [facts], stdin: { contents: ENTRY, resolveDir: root, loader: 'ts' }, splitting: true, jsx: 'automatic', jsxImportSource: 'preact', define: { INFLITE_ALONE: '""', INFLITE_VERSION: '"0"' }, outdir: '/a', external: ['/hive/*', '/chats/*', '/gen1/*'] }), build({ stdin: styles(), bundle: true, write: false, logLevel: 'error' })]);
  files = new Map(js.outputFiles.map((f) => [f.path, f.contents])); html = `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>InFlite</title><style>${css.outputFiles[0]!.text}</style></head><body><div id="app"></div><script type="module" src="/a/stdin.js"></script></body></html>`; if (out) mkdirSync(out, { recursive: true }); b = await launch();
}, { timeout: 90_000 });
after(async () => { await b?.close(); });

const MAYA = { account: 'acc_maya', name: 'Maya', role: 'member', email: null, zone: 'Europe/London', home: null, theme: 'auto', morning: null, pinned: [], has: { password: false, passkeys: 1, recovery: true, trusted: 0, gen1: false }, epoch: 1, fresh: false, created: '2026-12-01T09:00:00Z' };
const long = { ...answers['workouts.list'].workouts[0]!, id: 'wko_long', name: 'All round the moor', kind: 'endurance' as const, is: { minutes: 210, load: 184, intensity: .72, hard: true }, mine: true };
const SAYS: Record<string, unknown> = { '/v2/me': MAYA, '/v2/spaces': { spaces: [{ id: 'spc_maya', name: 'Just you', kind: 'private', role: 'owner', members: [], epoch: 1 }] }, '/v2/connections': { connections: [] }, '/v2/fitness': fitness, '/v2/fitness/activities': answers['fitness.activities'], '/v2/fitness/outings': { outings: [{ ...answers['share.list'].outings[0], id: brief.id, mine: true }], next: null }, '/v2/fitness/workouts': { workouts: [long, ...answers['workouts.list'].workouts] }, '/v2/fitness/progress': answers['fitness.progress'], '/v2/fitness/records': answers['fitness.records'], '/v2/fitness/plan': answers['plan.get'], '/v2/fitness/gear': answers['gear.list'] };
async function open(path: string) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: 'en-GB', timezoneId: 'Europe/London', serviceWorkers: 'block' }), errors: string[] = []; let off = false;
  await c.route('**/*', async (r) => { const u = new URL(r.request().url()), f = files.get(u.pathname), json = (status: number, x: unknown) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x) }); if (u.origin !== HOME) return r.abort(); if (f) return r.fulfill({ contentType: 'text/javascript', body: Buffer.from(f) }); if (!u.pathname.startsWith('/v2/')) return r.fulfill({ contentType: 'text/html', body: html }); if (off) return r.abort('internetdisconnected'); const a = SAYS[u.pathname]; return a ? json(200, a) : json(503, { error: { code: 'busy', message: 'Not just now.', request: 'r' } }); });
  await c.routeWebSocket('**/*', () => {}); const p = await c.newPage(); p.setDefaultTimeout(10_000); p.on('pageerror', (e) => errors.push(e.message)); await p.clock.install({ time: new Date(at(TODAY, '18:00')) }); await p.goto(HOME + path); await p.waitForFunction(() => !!globalThis.rows && rows.data.state.value === 'in');
  return { p, away: async () => { off = true; await c.setOffline(true); await p.waitForFunction(() => !rows.data.online.value); }, done: async () => { assert.deepEqual(errors, []); await c.close(); } };
}
const cut = (p: Page) => p.locator('.i-li :is(p, b)').evaluateAll((all) => all.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent)), row = (p: Page, name: string) => p.locator('.i-li', { hasText: name }).first(), large = (p: Page, size: string) => p.evaluate((x) => { document.documentElement.style.fontSize = x; }, size), shot = (p: Page, name: string) => out ? p.screenshot({ path: join(out, `${name}.png`) }) : null;

test('an activity that was a best says so, and one that’s waiting to be sent says it once', { timeout: 90_000 }, async () => {
  const { p, away, done } = await open('/fitness/activities'); await row(p, 'Ditchling loop').getByText(/shared/).waitFor(); await row(p, 'Ditchling loop').getByText(/best 5 minutes this year/).waitFor(); assert.deepEqual(await cut(p), []); await shot(p, 'activities');
  await p.evaluate((start) => { rows.rides.saving.value = [{ id: 'ride-1', item: 'itm_ride-1', name: 'Tuesday evening ride', start, minutes: 62, say: null } as never]; }, Date.parse(at(TODAY, '16:30'))); await row(p, 'Tuesday evening ride').getByText('Sending', { exact: true }).waitFor();
  await away(); await row(p, 'Tuesday evening ride').locator('.i-li-end').waitFor({ state: 'detached' }); assert.equal(await p.getByText('Waiting to send').count(), 1); assert.deepEqual(await cut(p), []); await shot(p, 'activities-waiting'); await done();
});
test('a long workout of their own says how hard it is', { timeout: 60_000 }, async () => {
  const { p, done } = await open('/fitness/workouts'); await row(p, 'All round the moor').getByText('Ride, Endurance, 3 h 30 min, load 184').waitFor(); assert.deepEqual(await cut(p), []); await shot(p, 'workouts'); await done();
});
test('the last year is never called last year, which is another one', { timeout: 60_000 }, async () => {
  const { p, done } = await open('/fitness/progress/power?sport=ride'), names = p.locator('#pane'); await names.getByText('6 weeks', { exact: true }).first().click(); await names.getByText('The 6 weeks before', { exact: true }).first().waitFor(); await names.getByText('The last 6 weeks', { exact: true }).first().waitFor();
  await names.getByText('A year', { exact: true }).first().click(); await names.getByText('The year before', { exact: true }).first().waitFor(); await names.getByText('The last year', { exact: true }).first().waitFor(); assert.equal(await p.getByText('Last year', { exact: true }).count(), 0); await shot(p, 'power'); await done();
});
test('with words twice as large, what ends a row goes under them on every phone, and not only the narrowest', { timeout: 90_000 }, async () => {
  const { p, done } = await open('/fitness/workouts'); await row(p, 'All round the moor').waitFor();
  const beside = () => p.locator('.i-li:has(> .i-li-end)').evaluateAll((all) => all.filter((e) => e.querySelector('.i-li-end')!.getBoundingClientRect().top < e.querySelector('.i-li-b')!.getBoundingClientRect().bottom - 1).length), some = await p.locator('.i-li:has(> .i-li-end)').count(); assert.ok(some > 0);
  for (const width of [320, 390, 430]) { await p.setViewportSize({ width, height: 844 }); await large(p, '100%'); assert.equal(await beside(), some, `${width}`); await large(p, '200%'); assert.equal(await beside(), 0, `${width}, twice as large`); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}`); await shot(p, `workouts-twice-${width}`); } await done();
});
