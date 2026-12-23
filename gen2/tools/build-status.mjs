// Makes what the status page serves, services/status/public:  node tools/build-status.mjs
//   Its pages are drawn by the Worker, so this is only what goes round them: one stylesheet, the script, the worker that keeps them, and icons.
//   Nothing in it comes from InFlite's own build, and it's quick, as wrangler runs it each time.
import { buildSync } from 'esbuild'; import { gzipSync } from 'node:zlib'; import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { basename, join, resolve } from 'node:path';
import { firstOf, ground } from './build.mjs';
import { styles } from './styles.mjs';

const root = resolve(import.meta.dirname, '..'), at = (f) => join(root, 'services/status/client', f);
/** The most script a page may load by itself, compressed, in bytes. What a press opens comes when it's pressed. */
export const MOST = 15_000;
// (what the page, its chart and its sheets are drawn with. A part that's used there and looks bare wants its own sheet in this list)
const SHEETS = ['tokens', 'ui', 'more/parts', 'more/b1', 'more/day', 'more/chart', 'more/status'], ICONS = ['icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];
const size = (x) => gzipSync(x, { level: 9 }).length, kb = (n) => `${(n / 1000).toFixed(1)} KB`;

export function build(to = resolve(root, 'services/status/public'), say = () => {}) {
  rmSync(to, { recursive: true, force: true }); mkdirSync(to, { recursive: true }); const how = { bundle: true, minify: true, write: false, outdir: to, target: 'es2022', jsx: 'automatic', jsxImportSource: 'preact', logLevel: 'error', absWorkingDir: root,
    // (what the page shares with the Worker, how a day's worked out and said, stands beside what only the Worker does: that logs with this, and it brings the whole contract)
    alias: { '@inflite/server': 'data:text/javascript,export const faultOf = () => ({})' } };
  const keep = (o) => { for (const f of o.outputFiles) writeFileSync(f.path, f.contents); return Object.fromEntries(o.outputFiles.map((f) => [basename(f.path), f.contents])); };
  const js = buildSync({ ...how, entryPoints: [at('page.ts')], format: 'esm', splitting: true, entryNames: '[name]-[hash]', chunkNames: '[name]-[hash]', metafile: true }), scripts = keep(js), of = (end) => Object.entries(js.metafile.outputs).find(([, o]) => o.entryPoint?.endsWith(end))?.[0], page = of('client/page.ts');
  const { resolveDir } = styles(), css = keep(buildSync({ ...how, stdin: { contents: SHEETS.map((s) => `@import './${s}.css';`).join(''), resolveDir, loader: 'css', sourcefile: 'status.css' }, entryNames: 'status-[hash]' })), [style] = Object.keys(css);
  const loads = (f) => firstOf(js.metafile.outputs, f), weight = (all) => all.reduce((n, f) => n + size(scripts[basename(f)]), 0), first = weight(loads(page)); if (first > MOST) throw new Error(`The status page loads ${kb(first)} of script by itself. The most is ${kb(MOST)}.`);
  for (const f of ICONS) cpSync(join(root, 'app/public', f), join(to, f)); const { light, dark } = ground();
  writeFileSync(join(to, 'manifest.webmanifest'), JSON.stringify({ id: '/', name: 'InFlite status', short_name: 'Status', description: 'Whether InFlite is working.', lang: 'en-GB', start_url: '/', scope: '/', display: 'standalone', background_color: light, theme_color: light, icons: [...['192', '512'].map((n) => ({ src: `/icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png' })), { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }, { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }] }));
  const files = [...new Set([page, of('sheets.tsx'), of('times.tsx')].flatMap(loads).map((f) => basename(f))), style].sort().concat('icon.svg', 'icon-192.png').map((f) => `/${f}`), version = createHash('sha256').update(files.join()).digest('hex').slice(0, 12);
  keep(buildSync({ ...how, entryPoints: [at('sw.ts')], format: 'iife', entryNames: '[name]', define: { FILES: JSON.stringify(files), VERSION: JSON.stringify(version) } }));
  // (what the Worker writes in each page. It's asked for by the Worker alone, and served to nobody)
  writeFileSync(join(to, 'made.json'), JSON.stringify({ css: `/${style}`, js: `/${basename(page)}`, light, dark })); writeFileSync(join(to, 'robots.txt'), 'User-agent: *\nDisallow: /owner\n');
  const later = (f) => weight(loads(of(f)).filter((x) => !loads(page).includes(x))); say(`The status page: ${kb(first)} of script, ${kb(size(css[style]))} of styles, compressed. Then its sheets ${kb(later('sheets.tsx'))} and its chart ${kb(later('times.tsx'))}.`); return to;
}
if (import.meta.main) build(undefined, console.log);
