// What Ask runs on (packages/hive): all of it is here, at the addresses it has always had, so that a model somebody has already
// fetched still opens; and Ask is built and answers with nothing of the first generation's beside this folder.
import { after, before, test } from 'node:test'; import assert from 'node:assert/strict'; import { spawnSync } from 'node:child_process'; import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '../..'), HIVE = join(root, 'packages/hive'), ENGINE = '/assets/hive-local/4.0.0/';
const listed = (dir: string): string[] => readdirSync(dir, { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).map((e) => `/${relative(dir, join(e.parentPath, e.name))}`).sort(), sha = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
/** Everything it's made of, by address. */
const MODULES = ['local/download', 'local/engine', ...['intent', 'local-capabilities', 'local-data', 'local-device', 'local-history', 'local-intelligence', 'local-model', 'local-private', 'local-prompt-cache', 'local-recovery', 'local-router', 'local-specialists', 'local-storage', 'local-sync-keys', 'local-tool', 'local-voice', 'local-weights', 'weather-intent'].map((m) => `roof/${m}`)].map((m) => `/hive/${m}.js`);
/** …and its engine. What's copied, or kept on a device, is the same bytes for good; the rest is made from the packages that go with it. */
const MADE: Record<string, string | null> = {
  'compat.wasm': '6c5445f579a152c19ccad65aacebb57084d1db2f1b87ad473fa3acc0051ac72f', 'english.json': 'bff370adfd69f413d88d513e7f93104d57f6f812fdc11000805fdb59033fc144', 'hash.js': null, 'lfm-license.txt': null, 'licenses.txt': null,
  'spelling.js': null, 'tone.js': null, 'tone.json': '2899cb100747940ebf0558abffb35270c942a24376fdaa9ba4530b23fd709841', 'wllama.js': 'f022676cfcef2f631c86746f0dc5ba422f33cdc3f734286d6d23b492f904e5bf', 'wllama.wasm': 'b012436a101ede8c877f2d26644c3181429d4fb8da4fd90c356110d86bfd74a6',
};
const out = mkdtempSync(join(tmpdir(), 'hive-')), built = join(out, 'built');
before(async () => { const { hiveFiles, hiveEngine } = await import(join(root, 'tools/build.mjs')) as { hiveFiles(out: string): void; hiveEngine(out: string): Promise<void> }; hiveFiles(built); await hiveEngine(built); });
after(() => rmSync(out, { recursive: true, force: true }));

test('every address there was is still there, no others, and what’s copied or kept is the same bytes', () => {
  assert.deepEqual(listed(built), [...MODULES, ...Object.keys(MADE).map((f) => ENGINE + f)].sort());
  for (const [file, want] of Object.entries(MADE)) if (want) assert.equal(sha(join(built, ENGINE, file)), want, `${file}: a browser keeps this address for a year, so other bytes need another address (packages/hive/README.md)`);
  const said = readFileSync(join(built, ENGINE, 'licenses.txt'), 'utf8'); for (const who of ['ggml authors', 'Paul Miller', 'Titus Wormer', 'Feross', 'SCOWL', 'Comcast']) assert.ok(said.includes(who), `the licences leave out ${who}`);
});
test('every module one of these asks for is here, and none that nothing asks for', () => {
  const src = readdirSync(join(root, 'app/src'), { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(join(root, 'app/src', f), 'utf8')).join('\n'), ask = [...new Set([...src.matchAll(/\bhive\('(\w+)'[,)]/g)].map((m) => `/hive/roof/local-${m[1]}.js`))]; assert.ok(ask.length >= 9, 'what Ask asks for by name');
  const seen = new Set<string>(), engine = new Set<string>(), visit = (at: string, by: string) => {
    if (seen.has(at)) return; seen.add(at); assert.ok(MODULES.includes(at), `${by} asks for ${at}, which isn’t in packages/hive`);
    for (const [, to] of readFileSync(join(HIVE, at.slice(6)), 'utf8').matchAll(/["'`]((?:\.{1,2}\/|\/)[\w./-]+\.\w+)["'`]/g)) { const { pathname } = new URL(to!, `https://in.example${at}`); if (pathname.startsWith(ENGINE)) engine.add(pathname.slice(ENGINE.length)); else visit(pathname, at); }
  };
  for (const a of ask) visit(a, 'Ask'); assert.deepEqual([...seen].sort(), [...MODULES].sort()); for (const f of engine) assert.ok(f in MADE, f); assert.ok(engine.has('hash.js') && engine.has('wllama.js'));
});
test('what a device has kept is looked for where it was put', async () => {
  const { cacheName, cacheKey, chunkSize, part, settingsKey } = await import(join(HIVE, 'roof/local-storage.js')), { tiers, packs, runtime } = await import(join(HIVE, 'roof/local-model.js'));
  assert.deepEqual(Object.fromEntries(Object.entries(tiers).map(([t, p]) => [t, [cacheName(p), cacheKey(p)]])), {
    compact: ['inflite-hive-weights-compact', '/hive/local/model-7e6f72643caafc9a68256686638c4d7916f2cec76d1df478d4c3ddcd95a6aed4'], standard: ['inflite-hive-weights', '/hive/local/model-b1b3de114215d9507409a662a501a631095a479a419584e8a2ded6304b19b4f5'], plus: ['inflite-hive-weights-plus', '/hive/local/model-3793e1e6e2266919d6e015287221b41100175a98eddaba92e111aed3b05c93c4'] });
  // (a model is kept in pieces. Cut anywhere else, one that’s here, or half here, wouldn’t open)
  assert.deepEqual([...Object.values(tiers), packs.spelling, packs.tone].map((p) => [p.bytes, chunkSize(p)]), [[229312224, 8388608], [730895168, 8388608], [1099627808, 8388608], [605018, 2097152], [118665, 2097152]]); assert.equal(part(packs.tone, 0), `${cacheKey(packs.tone)}/0`);
  assert.equal(runtime, ENGINE); assert.equal(settingsKey, 'inflite-hive-local-preferences'); assert.deepEqual([packs.spelling.url, packs.tone.url], [`${ENGINE}english.json`, `${ENGINE}tone.json`]);
  const kept = MODULES.map((m) => readFileSync(join(HIVE, m.slice(6)), 'utf8')).join('\n'); for (const name of ['ifl:hive:history:v1', 'ifl:hive:prompt:v1', 'ifl:hive:resume:v1', 'ifl:hive:memory:1:']) assert.ok(kept.includes(`"${name}"`), name);
});
test('hash.js gives the known digests, in one go or in pieces', async () => {
  const { sha256 } = await import(`data:text/javascript;base64,${readFileSync(join(built, ENGINE, 'hash.js')).toString('base64')}`), hex = (b: Uint8Array) => Buffer.from(b).toString('hex'), of = (s: string) => new TextEncoder().encode(s);
  for (const [said, want] of [['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'], ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'], ['a'.repeat(1e6), 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0']] as const) { assert.equal(hex(sha256(of(said))), want); const h = sha256.create(); for (let i = 0; i < said.length; i += 65_521) h.update(of(said.slice(i, i + 65_521))); assert.equal(hex(h.digest()), want); }
});
test('both builds of the engine are WebAssembly that can be read', async () => {
  for (const f of ['wllama.wasm', 'compat.wasm']) { const m = await WebAssembly.compile(readFileSync(join(built, ENGINE, f))).catch((e: Error) => e); assert.ok(m instanceof WebAssembly.Module, `${f}: ${String(m)}`); }
});
test('the app builds, and Ask answers, in a copy of gen2 with nothing beside it', { timeout: 180_000 }, () => {
  const to = join(out, 'alone/gen2'), LEFT = /^(node_modules|\.state|test-results|tests)$|^services\/web\/(public|\.public-.*)$|(^|\/)\.wrangler$/; cpSync(root, to, { recursive: true, filter: (f) => !LEFT.test(relative(root, f)) });
  // (its packages are the ones installed here, but its own parts are the copy's)
  const mods = join(to, 'node_modules'), has = join(root, 'node_modules'); mkdirSync(join(mods, '@inflite'), { recursive: true });
  for (const m of readdirSync(has)) if (m !== '@inflite') symlinkSync(join(has, m), join(mods, m)); for (const m of readdirSync(join(has, '@inflite'))) symlinkSync(readlinkSync(join(has, '@inflite', m)), join(mods, '@inflite', m));
  const { NODE_TEST_CONTEXT: _, ...env } = process.env, node = (...args: string[]) => { const r = spawnSync(process.execPath, args, { cwd: to, env: { ...env, GF_ROOT: join(out, 'nowhere') }, encoding: 'utf8' }); return { ok: r.status === 0, said: r.stdout + r.stderr }; };
  const made = join(out, 'alone/app'), b = node('tools/build.mjs', '--alone', '--out', made); assert.ok(b.ok, b.said); assert.deepEqual(listed(made).filter((f) => /^\/(hive|assets\/hive-local|chats|assets\/gen1)\//.test(f)), listed(built)); assert.ok(existsSync(join(made, 'index.html')));
  const t = node('--test', '--test-reporter=tap', 'app/test/ask.test.ts', 'app/test/native.test.ts'); assert.ok(t.ok, t.said); assert.match(t.said, /^# pass [1-9]\d+$/m);
  // (a word list that isn’t the one people have would never match what's kept: that stops a build, and leaves the last one)
  const model = join(to, 'packages/hive/roof/local-model.js'); writeFileSync(model, readFileSync(model, 'utf8').replace('bytes: 605018', 'bytes: 605019')); const bad = node('tools/build.mjs', '--alone', '--out', made); assert.ok(!bad.ok); assert.match(bad.said, /What spelling is made from has changed/); assert.ok(existsSync(join(made, 'index.html')));
});
