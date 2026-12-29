// Builds the app into services/web/public, ready for the front door to serve:  node tools/build.mjs [--out dir] [--quick] [--alone]
//   Scripts are split by screen and named after what's in them. Styles come from packages/ui and nowhere else. The
//   contract's checking library never ships: what the browser needs of it is worked out here (packages/client/src/facts.ts).
//   --quick: for working on the app. Not minified, and without the largest files: Ask's engine, and the first generation's Chat client.
//   --alone: with nothing of the first generation's: not Fitness's frame, nor its Chat client. Never what's sent live.
import { build } from 'esbuild'; import { gzipSync } from 'node:zlib'; import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'; import { dirname, join, relative, resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
import { astra } from './astra.mjs'; import { styles } from './styles.mjs';

export const root = resolve(import.meta.dirname, '..'), PUBLIC = join(root, 'services/web/public');
/** The most script a first visit may load, compressed, in bytes. */
export const MOST = 60_000;
/** The same for what maps are made of here, which isn't any of it. (What draws the land is a file of its own.) */
export const MAPS = 25_000;
const LEAVE = ['index.html', 'manifest.webmanifest', 'sw.js', 'theme.js'];

/** The apps that are at an address of their own as well, by themselves (packages/contract/src/alone.ts). Each is this same app built again with everything
 *  else left out, and has a page, a name, icons (app/alone) and a worker of its own, in a folder that only the front door hands out. `first`: what the
 *  first generation's worker kept at that address. */
const ALONE = { weather: { name: 'Weather', about: 'The forecast for where you are, and your places.', first: '/^wx-/' } };

/** Replaces facts.ts and scopes.ts, which read the whole contract, with what they come to. */
export const facts = { name: 'facts', setup(b) {
  // (all of InFlite: what's asked of alone.ts is written where it's asked, so that what only an app by itself does is left out of a first visit)
  if (b.initialOptions.define?.INFLITE_ALONE === '""') b.onLoad({ filter: /app[\\/]src[\\/].*\.tsx?$/ }, ({ path }) => { const text = readFileSync(path, 'utf8'), at = /^import \{[^}]*\} from '[./]+\/alone\.ts';$/m; return at.test(text) ? { loader: path.endsWith('x') ? 'tsx' : 'ts', contents: text.replace(at, `const NAME = 'InFlite', HOME = '', elsewhere = () => null;`).replace(/\bALONE\b/g, 'INFLITE_ALONE') } : null; });
  b.onLoad({ filter: /packages[\\/]client[\\/]src[\\/](?:facts|scopes)\.ts$/ }, async ({ path }) => { const f = await import(pathToFileURL(path)); return { loader: 'js', contents: Object.entries(f).map(([k, v]) => `export const ${k} = ${JSON.stringify(v)};`).join('\n') }; });
} };
/** Everything an output loads before it can run: itself, and what it imports without being asked to later. */
export function firstOf(outputs, entry) { const seen = new Set(), visit = (f) => { if (seen.has(f) || !outputs[f]) return; seen.add(f); for (const i of outputs[f].imports) if (i.kind === 'import-statement' && !i.external) visit(i.path); }; visit(entry); return [...seen]; }
const MAP = /(^|\/)(packages\/ui\/src\/map|app\/src\/parts\/map)\//;
/** What a build's maps come to, compressed: what's in it from packages/ui/src/map and the app's parts/map, and whether any of what draws them is in the first load. `text` gives an output. */
export function mapsOf(outputs, first, text) {
  const size = (f) => { const { inputs, bytes } = outputs[f], mine = Object.entries(inputs).reduce((n, [i, x]) => n + (MAP.test(i) ? x.bytesInOutput : 0), 0); return mine ? gzipSync(text(f), { level: 9 }).length * mine / bytes : 0; };
  return { bytes: Math.round(Object.keys(outputs).reduce((n, f) => n + size(f), 0)), early: first.flatMap((f) => Object.keys(outputs[f].inputs)).filter((f) => /ui\/src\/map\/(?!theme\.ts)|parts\/map\/(engine|map)\.tsx?$/.test(f)) };
}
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
/** Its Chat's own client, which runs from files on this address, at the addresses they expect of each other. */
export function gen1Files(out, { chat = resolve(process.env.GF_ROOT ?? resolve(root, '../../georgefarrowgreen'), 'pigeon') } = {}) {
  return existsSync(chat) ? [`Chat’s client (${closure(chat, ['roof/core.js', 'roof/service.js'], join(out, 'chats'))} files)`] : ['not Chat’s client: its repository isn’t beside this one (set GF_ROOT)'];
}

/* ---- what Ask runs on ---- */
/** Hive's own modules, as they are: small, and what Ask is built on. */
export function hiveFiles(out) { for (const d of ['roof', 'local']) cpSync(join(root, 'packages/hive', d), join(out, 'hive', d), { recursive: true }); }
/** …and its engine, which runs on the device from this address. */
export async function hiveEngine(out) { (await import('../packages/hive/build.mjs')).buildLocalRuntime(out); }

/** The rain map, copied as it is: its files find each other by address, so they're never bundled, and share one folder named after all of them. Its address. */
export function radarFiles(out, { from = join(root, 'packages/radar/src') } = {}) {
  const all = walk(from).filter((f) => !f.endsWith('.ts')).map((f) => relative(from, f).replaceAll('\\', '/')).sort(), at = `/assets/radar-${eight(all.map((f) => `${f} ${hash(readFileSync(join(from, f)))}`).join('\n'))}/`;
  for (const f of all) { mkdirSync(dirname(join(out, at, f)), { recursive: true }); cpSync(join(from, f), join(out, at, f)); } return at;
}

/** `entry`: another way in, for tests that need to reach what the app is made of. */
/** esbuild leaves a file with nothing in it where all that two others shared was left out, and has both ask for it. It isn't kept or asked for: a site may not serve an empty one, and what asks for it wouldn't start. */
function noEmpty(outputs) {
  const none = Object.keys(outputs).filter((f) => f.endsWith('.js') && !outputs[f].bytes); if (!none.length) return;
  for (const [f, o] of Object.entries(outputs)) if (f.endsWith('.js') && o.imports.some((i) => none.includes(i.path))) {
    let text = readFileSync(join(root, f), 'utf8'); for (const e of none) text = text.replace(new RegExp(`import\\s*"\\./${e.split('/').pop().replaceAll('.', '\\.')}";?\\n?`, 'g'), '');
    for (const e of none) if (text.includes(e.split('/').pop())) throw new Error(`${f} still asks for ${e}, which is empty`); writeFileSync(join(root, f), text); o.imports = o.imports.filter((i) => !none.includes(i.path));
  }
  for (const e of none) { rmSync(join(root, e), { force: true }); delete outputs[e]; }
}
export async function run({ out = PUBLIC, quick = false, alone = false, entry: start = 'app/src/main.tsx', say = console.log } = {}) {
  mkdirSync(dirname(out), { recursive: true }); const tmp = mkdtempSync(join(dirname(out), '.public-')), assets = join(tmp, 'assets'); mkdirSync(assets);
  try {
    // (not in `files`, below: the service worker would fetch all of a map on the first visit, and it's no use with no connection)
    const map = radarFiles(tmp);
    // (nor are these: each is asked for only when it's what the lake looks like. As one string, as below)
    const lakes = join(root, 'app/pictures'), lake = Object.fromEntries(readdirSync(lakes).map((f) => { const b = readFileSync(join(lakes, f)), to = `/assets/${f.replace('.', `-${eight(b)}.`)}`; writeFileSync(join(tmp, to), b); return [f.replace(/^lake-|\.webp$/g, ''), to]; })), { strip, ...lights } = lake;
    const made = await astra({ out: tmp, quick, say });
    const named = (name, ext, text) => { const f = `/assets/${name}-${eight(text)}.${ext}`; writeFileSync(join(tmp, f), text); return f; };
    // (how InFlite looks in the iPhone app, which is all that ever asks for it: app/src/native/skin.ts. It isn't in `files` either)
    const glass = named('glass', 'css', (await build({ entryPoints: [join(root, 'packages/ui/src/glass.css')], bundle: true, minify: !quick, write: false, legalComments: 'none', logLevel: 'error' })).outputFiles[0].text);
    const how = { absWorkingDir: root, bundle: true, format: 'esm', platform: 'browser', target: ['es2022', 'chrome111', 'safari16.4', 'firefox114'], minify: !quick, metafile: true, outdir: assets, entryNames: '[name]-[hash]', legalComments: 'none', plugins: [facts], logLevel: 'error' }, node = { 'process.env.NODE_ENV': quick ? '"development"' : '"production"' };
    // (a worker is a file of its own, made first so that the app knows its name)
    const work = await build({ ...how, entryPoints: { 'fit-work': 'app/src/parts/fit/work.ts' }, define: node }), worker = Object.keys(work.metafile.outputs)[0];
    // (Astra's addresses go in as one string: esbuild gives anything larger a file of its own, which a first visit then loads)
    const scripts = (only) => build({
      ...how, entryPoints: { app: start }, splitting: true, jsx: 'automatic', jsxImportSource: 'preact', chunkNames: '[name]-[hash]', external: ['/hive/*', '/chats/*', '/gen1/*', '/assets/radar-*'],
      define: { ...node, INFLITE_ALONE: JSON.stringify(only), INFLITE_VERSION: JSON.stringify(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version), INFLITE_RADAR: JSON.stringify(map), INFLITE_FIT_WORK: JSON.stringify(`/${relative(tmp, join(root, worker))}`), ASTRA_FILES: JSON.stringify(JSON.stringify(made)), LAKE_FILES: JSON.stringify(JSON.stringify(lights)), LAKE_STRIP: JSON.stringify(strip), GLASS_FILE: JSON.stringify(glass) },
    });
    const js = await scripts(''), by = Object.fromEntries(await Promise.all(Object.keys(ALONE).map(async (id) => [id, await scripts(id)])));
    for (const x of [js, ...Object.values(by)]) noEmpty(x.metafile.outputs);
    const css = await build({ stdin: styles(), bundle: true, minify: !quick, outfile: join(assets, 'ui.css'), entryNames: '[name]-[hash]', write: false, logLevel: 'error' });
    const style = named('ui', 'css', css.outputFiles[0].text), src = join(root, 'app/public'), read = (f) => readFileSync(join(src, f), 'utf8');
    // (in the page itself, so that it's there when nothing else is. It may hold no </script>)
    const inside = (await build({ stdin: { contents: `import './app/public/theme.js'; import './packages/ui/src/opening.ts';`, resolveDir: root }, bundle: true, format: 'iife', platform: 'browser', target: ['es2022', 'chrome111', 'safari16.4', 'firefox114'], minify: true, write: false, legalComments: 'none', logLevel: 'error' })).outputFiles[0].text.trim(); if (/<\/script|<!--/i.test(inside)) throw new Error('What’s written into the page would end its own script.');
    // (what reads a chat's notice, for the service worker alone. It isn't in `files`: a browser keeps what a worker imports with the worker itself)
    const noted = (await build({ absWorkingDir: root, entryPoints: ['app/src/sw-chat.ts'], bundle: true, format: 'iife', platform: 'browser', target: ['es2022', 'chrome111', 'safari16.4', 'firefox114'], minify: !quick, metafile: true, write: false, legalComments: 'none', plugins: [facts], logLevel: 'error' })), chat = named('sw-chat', 'js', noted.outputFiles[0].text);
    // (one import of a type written as a value would bring the whole contract and its library with it)
    const stowed = [js, ...Object.values(by), work, noted].flatMap((x) => Object.keys(x.metafile.inputs)).filter((f) => /node_modules\/zod\/|packages\/contract\/src\/routes\.ts$/.test(f)); if (stowed.length) throw new Error(`The browser’s script has the contract’s own code in it: ${stowed[0]}. Import its types with “import type”.`);
    for (const f of readdirSync(src)) if (!LEAVE.includes(f)) cpSync(join(src, f), join(tmp, f), { recursive: true });

    const url = (f) => `/${relative(tmp, join(root, f))}`, { light, dark } = ground(), mainOf = (outputs) => Object.keys(outputs).find((f) => outputs[f].entryPoint === start), called = (html, id) => id ? html.replaceAll('InFlite', ALONE[id].name) : html;
    /** The page, the name and the worker of one of them, or of InFlite itself. Which files every device keeps, and which version that makes it. */
    const pageOf = ({ metafile: { outputs } }, id = '') => {
      const to = id ? join(tmp, 'alone', id) : tmp, its = id ? join(root, 'app/alone', id) : src, app = ALONE[id], entry = mainOf(outputs), first = firstOf(outputs, entry), next = id ? Object.keys(outputs).filter((f) => ['app/src/alone-page.tsx', `app/src/screens/${id}.tsx`].includes(outputs[f].entryPoint)).flatMap((f) => firstOf(outputs, f)) : [], put = (f, text) => writeFileSync(join(to, f), text); if (id) cpSync(its, to, { recursive: true });
      // (`inflite`: which generation's page this is. sw.js looks for it, to know when an address has gone back to the first. `data-home`: where InFlite is, which the front door writes in. `next`: there's only one screen it can open at, so that's fetched beside what it begins with)
      put('index.html', called(read('index.html'), id).replace(/(name="description" content=")[^"]*/, (x, a) => app ? a + app.about : x).replace(/<!-- colours:.*-->/, `<meta name="inflite" content="2">${id && `\n<meta name="inflite-alone" content="${id}" data-home="__HOME__">`}\n<meta name="theme-color" media="(prefers-color-scheme: light)" content="${light}">\n<meta name="theme-color" media="(prefers-color-scheme: dark)" content="${dark}">`)
        .replace(/<!-- files:.*-->/, () => `<script>${called(inside, id)}</script>\n<link rel="stylesheet" href="${style}">\n${[...new Set([...first, ...next])].filter((f) => f !== entry).map((f) => `<link rel="modulepreload" href="${url(f)}">\n`).join('')}<script type="module" src="${url(entry)}"></script>`));
      put('manifest.webmanifest', JSON.stringify({ ...JSON.parse(readFileSync(join(its, 'manifest.webmanifest'), 'utf8')), background_color: light, theme_color: light }));
      // (InFlite's icon is chosen in Settings, and each has a manifest that differs only in its pictures, so whichever InFlite's put on a phone with it's the same app)
      const icons = id ? [] : readdirSync(join(src, 'icons')); for (const i of icons) { const m = JSON.parse(readFileSync(join(to, 'manifest.webmanifest'), 'utf8')), at = `/icons/${i}`; put(`${at}/manifest.webmanifest`, JSON.stringify({ ...m, icons: m.icons.map((x) => ({ ...x, src: x.src.replace(/^\/icon-/, `${at}/`).replace(/^\/icon\.svg$/, `${at}/light.svg`) })) })); }
      // (nobody's chats are read there, and no training files)
      const own = ['/manifest.webmanifest', '/icon.svg', '/icon-180.png', '/icon-192.png', ...icons.flatMap((i) => ['light.svg', 'dark.svg', 'manifest.webmanifest'].map((f) => `/icons/${i}/${f}`))], files = ['/', ...own, style, ...id ? [] : [url(worker)], ...Object.keys(outputs).map(url)].sort(), notes = id ? '' : chat;
      const version = hash([...files.slice(1).map((f) => readFileSync(join(own.includes(f) ? to : tmp, f))), readFileSync(join(to, 'index.html')), read('sw.js'), notes].map((x) => hash(x)).join());
      put('sw.js', read('sw.js').replace("'__VERSION__'", JSON.stringify(version)).replace("'__CHAT__'", JSON.stringify(notes)).replace("'__APP__'", JSON.stringify(app?.name ?? 'InFlite')).replace("'__FIRST__'", app?.first ?? '/^(inflite-shell-set-|today-app-|roof-)/').replace('__FILES__', JSON.stringify(files)));
      return { outputs, entry, first, files, version };
    };
    const { outputs, entry, first, files, version } = pageOf(js), alones = Object.fromEntries(Object.entries(by).map(([id, x]) => [id, pageOf(x, id)]));

    const size = (f) => gzipSync(readFileSync(join(root, f)), { level: 9 }).length, html = readFileSync(join(tmp, 'index.html'), 'utf8'), [whole, bare] = [html, html.replace(inside, () => '')].map((x) => gzipSync(x, { level: 9 }).length), added = whole - bare, loads = first.reduce((n, f) => n + size(f), added), names = Object.fromEntries(Object.entries(outputs).flatMap(([f, o]) => { const m = /^app\/src\/(?:screens\/)?([\w-]+)\.tsx?$/.exec(o.entryPoint ?? ''); return m && f !== entry ? [[m[1], firstOf(outputs, f).filter((x) => !first.includes(x)).reduce((n, x) => n + size(x), 0)]] : []; }));
    say(`First load: ${kb(loads)} of script, ${kb(gzipSync(readFileSync(join(tmp, style)), { level: 9 }).length)} of styles, compressed. The most is ${kb(MOST)}.`);
    say(`Then: ${Object.entries(names).sort(([, a], [, b]) => b - a).map(([n, s]) => `${n} ${kb(s)}`).join(', ')}.`);
    for (const [id, x] of Object.entries(alones)) { const loads = x.first.reduce((n, f) => n + size(f), added); say(`${ALONE[id].name} by itself: ${kb(loads)} of script to begin with, and ${kb(Object.keys(x.outputs).reduce((n, f) => n + size(f), 0))} kept on a device.`); if (!quick && loads > MOST) throw new Error(`${ALONE[id].name} by itself is ${kb(loads)} of script to begin with, over the ${kb(MOST)} it may be.`); }
    say(`For the service worker, when a chat has a notice: ${kb(gzipSync(readFileSync(join(tmp, chat)), { level: 9 }).length)}.`);
    if (!quick && loads > MOST) { const worst = Object.entries(outputs[entry].inputs).concat(...first.map((f) => Object.entries(outputs[f].inputs))).sort(([, a], [, b]) => b.bytesInOutput - a.bytesInOutput).slice(0, 8).map(([f, i]) => `  ${kb(i.bytesInOutput)}  ${f}`); throw new Error(`The first load is ${kb(loads)} of script, over the ${kb(MOST)} it may be. The largest parts, before compressing:\n${[...new Set(worst)].join('\n')}`); }
    const maps = mapsOf(outputs, first, (f) => readFileSync(join(root, f))); say(`Maps: ${kb(maps.bytes)} of script. The most is ${kb(MAPS)}.`);
    if (!quick && (maps.bytes > MAPS || maps.early.length)) throw new Error(maps.early.length ? `The first load has a map in it: ${maps.early.join(', ')}. A screen brings one with app/src/parts/map/map.tsx, and only a screen’s own file may import that.` : `Maps are ${kb(maps.bytes)} of script, over the ${kb(MAPS)} they may be.`);
    hiveFiles(tmp); if (!quick) await hiveEngine(tmp); if (!alone) { gen1Frame(tmp); if (!quick) say(`From the first generation: ${gen1Files(tmp).join(', ')}.`); }
    rmSync(out, { recursive: true, force: true }); renameSync(tmp, out);
    say(`Built ${version}: ${walk(out).length} files, ${(walk(out).reduce((n, f) => n + statSync(f).size, 0) / 1e6).toFixed(1)} MB, in ${relative(process.cwd(), out) || out}.`);
    return { version, loads, files, names, maps: maps.bytes, alone: Object.fromEntries(Object.entries(alones).map(([id, { files, version }]) => [id, { files, version }])) };
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
if (import.meta.main) {
  const a = process.argv.slice(2), i = a.indexOf('--out');
  await run({ quick: a.includes('--quick'), alone: a.includes('--alone'), ...(i < 0 ? {} : { out: resolve(a[i + 1]) }) }).catch((e) => { console.error(e.message); process.exitCode = 1; });
}
