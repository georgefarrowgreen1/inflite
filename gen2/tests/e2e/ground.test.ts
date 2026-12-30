// The shell round screens that are still to come, in a real browser with everything InFlite answers pretended: an address whose
// screen isn't made yet, a screen with nothing round it, an account on its way out, a screen that broke, and the older InFlite's sheet.
// What's to come is pretended too, so this goes on saying what the shell does once each of them is real.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { join, resolve } from 'node:path';
import { build, type Plugin } from 'esbuild'; import { filled } from './filled.ts'; import type { Browser, Page } from 'playwright';
import { facts } from '../../tools/build.mjs'; import { launch } from '../../tools/browser.mjs'; import { lookAt } from '../../tools/shots.mjs'; import { styles } from '../../tools/styles.mjs'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os';

type Ground = { ask(): void; said: string; go(to: string): void; on: boolean; who(): string | undefined; bytes(file: string | null): Promise<string> };
declare global { var ground: Ground }
const root = resolve(import.meta.dirname, '../..'), src = join(root, 'app/src'), HOME = 'https://in.example';
/** What each file to come gives, once `made` names it. */
const PRETEND: Record<string, string> = {
  'screens/week.tsx': `export default made('week') && (() => { if (globalThis.breaks) throw new TypeError('lost the road'); return <><Title title="Riding" /><Button onClick={() => say('Kept')}>Keep it</Button></>; });`,
  'screens/month.tsx': `export default made('month') && (() => { if (!globalThis.mended) throw new TypeError('no such day\\nand where it was'); return <Title title="Mended" />; });`,
  'screens/library/bin.tsx': `export default made('bin') && (() => <Title title="The Bin" />);`,
  'screens/leaving.tsx': `export default made('leaving') && (() => <Title title="Your account will be deleted on 5 January" />);`,
  'parts/report.tsx': `export default made('report') && (({ of, onClose }) => { if (made('bad')) throw new Error('and so did this'); return <Sheet title="Report" onClose={onClose}><Text>{JSON.stringify(of)}</Text></Sheet>; });`,
  'parts/older.tsx': `export default made('older') && (({ onDone, onClose }) => <Sheet title="The older one" onClose={onClose} footer={<Button onClick={onDone}>I’ve signed in</Button>}><Text>Once</Text></Sheet>);`,
  'screens/settings/moved.tsx': `export const Moved = made('settings') && (() => <Text>Blocks</Text>), useMoved = (on) => on && made('settings') && !made('nothing-to-move') ? 'Ready to move' : null;`,
  'screens/settings/storage.tsx': `export const Storage = made('settings') && (() => <Text>Room</Text>), useStorage = (on) => on && made('settings') ? undefined : null;`,
  'screens/settings/running.tsx': `export const Running = made('settings') && (() => <Text>Parts</Text>), useRunning = (on) => on && made('settings') ? 'Everything’s working' : null;`,
};
const pretend: Plugin = { name: 'pretend', setup(b) { b.onLoad({ filter: /app[\\/]src[\\/].*\.tsx$/ }, ({ path }) => { const p = PRETEND[path.slice(src.length + 1).replaceAll('\\', '/')]; return p ? { loader: 'tsx', resolveDir: join(path, '..'), contents: filled(path, `import { Button, Sheet, Text, Title, say } from '@inflite/ui'; const made = (n) => globalThis.made?.includes(n) ? true : null;\n${p}`) } : null; }); } };
const ENTRY = `import { ways, go } from './app/src/router.ts'; import { askOlder } from './app/src/older.ts'; import { me, online, state } from './app/src/data.ts'; import { bytesOf, srcOf } from './app/src/parts/kept-files.ts';
  ways.unshift({ at: '/try/whole', screen: 'week', title: 'Whole', whole: true }); const g = globalThis.ground = { said: '', go, who: () => state.value === 'opening' ? undefined : me.value?.name ?? 'nobody', get on() { return online.value; }, async bytes(file) { const it = { id: 'itm_1', type: 'document', title: 'Ferry.txt', data: { file, mime: 'text/plain' } }; try { const f = await bytesOf(it); return [new URL(srcOf(it), location.href).pathname, f.name, f.type, await f.text()].join(' | '); } catch (e) { return e.message; } }, ask() { g.said = 'asked'; askOlder().then(() => { g.said = 'done'; }, () => { g.said = 'not now'; }); } };
  await import('./app/src/main.tsx');`;

let b: Browser, files: Map<string, Uint8Array>, html = ''; const out = process.env.SHOTS ?? mkdtempSync(join(tmpdir(), 'ground-')), open: Page[] = [];
before(async () => {
  const [js, css] = await Promise.all([
    build({ absWorkingDir: root, stdin: { contents: ENTRY, resolveDir: root, loader: 'ts' }, bundle: true, splitting: true, format: 'esm', target: 'es2022', jsx: 'automatic', jsxImportSource: 'preact', define: { INFLITE_ALONE: '""', INFLITE_VERSION: '"0"' }, outdir: '/a', write: false, plugins: [facts, pretend], external: ['/hive/*', '/chats/*', '/gen1/*'], logLevel: 'error' }),
    build({ stdin: styles(), bundle: true, write: false, logLevel: 'error' })]);
  files = new Map(js.outputFiles.map((f) => [f.path, f.contents])); html = `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>InFlite</title><style>${css.outputFiles[0]!.text}</style></head><body><div id="app"></div><script type="module" src="/a/stdin.js"></script></body></html>`;
  b = await launch();
}, { timeout: 90_000 });
after(async () => { await b?.close(); if (!process.env.SHOTS) rmSync(out, { recursive: true, force: true }); });

const MAYA = { account: 'acc_maya', name: 'Maya Lind', role: 'member', email: null, zone: 'Europe/London', home: null, theme: 'auto', morning: null, pinned: [], has: { password: false, passkeys: 1, recovery: true, trusted: 0, gen1: false }, epoch: 1, fresh: false, created: '2026-12-01T09:00:00Z' };
/** Someone at an address, on a device where `made` is there. `who`: null is nobody. */
async function at(path: string, { made = [], who = {}, phone = false, stuck }: { made?: string[]; who?: object | null; phone?: boolean; /** files that never come */ stuck?: RegExp } = {}) {
  const c = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1366, height: 860 }, locale: 'en-GB', timezoneId: 'Europe/London', serviceWorkers: 'block' }), errors: string[] = [];
  const no = (status: number, code: string, message: string) => ({ status, contentType: 'application/json', body: JSON.stringify({ error: { code, message, request: 'r' } }) });
  await c.route('**/*', (r) => { const u = new URL(r.request().url()); if (u.origin !== HOME || stuck?.test(u.pathname)) return r.abort(); const f = files.get(u.pathname), answers: Record<string, unknown> = { '/v2/spaces': { spaces: [] }, '/v2/connections': { connections: [] } };
    if (f) return r.fulfill({ contentType: 'text/javascript', body: Buffer.from(f) }); if (!u.pathname.startsWith('/v2/')) return r.fulfill({ contentType: 'text/html', body: html });
    if (u.pathname === '/v2/files/itm_1') return r.fulfill({ contentType: 'application/octet-stream', body: 'Quay 4' });
    if (u.pathname === '/v2/me') return r.fulfill(who ? { contentType: 'application/json', body: JSON.stringify({ ...MAYA, ...who }) } : no(401, 'signed_out', 'Sign in to go on.')); const a = answers[u.pathname]; return r.fulfill(a ? { contentType: 'application/json', body: JSON.stringify(a) } : no(503, 'busy', 'Try again in a minute.')); });
  await c.routeWebSocket('**/*', () => {}); await c.addInitScript((m) => { (globalThis as { made?: string[] }).made = m; }, made);
  const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => errors.push(e.message)); open.push(p); await p.goto(HOME + path); await p.waitForFunction(() => !!globalThis.ground && ground.who() !== undefined); return Object.assign(p, { errors });
}
const heading = (p: Page, name: string) => p.getByRole('heading', { name, exact: true }).first().waitFor(), rows = (p: Page) => p.locator('#main .i-li .i-open').allTextContents();

test('an address whose screen isn’t made says there’s nothing there, and nothing leads to it', { timeout: 60_000 }, async () => {
  const p = await at('/week', { who: { role: 'owner' } }); for (const path of ['/week', '/month/2026-12-21', '/bin']) { await p.evaluate((x) => ground.go(x), path); await heading(p, 'Nothing here'); assert.equal(await p.locator('.i-pane').count(), 0, 'and no room is kept for what it would have had beside it'); }
  // (the Bin's row is always there: Settings doesn't fetch the whole Bin to know that it's made)
  await p.evaluate(() => ground.go('/settings')); await p.getByRole('link', { name: 'Take a copy' }).waitFor(); for (const row of ['Storage', 'How InFlite is running', 'From the older InFlite', 'Report a problem']) assert.ok(!(await rows(p)).includes(row), row);
  for (const part of ['moved', 'storage', 'running']) { await p.evaluate((x) => ground.go(`/settings/${x}`), part); await p.getByText('That setting isn’t here').waitFor(); } assert.deepEqual(p.errors, []);
});
test('once it’s made it’s there, and in Settings only for who it’s for', { timeout: 60_000 }, async () => {
  const made = ['bin', 'settings', 'report'], p = await at('/trash', { made, who: { role: 'owner' } }); await heading(p, 'The Bin'); assert.equal(new URL(p.url()).pathname, '/bin'); assert.equal(await p.locator('.i-side [aria-current]').textContent(), 'Library');
  await p.evaluate(() => ground.go('/settings/running')); await p.getByText('Parts', { exact: true }).waitFor(); const all = await rows(p); for (const row of ['Bin', 'Storage', 'How InFlite is running', 'From the older InFlite', 'Report a problem']) assert.ok(all.includes(row), row); assert.deepEqual((await lookAt(p, 'wide', 'settings', out)).wrong, []);
  await p.getByRole('button', { name: 'Report a problem' }).click(); await p.getByRole('dialog').getByText('{"kind":"problem"}').waitFor(); await p.keyboard.press('Escape'); await p.getByRole('dialog').waitFor({ state: 'detached' });
  // (a guest has chats to bring across too, and a row for it only when there's something to say)
  const guest = await at('/settings/moved', { made, who: { role: 'guest' } }); await guest.getByText('Blocks', { exact: true }).waitFor(); const theirs = await rows(guest); for (const row of ['Storage', 'From the older InFlite']) assert.ok(theirs.includes(row), row); assert.ok(!theirs.includes('How InFlite is running'));
  const still = await at('/settings', { made: [...made, 'nothing-to-move'], who: { role: 'guest' } }); await still.getByRole('link', { name: 'Storage' }).waitFor(); assert.ok(!(await rows(still)).includes('From the older InFlite')); assert.deepEqual(still.errors, []);
  await guest.evaluate(() => ground.go('/settings/running')); await guest.getByText('That setting isn’t here').waitFor(); assert.deepEqual([...p.errors, ...guest.errors], []);
});
for (const phone of [true, false]) test(`a screen that has all of it has nothing round it, and can still say things (${phone ? 'phone' : 'wide'})`, { timeout: 60_000 }, async () => {
  const p = await at('/library', { made: ['week'], phone }); await p.evaluate(() => ground.go('/try/whole')); await heading(p, 'Riding'); assert.equal(await p.locator('nav, .i-frame, .i-pane').count(), 0); await p.waitForFunction(() => document.activeElement?.id === 'main');
  await p.getByRole('button', { name: 'Keep it' }).click(); const said = p.locator('.i-toast'); await said.getByText('Kept').waitFor(); await said.evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished))); const box = (await said.boundingBox())!, { width } = p.viewportSize()!; assert.ok(Math.abs(box.x + box.width / 2 - width / 2) < 2, 'in the middle, with no places to keep clear of');
  // (nothing's laid over what someone's riding by)
  // (what's pretended here would go on answering with no connection, and an answer means there's one)
  await p.context().route('**/v2/**', (r) => r.abort()); await p.context().setOffline(true); await p.waitForFunction(() => !ground.on); assert.equal(await p.locator('.i-banner').count(), 0); assert.deepEqual((await lookAt(p, phone ? 'phone' : 'wide', 'whole', out)).wrong, []); await p.evaluate(() => ground.go('/')); await p.locator('.i-banner').first().waitFor(); assert.ok(await p.locator('nav').count()); assert.deepEqual(p.errors, []);
});
test('an account on its way out has one page, whatever’s asked for, but for what anyone may read', { timeout: 60_000 }, async () => {
  const p = await at('/people', { made: ['leaving'], who: { leaves: '2027-01-05T03:41:00Z' } }); await heading(p, 'Your account will be deleted on 5 January'); assert.equal(await p.locator('nav').count(), 0);
  for (const path of ['/', '/item/x', '/settings', '/weather', '/qr/x', '/signin']) { await p.evaluate((x) => ground.go(x), path); await heading(p, 'Your account will be deleted on 5 January'); } await p.evaluate(() => ground.go('/privacy')); await p.getByRole('heading', { name: 'Your account will be deleted on 5 January' }).waitFor({ state: 'detached' });
  await p.evaluate(() => ground.go('/')); await heading(p, 'Your account will be deleted on 5 January'); await p.evaluate(() => ground.go('/undo#x')); await p.getByRole('heading', { name: 'Your account will be deleted on 5 January' }).waitFor({ state: 'detached' }); assert.deepEqual(p.errors, []);
  // (a version without that page is one that doesn't know of leaving, and mustn't shut anyone out)
  const q = await at('/', { who: { leaves: '2027-01-05T03:41:00Z' } }); await q.getByRole('link', { name: 'People' }).first().waitFor(); await q.getByRole('heading', { name: 'Your account' }).waitFor({ state: 'detached' }); assert.deepEqual(q.errors, []);
});
test('a screen that breaks can be opened again, and reported with what broke', { timeout: 60_000 }, async () => {
  const p = await at('/month', { made: ['month', 'report'] }); await p.getByText('This screen stopped working').waitFor(); await p.getByRole('button', { name: 'Report it' }).click(); await p.getByRole('dialog').getByText('{"kind":"problem","broke":"TypeError: no such day"}').waitFor(); assert.deepEqual((await lookAt(p, 'wide', 'broke', out)).wrong, []); await p.keyboard.press('Escape'); await p.getByRole('dialog').waitFor({ state: 'detached' }); await p.waitForFunction(() => document.activeElement?.textContent === 'Report it');
  await p.evaluate(() => { (globalThis as { mended?: boolean }).mended = true; }); await p.getByRole('button', { name: 'Open it again' }).click(); await heading(p, 'Mended');
  const q = await at('/month', { made: ['month'] }); await q.getByRole('button', { name: 'Open it again' }).waitFor(); assert.equal(await q.getByRole('button', { name: 'Report it' }).count(), 0, 'there’s no way to yet'); assert.equal(await q.getByRole('link', { name: 'Go to your day' }).count(), 0, 'the places are there already'); await q.evaluate(() => ground.go('/settings')); await heading(q, 'Settings');
});
test('a screen with nothing round it still has a way out when it can’t be shown', { timeout: 60_000 }, async () => {
  const p = await at('/library', { made: ['week', 'report'], phone: true }), way = p.getByRole('link', { name: 'Go to your day' }); await p.evaluate(() => { (globalThis as { breaks?: boolean }).breaks = true; ground.go('/try/whole'); }); await p.getByRole('button', { name: 'Report it' }).waitFor(); assert.equal(await p.locator('nav').count(), 0); assert.deepEqual((await lookAt(p, 'phone', 'way-out', out)).wrong, []); await way.click(); await p.locator('nav:visible').first().waitFor(); assert.equal(new URL(p.url()).pathname, '/');
  // (its own file is only asked for when it's first opened, and there may be nothing to get it by)
  const q = await at('/library', { phone: true, stuck: /week/ }); await q.evaluate(() => ground.go('/try/whole')); await q.getByRole('button', { name: 'Try again' }).waitFor(); await q.getByRole('link', { name: 'Go to your day' }).click(); await q.locator('nav:visible').first().waitFor(); assert.deepEqual([...p.errors, ...q.errors], []);
});
test('a report that breaks as well says so once, and the way back is still there', { timeout: 40_000 }, async () => {
  const p = await at('/month', { made: ['month', 'report', 'bad'] }); await p.getByRole('button', { name: 'Report it' }).click(); await p.getByText('The report couldn’t be opened').waitFor(); await heading(p, 'Month'); assert.equal(await p.getByText('This screen stopped working').count(), 1);
  await p.evaluate(() => { (globalThis as { mended?: boolean }).mended = true; }); await p.getByRole('button', { name: 'Open it again' }).click(); await heading(p, 'Mended'); assert.deepEqual(p.errors, []);
});
test('the older InFlite’s sheet is shown over any page, and stays while that page changes', { timeout: 60_000 }, async () => {
  for (const [path, who] of [['/signin', null], ['/settings', {}], ['/try/whole', {}]] as const) {
    const p = await at(path, { made: ['older', 'week'], who }), sheet = p.getByRole('dialog', { name: 'The older one' }); await p.evaluate(() => ground.ask()); await sheet.waitFor(); await p.evaluate(() => ground.go('/privacy')); await sheet.getByRole('button', { name: 'I’ve signed in' }).click(); await sheet.waitFor({ state: 'detached' }); assert.equal(await p.evaluate(() => ground.said), 'done');
    await p.evaluate(() => ground.ask()); await sheet.waitFor(); await p.keyboard.press('Escape'); await sheet.waitFor({ state: 'detached' }); assert.equal(await p.evaluate(() => ground.said), 'not now'); assert.deepEqual(p.errors, []);
  }
  const q = await at('/settings'); await q.evaluate(() => ground.ask()); await q.waitForFunction(() => ground.said === 'not now'); assert.equal(await q.getByRole('dialog').count(), 0, 'with no sheet yet, whatever asked says what it would have');
});
test('a file’s bytes come as the file that was put there, and one kept elsewhere says so', { timeout: 30_000 }, async () => {
  const p = await at('/settings'); assert.equal(await p.evaluate(() => ground.bytes('fil_1')), '/v2/files/itm_1 | Ferry.txt | text/plain | Quay 4'); 
  await p.evaluate(() => { const real = Response.prototype.blob; Response.prototype.blob = function () { Response.prototype.blob = real; return Promise.reject(new TypeError('Failed to fetch')); }; }); assert.match(await p.evaluate(() => ground.bytes('fil_2')), /connection/i, 'lost on the way, it’s said as any other lost connection is');
  // (once it's been opened it's kept here, and nothing has to arrive)
  await p.evaluate(() => { Response.prototype.blob = () => Promise.reject(new TypeError('Failed to fetch')); }); let again = ''; for (let i = 0; i < 50 && !again.endsWith('Quay 4'); i++) { again = await p.evaluate(() => ground.bytes('fil_1')); await p.waitForTimeout(50); } assert.match(again, /\| Ferry\.txt \| text\/plain \| Quay 4$/); assert.match(await p.evaluate(() => ground.bytes(null)), /^This one is kept somewhere else/); assert.deepEqual(p.errors, []);
});
