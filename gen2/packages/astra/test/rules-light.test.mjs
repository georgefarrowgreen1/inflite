// A service reads these for every pose and every race, so none of them may bring the engine, a page or the roads' own shapes with it.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readdirSync, readFileSync, statSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const at = new URL('../rules/', import.meta.url), files = readdirSync(at).filter((f) => f.endsWith('.js'));

test('nothing here leans on anything but the rest of what’s here', () => {
  assert.ok(files.includes('position.js') && files.includes('progress.js')); for (const f of files) { const text = readFileSync(new URL(f, at), 'utf8'); for (const [, from] of text.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) assert.match(from, /^\.\/[\w-]+\.js$/, `${f} asks for ${from}`); assert.ok(files.every((g) => statSync(new URL(g, at)).size < 40_000), f); assert.ok(statSync(new URL(f.replace(/js$/, 'd.ts'), at)).size > 0, `${f} says what it gives`); }
});
test('they load with no page to load into, and quickly', () => {
  const script = `for (const k of ['document', 'window', 'navigator', 'localStorage', 'fetch', 'WebSocket']) Object.defineProperty(globalThis, k, { get() { throw new Error('it asked for ' + k); } }); const t = performance.now(), all = await Promise.all(${JSON.stringify(files.map((f) => new URL(f, at).href))}.map((f) => import(f))); console.log(JSON.stringify({ ms: performance.now() - t, all: all.map((m) => Object.keys(m).length), used: process.memoryUsage().heapUsed }));`;
  const said = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', cwd: fileURLToPath(at), timeout: 30_000 })); assert.ok(said.all.every((n) => n > 0)); assert.ok(said.ms < 2000, `${said.ms} ms`); assert.ok(said.used < 30e6, `${said.used} bytes`);
});
