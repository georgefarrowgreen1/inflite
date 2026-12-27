// Astra's own bundle (tools/astra.mjs), and that nobody has any of it until they open Astra.
import { test, type TestContext } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, relative } from 'node:path';
import { ASTRA_MOST, astra } from '../astra.mjs'; import { MOST, root, run } from '../build.mjs';

const folder = (t: TestContext) => { const dir = mkdtempSync(join(tmpdir(), 'astra-')); t.after(() => rmSync(dir, { recursive: true, force: true })); return dir; };

test('it’s made whole, each file named after what’s in it, and it says which it is', { timeout: 60_000 }, async (t) => {
  const out = folder(t), said: string[] = [], made = await astra({ out, say: (x: string) => { said.push(x); } }), { all, ...files } = made, read = (f: string) => readFileSync(join(out, f), 'utf8');
  assert.deepEqual(all, readdirSync(join(out, 'assets/astra')).sort().map((f) => `/assets/astra/${f}`)); assert.deepEqual(Object.keys(files), ['entry', 'scene', 'reader', 'phone', 'css', 'coast', 'pass']); for (const f of Object.values(files)) assert.ok(all.includes(f), f);
  // (as the front door, and public/sw.js, know a file that never changes)
  for (const f of all) assert.match(f, /^\/assets\/astra\/[\w-]+-[A-Z2-7]{8}\.(js|css|webp)$/);
  for (const f of all.filter((x) => x.endsWith('.js'))) for (const [, to] of read(f).matchAll(/(?:from|import)\s*\(?\s*"\.\/([\w-]+\.js)"/g)) assert.ok(all.includes(`/assets/astra/${to}`), `${f} asks for ${to}`);
  const self = /-(\w{8})\.js$/.exec(files.entry)![1]!; assert.ok(read(files.entry).includes(`"${self}"`), 'its BUILD is its own name'); assert.ok(!all.some((f) => f.endsWith('.js') && read(f).includes('__ASTRA_BUILD__')));
  const css = read(files.css); assert.ok(css.lastIndexOf('var(--lime)') > css.indexOf('.al-hud'), 'ours comes after the engine’s'); assert.doesNotMatch(css, /@import|url\(/);
  assert.deepEqual([files.coast, files.pass].map((f) => readFileSync(join(out, f)).subarray(8, 12).toString()), ['WEBP', 'WEBP']); assert.match(said.join(), /^Astra: \d+ KB of script/);
  assert.deepEqual(await astra({ out: folder(t) }), made, 'and it’s the same made again');
});
test('it can’t grow without someone saying so', { timeout: 60_000 }, async (t) => {
  assert.ok(ASTRA_MOST <= 600_000); const out = folder(t); await assert.rejects(astra({ out, most: 100_000 }), /^Error: Astra is \d+ KB of script, over the 100 KB it may be/); await assert.rejects(astra({ out, phoneMost: 10_000 }), /The phone beside a ride is \d+ KB/); assert.deepEqual(readdirSync(out), [], 'and nothing’s written');
});
test('a first visit has none of it, and neither has a device that’s never opened it', { timeout: 120_000 }, async (t) => {
  const out = join(folder(t), 'public'), { files, loads } = await run({ out, alone: true, say: () => {} }) as { files: string[]; loads: number }, read = (f: string) => readFileSync(join(out, f), 'utf8'); assert.ok(loads < MOST, `${loads}`);
  assert.deepEqual(files.filter((f) => f.includes('astra/')), []); for (const f of ['index.html', 'sw.js']) assert.doesNotMatch(read(f), /assets\/astra\/[\w-]+-[A-Z2-7]{8}/, f);
  const first = [...read('index.html').matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]!); assert.ok(first.length); for (const f of first) assert.doesNotMatch(read(f), /assets\/astra\/|Set up ride/, f);
});
test('the app’s own screens are told where it is', { timeout: 120_000 }, async (t) => {
  const dir = folder(t), out = join(dir, 'public'), start = join(dir, 'start.ts'); writeFileSync(start, `import { files } from ${JSON.stringify(join(root, 'app/src/screens/astra/files.ts'))};\nconsole.log(files);\n`);
  const { files } = await run({ out, quick: true, alone: true, entry: relative(root, start), say: () => {} }) as { files: string[] }, told = files.filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(out, f), 'utf8')).join(), made = readdirSync(join(out, 'assets/astra')); assert.ok(made.length > 10); for (const f of made) assert.ok(told.includes(`"/assets/astra/${f}"`), f);
});
