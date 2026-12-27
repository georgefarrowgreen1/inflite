// Where the engine meets everything else: it asks its host, and nobody else.
import test from 'node:test'; import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process'; import { readFileSync, readdirSync } from 'node:fs'; import { resolve } from 'node:path';
import { build } from 'esbuild';

const HERE = resolve(import.meta.dirname, '../..'), engine = Object.fromEntries(readdirSync(`${HERE}/engine`, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => [f, readFileSync(`${HERE}/engine/${f}`, 'utf8')]));
const made = async (entry, o = {}) => (await build({ entryPoints: [`${HERE}/${entry}`], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, metafile: true, logLevel: 'silent', ...o }));
const from = (m) => Object.keys(m.metafile.inputs).map((f) => resolve(f)).filter((f) => f.startsWith(HERE)).map((f) => f.slice(HERE.length + 1));

test('nothing in the engine knows an address, a server or a database', () => {
  const found = Object.entries(engine).flatMap(([f, text]) => text.split('\n').flatMap((l, i) => /\bfetch\s*\(|\bWebSocket\b|\bXMLHttpRequest\b|\bEventSource\b|sendBeacon|\/api\/|inflite\.ai|import\.meta\.url|indexedDB/.test(l) ? [`${f}:${i + 1}: ${l.trim().slice(0, 120)}`] : []));
  assert.deepEqual(found, []); assert.ok(Object.keys(engine).length > 40);
});
test('it takes its own files, the rules and training’s sums, and nothing else', () => {
  for (const [f, text] of Object.entries(engine)) for (const [, name] of text.matchAll(/(?:^|[;\s}])(?:import|export)\b[^'"`;]*?from\s*['"]([^'"]+)['"]/g)) assert.match(name, /^(\.\.?\/|@inflite\/fit$)/, `${f} takes ${name}`);
});
test('each way in can be put together, with every name it asks for there', async () => {
  for (const f of ['index.js', 'engine/alpine-scene.js', 'engine/reader.js', 'engine/phone.js']) { const m = await made(f); assert.deepEqual([m.errors, m.warnings.filter((w) => /import/.test(w.id))], [[], []], f); }
});
test('the phone beside the ride gets none of the world, and it stays small', async () => {
  const m = await made('engine/phone.js'), size = m.outputFiles[0].text.length; for (const f of ['engine/alpine.js', 'engine/alpine-scene.js', 'engine/ride-recorder.js', 'engine/alpine-wgsl.js']) assert.ok(!from(m).includes(f), f);
  assert.ok(size < 220_000, `${size} bytes`);
});
test('the rules can be read by a service: no page, no road, none of the engine', async () => {
  for (const f of readdirSync(`${HERE}/rules`).filter((x) => x.endsWith('.js'))) {
    const m = await made(`rules/${f}`, { minify: false }); assert.deepEqual(from(m).filter((x) => !x.startsWith('rules/')), [], f); assert.doesNotMatch(m.outputFiles[0].text, /\b(document|window|localStorage)\s*[.[]/, f);
  }
});
test('what it says is InFlite’s: friends, not followers, and none of the older names', () => {
  for (const [f, text] of Object.entries(engine)) for (const [, said] of text.replace(/^\s*\/\/.*$/gm, '').matchAll(/"((?:[^"\\\n]|\\.)*)"/g)) assert.doesNotMatch(said, /mutual|Fitness \+|open Companion|licence|Astra account|cloud (setup|copy)/i, `${f}: ${said}`);
});
test('its own workers find themselves: the host says where, and a worker starts another like it', async () => {
  const { files, sceneAt } = await import('../../engine/files.js'); assert.equal(sceneAt(), undefined);
  globalThis.location = { href: 'https://day.example/assets/scene.js' }; try { assert.equal(sceneAt(), 'https://day.example/assets/scene.js'); files.scene = '/assets/astra/scene.js'; assert.equal(sceneAt(), '/assets/astra/scene.js'); } finally { delete files.scene; delete globalThis.location; }
});
test('the parts of it that say their types keep to them', () => {
  const r = spawnSync(process.execPath, [resolve(HERE, '../../node_modules/typescript/bin/tsc'), ...'--ignoreConfig --noEmit --allowJs --checkJs false --strict --skipLibCheck --target es2022 --module esnext --moduleResolution bundler --allowImportingTsExtensions --lib es2023,dom,webworker'.split(' '), ...['astra-contract', 'astra-ride-core'].map((f) => `${HERE}/engine/${f}.js`)], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr);
});
