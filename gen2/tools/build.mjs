// Builds the app into services/web/public, ready for the front door to serve:  node tools/build.mjs [--out dir] [--quick]
//   Scripts are split by screen and named after what's in them. Styles come from packages/ui and nowhere else. The
//   contract's checking library never ships: what the browser needs of it is worked out here (packages/client/src/facts.ts).
//   --quick: for working on the app. Not minified, and without the first generation's largest files: Hive's engine and Chat's client.
import { build } from 'esbuild'; import { gzipSync } from 'node:zlib'; import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'; import { dirname, join, relative, resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
import { styles } from './styles.mjs';

export const root = resolve(import.meta.dirname, '..'), PUBLIC = join(root, 'services/web/public');
/** The most script a first visit may load, compressed, in bytes. */
export const MOST = 60_000;
const LEAVE = ['index.html', 'manifest.webmanifest', 'sw.js', 'theme.js'];

/** Replaces facts.ts and scopes.ts, which read the whole contract, with what they come to. */
export const facts = { name: 'facts', setup(b) {
  b.onLoad({ filter: /packages[\\/]client[\\/]src[\\/](?:facts|scopes)\.ts$/ }, async ({ path }) => { const f = await import(pathToFileURL(path)); return { loader: 'js', contents: Object.entries(f).map(([k, v]) => `export const ${k} = ${JSON.stringify(v)};`).join('\n') }; });
} };
/** Everything an output loads before it can run: itself, and what it imports without being asked to later. */
export function firstOf(outputs, entry) { const seen = new Set(), visit = (f) => { if (seen.has(f) || !outputs[f]) return; seen.add(f); for (const i of outputs[f].imports) if (i.kind === 'import-statement' && !i.external) visit(i.path); }; visit(entry); return [...seen]; }
/** The ground colour, light and dark, from the design tokens. */
export function ground() { const m = /--ground:\s*light-dark\((#[0-9a-f]{3,8}),\s*(#[0-9a-f]{3,8})\)/i.exec(readFileSync(join(root, 'packages/ui/src/tokens.css'), 'utf8')); if (!m) throw new Error('packages/ui/src/tokens.css has no --ground: light-dark(…).'); return { light: m[1], dark: m[2] }; }
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
/** The end of a file's name, from what's in it: eight letters, which is what services/web keeps for good. */
const eight = (x) => [...createHash('sha256').update(x).digest().subarray(0, 8)].map((b) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[b & 31]).join('');
const kb = (n) => `${(n / 1000).toFixed(1)} KB`, hash = (s) => createHash('sha256').update(s).digest('hex').slice(0, 12);

/* ---- from the first generation ---- */
/** A module and everything it imports by a path of its own, copied as they are. */
function closure(from, first, to) {
  const seen = new Set(), visit = (f) => {
    if (seen.has(f)) return; seen.add(f); const file = join(from, f); if (!existsSync(file)) throw new Error(`${f} isn’t in ${from}.`); mkdirSync(dirname(join(to, f)), { recursive: true }); cpSync(file, join(to, f));
    for (const [, p] of readFileSync(file, 'utf8').matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|new URL\(\s*)["'](\.{1,2}\/[^"'?]+\.m?js)["']/g)) visit(join(dirname(f), p));
  }; for (const f of first) visit(f); return seen.size;
}
/** Only inside that frame: our own ground shows through, and nothing is left for the first generation's header or dock. */
const BARE = 'html, body { background: transparent !important; } body { min-height: 0; padding: 0; overflow-x: clip; } #stage > .view { margin-inline: auto; padding-block: 4px 24px; } #stage > .view[hidden] { display: none; } @media (max-width: 699.98px) { #stage > .view { padding-bottom: calc(104px + env(safe-area-inset-bottom)); } }\n';
/** What its Fitness needs around it in a frame of ours (tools/gen1-frame): the framework it was written for, its page's styles and its icons. */
export function gen1Frame(out, { today = resolve(root, '../today/public') } = {}) {
  const to = join(out, 'assets/gen1'), app = readFileSync(join(today, 'app.js'), 'utf8'), of = (name) => { const m = new RegExp(`^  const ${name} = (\\{[\\s\\S]*?\\})(?=;$)`, 'm').exec(app); if (!m) throw new Error(`The first generation’s app.js no longer has its ${name}: tools/build.mjs gen1Frame.`); return m[1]; };
  mkdirSync(to, { recursive: true }); closure(today, ['roof/ui.js', 'roof/sheet.js', 'roof/toast.js', 'roof/modules.js'], to); for (const f of ['app.css', 'roof/roof.css', 'roof/controls.css']) cpSync(join(today, f), join(to, f));
  writeFileSync(join(to, 'glyphs.js'), `// From the first generation's app.js, by tools/build.mjs\nexport const glyphs = ${of('GLYPHS')};\nexport const also = ${of('ALSO')};\n`); cpSync(join(root, 'tools/gen1-frame/host.js'), join(to, 'host.js')); writeFileSync(join(to, 'frame.css'), BARE);
}
/** Hive's own modules: small, and what Ask is built on. */
export function hiveFiles(out, { today = resolve(root, '../today/public') } = {}) { for (const d of ['roof', 'local']) cpSync(join(today, 'hive', d), join(out, 'hive', d), { recursive: true }); }
/** Hive runs on the device from files on this address, at the addresses they expect of each other; and so does Chat's own client. */
export async function gen1Files(out, { today = resolve(root, '../today/public'), chat = resolve(process.env.GF_ROOT ?? resolve(root, '../../georgefarrowgreen'), 'pigeon') } = {}) {
  const said = [];
  hiveFiles(out, { today });
  const { buildLocalRuntime } = await import(pathToFileURL(resolve(root, '../tools/hive-local-assets.mjs'))); buildLocalRuntime(out);
  for (const v of readdirSync(join(today, 'assets/hive-local'))) cpSync(join(today, 'assets/hive-local', v), join(out, 'assets/hive-local', v), { recursive: true });
  said.push('Hive');
  if (existsSync(chat)) { const n = closure(chat, ['roof/core.js', 'roof/service.js'], join(out, 'chats')); said.push(`Chat’s client (${n} files)`); } else said.push('not Chat’s client: its repository isn’t beside this one (set GF_ROOT)');
  return said;
}

/** The rain map, copied as it is: its files find each other by address, so they're never bundled, and share one folder named after all of them. Its address. */
export function radarFiles(out, { from = join(root, 'packages/radar/src') } = {}) {
  const all = walk(from).filter((f) => !f.endsWith('.ts')).map((f) => relative(from, f).replaceAll('\\', '/')).sort(), at = `/assets/radar-${eight(all.map((f) => `${f} ${hash(readFileSync(join(from, f)))}`).join('\n'))}/`;
  for (const f of all) { mkdirSync(dirname(join(out, at, f)), { recursive: true }); cpSync(join(from, f), join(out, at, f)); } return at;
}

/** `entry`: another way in, for tests that need to reach what the app is made of. */
export async function run({ out = PUBLIC, quick = false, entry: start = 'app/src/main.tsx', say = console.log } = {}) {
  mkdirSync(dirname(out), { recursive: true }); const tmp = mkdtempSync(join(dirname(out), '.public-')), assets = join(tmp, 'assets'); mkdirSync(assets);
  try {
    // (not in `files`, below: the service worker would fetch all of a map on the first visit, and it's no use with no connection)
    const map = radarFiles(tmp);
    const js = await build({
      absWorkingDir: root, entryPoints: { app: start }, bundle: true, splitting: true, format: 'esm', platform: 'browser', target: ['es2022', 'chrome111', 'safari16.4', 'firefox114'], jsx: 'automatic', jsxImportSource: 'preact',
      minify: !quick, metafile: true, outdir: assets, entryNames: '[name]-[hash]', chunkNames: '[name]-[hash]', define: { INFLITE_VERSION: JSON.stringify(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version), INFLITE_RADAR: JSON.stringify(map), 'process.env.NODE_ENV': quick ? '"development"' : '"production"' }, legalComments: 'none', plugins: [facts], external: ['/hive/*', '/chats/*', '/gen1/*', '/assets/radar-*'], logLevel: 'error',
    });
    const css = await build({ stdin: styles(), bundle: true, minify: !quick, outfile: join(assets, 'ui.css'), entryNames: '[name]-[hash]', write: false, logLevel: 'error' });
    const named = (name, ext, text) => { const f = `/assets/${name}-${eight(text)}.${ext}`; writeFileSync(join(tmp, f), text); return f; };
    const style = named('ui', 'css', css.outputFiles[0].text), src = join(root, 'app/public'), read = (f) => readFileSync(join(src, f), 'utf8');
    // (in the page itself, so that it's there when nothing else is. It may hold no </script>)
    const inside = (await build({ stdin: { contents: `import './app/public/theme.js'; import './packages/ui/src/opening.ts';`, resolveDir: root }, bundle: true, format: 'iife', platform: 'browser', target: ['es2022', 'chrome111', 'safari16.4', 'firefox114'], minify: true, write: false, legalComments: 'none', logLevel: 'error' })).outputFiles[0].text.trim(); if (/<\/script|<!--/i.test(inside)) throw new Error('What’s written into the page would end its own script.');
    // (what reads a chat's notice, for the service worker alone. It isn't in `files`: a browser keeps what a worker imports with the worker itself)
    const noted = (await build({ absWorkingDir: root, entryPoints: ['app/src/sw-chat.ts'], bundle: true, format: 'iife', platform: 'browser', target: ['es2022', 'chrome111', 'safari16.4', 'firefox114'], minify: !quick, metafile: true, write: false, legalComments: 'none', plugins: [facts], logLevel: 'error' })), chat = named('sw-chat', 'js', noted.outputFiles[0].text);
    // (one import of a type written as a value would bring the whole contract and its library with it)
    const stowed = [...Object.keys(js.metafile.inputs), ...Object.keys(noted.metafile.inputs)].filter((f) => /node_modules\/zod\/|packages\/contract\/src\/routes\.ts$/.test(f)); if (stowed.length) throw new Error(`The browser’s script has the contract’s own code in it: ${stowed[0]}. Import its types with “import type”.`);
    for (const f of readdirSync(src)) if (!LEAVE.includes(f)) cpSync(join(src, f), join(tmp, f), { recursive: true });

    const outputs = js.metafile.outputs, url = (f) => `/${relative(tmp, join(root, f))}`, entry = Object.keys(outputs).find((f) => outputs[f].entryPoint === start), first = firstOf(outputs, entry), { light, dark } = ground();
    writeFileSync(join(tmp, 'index.html'), read('index.html').replace(/<!-- colours:.*-->/, `<meta name="theme-color" media="(prefers-color-scheme: light)" content="${light}">\n<meta name="theme-color" media="(prefers-color-scheme: dark)" content="${dark}">`)
      .replace(/<!-- files:.*-->/, () => `<script>${inside}</script>\n<link rel="stylesheet" href="${style}">\n${first.filter((f) => f !== entry).map((f) => `<link rel="modulepreload" href="${url(f)}">\n`).join('')}<script type="module" src="${url(entry)}"></script>`));
    writeFileSync(join(tmp, 'manifest.webmanifest'), JSON.stringify({ ...JSON.parse(read('manifest.webmanifest')), background_color: light, theme_color: light }));
    const files = ['/', '/manifest.webmanifest', '/icon.svg', '/icon-180.png', '/icon-192.png', style, ...Object.keys(outputs).map(url)].sort();
    const version = hash([...files.slice(1).map((f) => readFileSync(join(tmp, f))), readFileSync(join(tmp, 'index.html')), read('sw.js'), chat].map((x) => hash(x)).join());
    writeFileSync(join(tmp, 'sw.js'), read('sw.js').replace("'__VERSION__'", JSON.stringify(version)).replace("'__CHAT__'", JSON.stringify(chat)).replace('__FILES__', JSON.stringify(files)));

    const size = (f) => gzipSync(readFileSync(join(root, f)), { level: 9 }).length, html = readFileSync(join(tmp, 'index.html'), 'utf8'), [whole, bare] = [html, html.replace(inside, () => '')].map((x) => gzipSync(x, { level: 9 }).length), added = whole - bare, loads = first.reduce((n, f) => n + size(f), added), names = Object.fromEntries(Object.entries(outputs).flatMap(([f, o]) => { const m = /^app\/src\/(?:screens\/)?([\w-]+)\.tsx?$/.exec(o.entryPoint ?? ''); return m && f !== entry ? [[m[1], firstOf(outputs, f).filter((x) => !first.includes(x)).reduce((n, x) => n + size(x), 0)]] : []; }));
    say(`First load: ${kb(loads)} of script, ${kb(gzipSync(readFileSync(join(tmp, style)), { level: 9 }).length)} of styles, compressed. The most is ${kb(MOST)}.`);
    say(`Then: ${Object.entries(names).sort(([, a], [, b]) => b - a).map(([n, s]) => `${n} ${kb(s)}`).join(', ')}.`);
    say(`For the service worker, when a chat has a notice: ${kb(gzipSync(readFileSync(join(tmp, chat)), { level: 9 }).length)}.`);
    if (!quick && loads > MOST) { const worst = Object.entries(outputs[entry].inputs).concat(...first.map((f) => Object.entries(outputs[f].inputs))).sort(([, a], [, b]) => b.bytesInOutput - a.bytesInOutput).slice(0, 8).map(([f, i]) => `  ${kb(i.bytesInOutput)}  ${f}`); throw new Error(`The first load is ${kb(loads)} of script, over the ${kb(MOST)} it may be. The largest parts, before compressing:\n${[...new Set(worst)].join('\n')}`); }
    gen1Frame(tmp); if (quick) hiveFiles(tmp); else say(`From the first generation: ${(await gen1Files(tmp)).join(', ')}.`);
    rmSync(out, { recursive: true, force: true }); renameSync(tmp, out);
    say(`Built ${version}: ${walk(out).length} files, ${(walk(out).reduce((n, f) => n + statSync(f).size, 0) / 1e6).toFixed(1)} MB, in ${relative(process.cwd(), out) || out}.`);
    return { version, loads, files, names };
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
if (import.meta.main) {
  const a = process.argv.slice(2), i = a.indexOf('--out');
  await run({ quick: a.includes('--quick'), ...(i < 0 ? {} : { out: resolve(a[i + 1]) }) }).catch((e) => { console.error(e.message); process.exitCode = 1; });
}
