// The turns that keep heavy work from piling up, tried between real processes, and that none of the tests are left out.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { spawn } from 'node:child_process'; import { existsSync, globSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, matchesGlob, resolve } from 'node:path';
import { turn } from '../turns.mjs'; import { nameOf } from '../shots.mjs';
const here = (t: { after(f: () => void): void }) => { const dir = mkdtempSync(join(tmpdir(), 'turns-')); t.after(() => rmSync(dir, { recursive: true, force: true })); return dir; }, soon = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('two at once, and the third waits for one of them', async (t) => {
  const dir = here(t), a = await turn({ dir, every: 20 }), b = await turn({ dir, every: 20 }); let told = 0; const third: (() => void)[] = [], c = turn({ dir, every: 20, waiting: () => told++ }).then((x) => { third.push(x); }); await soon(120); assert.equal(third.length, 0); assert.equal(told, 1, 'said once');
  a(); await c; assert.equal(third.length, 1); b(); third[0]!(); assert.deepEqual(readdirSync(dir), []);
});
test('one left by something that’s gone, or gone quiet, is taken over, and a live one isn’t', async (t) => {
  const dir = here(t), f = join(dir, 'turn-1'), gone = spawn(process.execPath, ['-e', '']); await new Promise((r) => gone.on('exit', r));
  writeFileSync(f, `${gone.pid} 1 1`); const a = await turn({ dir, most: 1, every: 20 }); a(); assert.ok(!existsSync(f));
  writeFileSync(f, `${process.ppid} 1 1`); let mine = false; const wait = turn({ dir, most: 1, every: 20, stale: 60_000 }).then((back) => { mine = true; return back; }); await soon(120); assert.equal(mine, false, 'its owner is running'); utimesSync(f, new Date(0), new Date(0)); (await wait)();
});
test('never more than two among several processes', { timeout: 30_000 }, async (t) => {
  const dir = here(t), log = here(t), code = `const { turn } = await import(${JSON.stringify(resolve(import.meta.dirname, '../turns.mjs'))}); const { writeFileSync, rmSync, readdirSync } = await import('node:fs'); const back = await turn({ dir: ${JSON.stringify(dir)}, every: 15 }); const f = ${JSON.stringify(log)} + '/' + process.pid; writeFileSync(f, ''); const n = readdirSync(${JSON.stringify(log)}).length; await new Promise((r) => setTimeout(r, 60)); rmSync(f); back(); process.exit(n > 2 ? 1 : 0);`;
  const ends = await Promise.all(Array.from({ length: 6 }, () => new Promise((r) => spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: 'inherit' }).on('exit', r)))); assert.deepEqual(ends, [0, 0, 0, 0, 0, 0]); assert.deepEqual(readdirSync(dir), []);
});
test('a photograph is named after its address', () => { assert.deepEqual(['/', '/people', '/item/{dinner}', '/library?kind=note'].map(nameOf), ['day', 'people', 'item-dinner', 'library-kind-note']); });
test('npm test runs every test there is, Hive’s own too', () => {
  const root = resolve(import.meta.dirname, '../..'), { scripts } = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { scripts: Record<string, string> }, run = [...`${scripts.test} ${scripts['test:e2e']}`.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
  const all = globSync(['{packages,services,connectors,tools,app,tests}/**/*.test.*'], { cwd: root, exclude: (f) => /node_modules|\/vendor/.test(String(f)) }); assert.ok(all.length > 60);
  // (Hive's come from the first generation as they are, which is as .mjs)
  assert.deepEqual([...all, 'packages/hive/test/hive-voice.test.mjs'].filter((f) => !run.some((g) => matchesGlob(f, g))), []);
});
