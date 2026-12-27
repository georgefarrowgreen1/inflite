// Astra's own bundle, made by tools/build.mjs before the app's, so that the app can be told where it is. Its files go in assets/astra/
// under `out`, named after what's in them. They're never in the list every device keeps (app/public/sw.js): one gets them by opening Astra.
//   Gives { entry, scene, reader, phone, css, coast, pass, all }, each an address and `all` every one of them
//   (app/src/screens/astra/files.ts). The engine's BUILD is in the name of `entry`.
import { build } from 'esbuild'; import { createHash } from 'node:crypto'; import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { basename, join, resolve } from 'node:path'; import { gzipSync } from 'node:zlib';

const HERE = resolve(import.meta.dirname, '../packages/astra'), AT = '/assets/astra';
/** The most the engine may be, with its worker and all that either can ever ask for, compressed, in bytes: what it first was (486 KB) and a twentieth. */
export const ASTRA_MOST = 510_000;
/** …and the phone beside the ride, which is a page of its own on someone's handlebars. */
export const PHONE_MOST = 75_000;
const kb = (n) => `${(n / 1000).toFixed(0)} KB`, SELF = '__ASTRA_BUILD__';
/** As esbuild names a file, so that one address always has the same bytes (services/web/src/pages.ts, app/public/sw.js). */
const named = (name, text) => { const h = createHash('sha256').update(text).digest(), A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', [, stem, ext] = /^(.+)\.(\w+)$/.exec(name); return `${stem}-${[...h.subarray(0, 8)].map((b) => A[b & 31]).join('')}.${ext}`; };

export async function astra(/** @type {{ out: string, quick?: boolean, say?: (line: string) => void, most?: number, phoneMost?: number }} */ { out, quick = false, say = () => {}, most = ASTRA_MOST, phoneMost = PHONE_MOST }) {
  const made = new Map(), how = { absWorkingDir: HERE, bundle: true, minify: !quick, write: false, metafile: true, outdir: join(HERE, 'dist'), entryNames: '[name]-[hash]', chunkNames: '[name]-[hash]', legalComments: 'none', logLevel: 'error', target: ['es2022', 'chrome111', 'safari16.4', 'firefox114'] };
  const scripts = async (entryPoints) => {
    const { metafile, outputFiles } = await build({ ...how, entryPoints, format: 'esm', platform: 'browser', splitting: true, define: { ASTRA_BUILD: JSON.stringify(SELF) } });
    const at = Object.fromEntries(Object.entries(metafile.outputs).filter(([, o]) => o.entryPoint).map(([f, o]) => [o.entryPoint, basename(f)]));
    for (const f of outputFiles) made.set(basename(f.path), f.contents);
    return { of: (entry) => at[entry], size: outputFiles.reduce((n, f) => n + gzipSync(f.contents, { level: 9 }).length, 0) };
  };
  // (the page and its worker share what they can. The phone's is by itself: sharing would bring it the ride's half of each file)
  const [ride, phone, css] = await Promise.all([scripts({ astra: 'index.js', 'astra-scene': 'engine/alpine-scene.js', 'astra-reader': 'engine/reader.js' }), scripts({ 'astra-phone': 'engine/phone.js' }),
    build({ ...how, entryPoints: undefined, stdin: { contents: "@import './css/astra.css';@import './css/bridge.css';", resolveDir: HERE, loader: 'css' } })]);
  // (its name is made of everything it loads, so it says which engine this is)
  const entry = ride.of('index.js'), text = Buffer.from(made.get(entry)).toString(), self = /-(\w+)\.js$/.exec(entry)[1]; if (text.split(SELF).length !== 2) throw new Error('Astra’s engine doesn’t say its BUILD once: packages/astra/index.js.'); made.set(entry, Buffer.from(text.replace(SELF, self)));
  const add = (name, bytes) => { const f = named(name, bytes); made.set(f, bytes); return `${AT}/${f}`; }, picture = (name) => add(name, readFileSync(join(HERE, 'img', name)));
  const files = { entry: `${AT}/${entry}`, scene: `${AT}/${ride.of('engine/alpine-scene.js')}`, reader: `${AT}/${ride.of('engine/reader.js')}`, phone: `${AT}/${phone.of('engine/phone.js')}`, css: add('astra.css', css.outputFiles[0].contents), coast: picture('astra-coast.webp'), pass: picture('astra-pass.webp') };
  say(`Astra: ${kb(ride.size)} of script and ${kb(gzipSync(css.outputFiles[0].contents, { level: 9 }).length)} of styles, compressed, for a ride; ${kb(phone.size)} for the phone beside it. The most is ${kb(most)} and ${kb(phoneMost)}.`);
  if (!quick) for (const [what, size, may] of [['Astra', ride.size, most], ['The phone beside a ride', phone.size, phoneMost]]) if (size > may) throw new Error(`${what} is ${kb(size)} of script, over the ${kb(may)} it may be (tools/astra.mjs).`);
  mkdirSync(join(out, AT), { recursive: true }); for (const [f, bytes] of made) writeFileSync(join(out, AT, f), bytes);
  return { ...files, all: [...made.keys()].sort().map((f) => `${AT}/${f}`) };
}
