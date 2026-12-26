// The day Ask draws in an answer, in every state the gallery has (packages/ui/gallery/ask.tsx), so nothing has to be running.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, resolve } from 'node:path';
import { build } from 'esbuild'; import type { Browser, Page } from 'playwright';
import { launch } from '../../tools/browser.mjs'; import { look } from '../../tools/shots.mjs'; import { styles } from '../../tools/styles.mjs';

const root = resolve(import.meta.dirname, '../..'), dir = mkdtempSync(join(tmpdir(), 'ask-sky-')), out = process.env.SHOTS ?? join(dir, 'shots'); let b: Browser; const errs: string[] = [];
async function open(at: string, more: object = {}): Promise<Page> { const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-GB', ...more })).newPage(); p.setDefaultTimeout(6000); p.on('pageerror', (e) => errs.push(`${at}: ${e.message}`)); await p.goto(`file://${dir}/index.html#${at}`); await p.locator('.i-ribbon').first().waitFor(); return p; }
before(async () => {
  mkdirSync(out, { recursive: true }); const contents = `import { render } from 'preact'; import { Stack } from './packages/ui/src/index.ts'; import { views } from './packages/ui/gallery/ask.tsx'; window.names = Object.keys(views); const V = views[location.hash.slice(1)]; render(<main style={{ padding: 16 }}><Stack><h1 class="i-sr">Ask</h1><V /></Stack></main>, document.body);`;
  const js = await build({ stdin: { contents, resolveDir: root, loader: 'tsx' }, bundle: true, format: 'iife', jsx: 'automatic', jsxImportSource: 'preact', write: false }), css = await build({ stdin: styles(), bundle: true, write: false, outdir: dir, loader: { '.woff2': 'dataurl' } });
  writeFileSync(join(dir, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Ask</title><style>${css.outputFiles.at(-1)!.text}</style><body><script>window.LAKE = 'data:image/webp;base64,${readFileSync(join(root, 'app/pictures/strip.webp')).toString('base64')}'</script><script>${js.outputFiles[0]!.text}</script></body></html>`); b = await launch();
});
after(async () => { await b?.close(); rmSync(dir, { recursive: true, force: true }); });

test('every day it draws fits, light and dark, on a phone and a wide screen', { timeout: 60_000 }, async () => {
  const first = await open('rain'), names = await first.evaluate(() => (window as unknown as { names: string[] }).names);
  // (the times of a vote have no day drawn in them: parts.test.ts looks at those)
  for (const name of names.filter((x) => x !== 'times')) { const p = await open(name); assert.deepEqual(await look(p, `ask-sky-${name}`, out), [], name); assert.doesNotMatch(await p.locator('.i-ribbon').first().innerHTML(), /NaN|undefined|Infinity/, name); await p.context().close(); }
  assert.deepEqual(errs, []);
});
test('the light is the hour’s: day only while the sun’s up, rain only where it rains, and no other light’s row shows', { timeout: 30_000 }, async () => {
  const p = await open('now'), sky = p.locator('.i-ask-sky'); assert.equal(await sky.locator(':scope > div').count(), 1); assert.equal(await (await open('dry')).locator('.i-ask-sky > div').count(), 0);
  const by = (at: number) => sky.locator(':scope > i').nth(1).evaluate((el, at) => { const all = [...getComputedStyle(el).maskImage.matchAll(/(?:color\(srgb [^/)]+|rgba?\([^)/]+)(?:[/,] ?([\d.]+))?\) ([\d.]+)%/g)].map((m) => [Number(m[2]), m[1] === undefined ? 1 : Number(m[1])] as const); return all.reduce((a, b) => Math.abs(b[0] - at) < Math.abs(a[0] - at) ? b : a)[1]; }, at);
  assert.ok(await by(35) > .95, 'noon'); assert.ok(await by(95) < .05, 'late'); const tall = (await sky.boundingBox())!, one = (await sky.locator('i').first().boundingBox())!; assert.ok(one.height >= tall.height && one.width >= tall.width && one.height / one.width < .511);
});
test('an hour is picked by key, and is said and marked', { timeout: 30_000 }, async () => {
  const p = await open('now'), hour = p.getByRole('slider', { name: 'Hour' }); await p.getByText('Heaviest at 16:00, 3 mm').waitFor(); await hour.focus(); for (let i = 0; i < 10; i++) await p.keyboard.press('ArrowRight');
  assert.equal(await hour.getAttribute('aria-valuetext'), '16:00, 3 mm, 8°'); await p.getByText('16:00, 3 mm, 8°').waitFor(); assert.equal(await p.locator('.i-ask-on').count(), 1); await hour.blur(); await p.getByText('Heaviest at 16:00, 3 mm').waitFor(); assert.equal(await p.locator('.i-ask-on').count(), 0);
});
test('rain falls, then rests, and doesn’t move for someone who asked for less', { timeout: 30_000 }, async () => {
  const moves = (p: Page) => p.locator('.i-ask-rain').first().evaluate((el) => getComputedStyle(el).animationName); assert.equal(await moves(await open('now')), 'i-ask-rain'); const calm = await open('now', { reducedMotion: 'reduce' }); assert.equal(await moves(calm), 'none'); assert.ok(await calm.locator('.i-ask-rain').count() > 20);
});
